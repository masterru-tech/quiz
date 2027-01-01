#!/usr/bin/env python3
"""Генерация всех реплик ведущего через edge-tts.

Голос: ru-RU-DmitryNeural (молодой мужской), pitch="+0Hz", rate="-3%".
Лёгкая нормализация громкости через ffmpeg loudnorm (без баса, эха и реверба).

Реплики синтезируются параллельно (пул воркеров), каждая с таймаутом,
поэтому весь набор генерируется за секунды, а не за десятки минут.

Запуск:  python3 scripts/generate_audio.py [--force] [--workers 8]
Результат: public/audio/<id>.mp3
"""
import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SPEC = os.path.join(HERE, 'voice_lines.json')
QUESTION_SPEC = os.path.join(HERE, 'question_lines.json')
OUTDIR = os.path.join(ROOT, 'public', 'audio')

VOICE = 'ru-RU-DmitryNeural'
RATE = '-3%'
PITCH = '+0Hz'

# Имена файлов должны совпадать с VoiceKey в src/audio/voice.ts
NAME_RE = re.compile(r'^[a-z0-9_-]+$')

# ffmpeg может отсутствовать на раннере — тогда просто кладём исходный mp3
FFMPEG = shutil.which('ffmpeg')


def normalize(src: str, dst: str) -> None:
    """Только нормализация громкости (loudnorm): без эквалайзеров, баса и реверба.

    Если ffmpeg недоступен, файл просто копируется: edge-tts уже отдаёт
    ровный по громкости mp3 (44.1 кГц, моно).
    """
    if not FFMPEG:
        shutil.copyfile(src, dst)
        return
    cmd = [
        FFMPEG, '-y', '-loglevel', 'error', '-i', src,
        '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
        '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', dst,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 1000:
        return
    msg = (res.stderr or '').strip().replace('\n', ' ')[:300]
    print(f'::warning title=loudnorm fallback::{msg}')
    # Фолбэк: без loudnorm
    res2 = subprocess.run(
        [FFMPEG, '-y', '-loglevel', 'error', '-i', src,
         '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', dst],
        capture_output=True, text=True,
    )
    if res2.returncode != 0 or not os.path.exists(dst) or os.path.getsize(dst) < 1000:
        shutil.copyfile(src, dst)


async def synth_one(key: str, text: str, tmpdir: str, force: bool, attempts: int = 4) -> tuple[str, str]:
    """Возвращает (key, 'ok'|'skip'|'fail: причина')."""
    import edge_tts

    final = os.path.join(OUTDIR, f'{key}.mp3')
    if not force and os.path.exists(final) and os.path.getsize(final) > 1000:
        return key, 'skip'
    os.makedirs(os.path.dirname(final), exist_ok=True)
    raw = os.path.join(tmpdir, f'{key.replace("/", "_")}.raw.mp3')
    last = None
    for attempt in range(attempts):
        try:
            # Новое соединение на каждую попытку; сервис иногда рвёт связь (1006)
            comm = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
            await asyncio.wait_for(comm.save(raw), timeout=30)
            if os.path.exists(raw) and os.path.getsize(raw) > 1000:
                normalize(raw, final)
                if os.path.getsize(final) > 1000:
                    return key, 'ok'
        except Exception as exc:  # noqa: BLE001
            last = exc
            # экспоненциальная пауза: сервис ограничивает частоту запросов
            await asyncio.sleep(min(12.0, 1.5 * (2 ** attempt)))
    return key, f'fail: {last}'


def load_lines() -> dict[str, str]:
    """Реплики ведущего + тексты вопросов (файлы q/<id>.mp3)."""
    lines: dict[str, str] = dict(json.load(open(SPEC, encoding='utf-8')))
    if os.path.exists(QUESTION_SPEC):
        for key, text in json.load(open(QUESTION_SPEC, encoding='utf-8')).items():
            lines[f'q/{key}'] = text
    return lines


def is_done(key: str) -> bool:
    path = os.path.join(OUTDIR, f'{key}.mp3')
    return os.path.exists(path) and os.path.getsize(path) > 1000


async def main(force: bool, workers: int, limit: int = 0) -> int:
    all_lines = load_lines()
    if force:
        lines = all_lines
    else:
        lines = {k: v for k, v in all_lines.items() if not is_done(k)}
        already = len(all_lines) - len(lines)
        if already:
            print(f'уже готово: {already}, осталось: {len(lines)}', flush=True)
    if limit > 0:
        # За один запуск обрабатываем только часть оставшихся реплик:
        # остальные подхватит следующий проход.
        lines = dict(list(lines.items())[:limit])
    os.makedirs(OUTDIR, exist_ok=True)
    os.makedirs(os.path.join(OUTDIR, 'q'), exist_ok=True)
    tmpdir = tempfile.mkdtemp()

    sem = asyncio.Semaphore(max(1, workers))
    results: list[tuple[str, str]] = []

    async def guarded(key: str, text: str) -> None:
        async with sem:
            res = await synth_one(key, text, tmpdir, force)
            results.append(res)
            print(f'{res[1]:<6} {key}', flush=True)

    bad_names = [k for k in lines if not all(NAME_RE.match(part) for part in k.split('/'))]
    if bad_names:
        raise SystemExit(f'Некорректные имена реплик: {bad_names}')

    await asyncio.gather(*(guarded(k, v) for k, v in lines.items()))

    # Повторная волна для тех, что не получились с первого раза (сервис лимитирует)
    failed_now = [k for k, st in results if st.startswith('fail')]
    if failed_now:
        print(f'\nповторная попытка для {len(failed_now)} реплик…', flush=True)
        results = [(k, st) for k, st in results if not st.startswith('fail')]
        for k in failed_now:
            await asyncio.sleep(2.0)
            res = await synth_one(k, lines[k], tmpdir, force, attempts=5)
            results.append(res)
            print(f'{res[1]:<6} {k}', flush=True)

    print(f'::notice title=audio-progress::готово {sum(1 for _, s in results if s == "ok")} из {len(lines)}')
    ok = sum(1 for _, s in results if s == 'ok')
    skipped = sum(1 for _, s in results if s == 'skip')
    failed = [(k, s) for k, s in results if s.startswith('fail')]
    print(f'\nготово: сгенерировано {ok}, пропущено {skipped}, ошибок {len(failed)} из {len(lines)}')
    for key, status in failed:
        print(f'::error title=tts-{key}::{status}')
    return 1 if failed else 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--force', action='store_true', help='перегенерировать все файлы')
    parser.add_argument('--workers', type=int, default=3, help='число параллельных запросов')
    parser.add_argument('--limit', type=int, default=0, help='сколько реплик обработать за запуск (0 — все)')
    args = parser.parse_args()
    try:
        sys.exit(asyncio.run(main(args.force, args.workers, args.limit)))
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001
        import traceback
        print('::error title=fatal::' + traceback.format_exc().replace('\n', ' | ')[:800])
        raise

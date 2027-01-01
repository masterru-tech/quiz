#!/usr/bin/env python3
"""Генерация всех реплик ведущего через edge-tts.

Голос: ru-RU-DmitryNeural (молодой мужской), pitch="+0Hz", rate="-3%".
Лёгкая нормализация громкости через ffmpeg loudnorm (без баса и реверба).

Запуск:  python3 scripts/generate_audio.py [--force]
Результат: public/audio/<id>.mp3
"""
import asyncio, json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SPEC = os.path.join(HERE, 'voice_lines.json')
OUTDIR = os.path.join(ROOT, 'public', 'audio')

VOICE = 'ru-RU-DmitryNeural'
RATE = '-3%'
PITCH = '+0Hz'


async def synth(text, out_path):
    import edge_tts
    last = None
    for attempt in range(4):
        try:
            comm = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
            await asyncio.wait_for(comm.save(out_path), timeout=45)
            if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
                return
        except Exception as exc:  # noqa: BLE001
            last = exc
            await asyncio.sleep(2 + attempt * 2)
    raise RuntimeError(f'edge-tts failed for {text!r}: {last}')


def normalize(src, dst):
    """Лёгкая нормализация громкости: только loudnorm, без эквалайзеров и реверба."""
    cmd = [
        'ffmpeg', '-y', '-loglevel', 'error', '-i', src,
        '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
        '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', dst,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 1000:
        return
    msg = (res.stderr or '').strip().replace('\n', ' ')[:400]
    print(f'::warning title=loudnorm fallback::{msg}')
    # Фолбэк: без loudnorm (исходный файл уже нормализован голосовым движком)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src,
                    '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', dst], check=True)


async def main(force=False):
    lines = json.load(open(SPEC, encoding='utf-8'))
    os.makedirs(OUTDIR, exist_ok=True)
    tmpdir = tempfile.mkdtemp()
    done = 0
    for key, text in lines.items():
        final = os.path.join(OUTDIR, f'{key}.mp3')
        if os.path.exists(final) and os.path.getsize(final) > 1000 and not force:
            print(f'skip {key}')
            continue
        raw = os.path.join(tmpdir, f'{key}.raw.mp3')
        try:
            await synth(text, raw)
        except Exception as exc:  # noqa: BLE001
            msg = str(exc).replace('\n', ' ')[:600]
            print(f'::error title=tts-{key}::{msg}')
            print(f'FAIL {key}: {msg}')
            continue
        try:
            normalize(raw, final)
        except Exception as exc:  # noqa: BLE001
            msg = str(exc).replace('\n', ' ')[:400]
            print(f'::error title=norm-{key}::{msg}')
            continue
        done += 1
        print(f'ok   {key} ({os.path.getsize(final)} bytes)')
    print(f'generated {done} clips')


if __name__ == '__main__':
    try:
        asyncio.run(main('--force' in sys.argv))
    except Exception:  # noqa: BLE001
        import traceback
        tb = traceback.format_exc().replace('\n', ' | ')[:900]
        print(f'::error title=fatal::{tb}')
        raise

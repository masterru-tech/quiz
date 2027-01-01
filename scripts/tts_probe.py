import asyncio, edge_tts, traceback
async def main():
    try:
        comm = edge_tts.Communicate('Привет, это проверка голоса.', 'ru-RU-DmitryNeural', rate='-3%', pitch='+0Hz')
        await comm.save('/tmp/probe.mp3')
        import os; print('OK size', os.path.getsize('/tmp/probe.mp3'))
    except Exception:
        print('PROBE FAIL')
        print(traceback.format_exc())
asyncio.run(main())

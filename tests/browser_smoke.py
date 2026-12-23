import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        errs = []
        pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
        await pg.goto('file:///home/claude/ib2/index.html'); await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/s_menu.png')
        await pg.click('button[data-act=newRun]'); await pg.wait_for_timeout(500)
        print('mode', await pg.evaluate('IBGame.mode'), 'phase', await pg.evaluate('IBGame.R && IBGame.R.phase'), 'state', await pg.evaluate('IBGame.R && IBGame.R.state'))
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(2500)
        print('lives', await pg.evaluate('[IBGame.R.lives, IBGame.R.stats.lostLives, Math.round(IBGame.R.paddle.x), IBGame.R.paddle.w]'), 'state', await pg.evaluate('IBGame.R.state'), 'frames', await pg.evaluate('IBGame.frames'), 'balls', await pg.evaluate('IBGame.R.balls.map(b=>[Math.round(b.x),Math.round(b.y)])'))
        await pg.screenshot(path='/tmp/s_play.png')
        print('errors', errs[:8])
        await b.close()
asyncio.run(main())

"""Infinite Breaker — browser test suite. Run: python3 tests/browser.py
Drives the real page (top level and inside sandboxed frames like the artifact viewer), clicks every screen and button,
checks real keyboard/mouse input, pause, save/resume across reloads, export/import, and that no errors occur."""
import asyncio, os, sys, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
SHOTS = os.path.join(ROOT, 'tests', 'shots'); os.makedirs(SHOTS, exist_ok=True)
results = []
def check(ctx, name, ok, detail=''): results.append((ctx, name, bool(ok), str(detail)[:160]))

def wrapper(sandbox, hidden=False):
    return f'<!DOCTYPE html><html><body style="margin:0;background:#222"><iframe id="f" sandbox="{sandbox}" src="{GAME}" style="border:0;width:100vw;height:100vh;{"display:none" if hidden else ""}"></iframe></body></html>'

async def new_page(b, vp=(1440, 900)):
    pg = await b.new_page(viewport={'width': vp[0], 'height': vp[1]}); pg.set_default_timeout(4000)
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text and 'Blocked pointer lock' not in m.text else None)
    return pg, errs

async def full_flow(b):
    ctx = 'full flow'
    pg, errs = await new_page(b)
    await pg.goto(GAME); await pg.wait_for_timeout(700)
    ev = pg.evaluate
    await ev("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(700)
    await ev("IBGame.save.settings.tips = false; IBGame.persist()")
    sw = await ev("document.getElementById('stage').getBoundingClientRect().width"); check(ctx, 'arena fills the screen (1440×900)', sw > 1200, f'{sw:.0f}px wide')
    check(ctx, 'menu on load', await ev("IBGame.mode === 'menu' && !document.getElementById('ov').hidden"))
    f0 = await ev('IBGame.frames'); await pg.wait_for_timeout(300); check(ctx, 'render loop running', await ev('IBGame.frames') > f0 + 5)
    # every main-menu screen opens and closes
    for act in ['codex', 'records', 'settings', 'shop', 'help']:
        await pg.click(f'button[data-act={act}]'); await pg.wait_for_timeout(150)
        check(ctx, f'{act} screen opens', await ev("!document.getElementById('full').hidden"))
        await pg.click('button[data-act=closeFull]'); await pg.wait_for_timeout(100)
    # codex tabs
    await pg.click('button[data-act=codex]')
    for tab in ['upgrades', 'evos', 'status', 'bricks', 'bosses', 'curses', 'pickups', 'rules']:
        await pg.click(f'button[data-act=ctab][data-id={tab}]'); await pg.wait_for_timeout(60)
        check(ctx, f'codex tab {tab}', await ev("document.querySelectorAll('#full .tile').length") > 0)
    await pg.click('button[data-act=ctab][data-id=upgrades]'); await pg.wait_for_timeout(60)
    check(ctx, 'codex upgrades carry icons', await ev("document.querySelectorAll('#full .tile .ic svg').length") > 0)
    await pg.click('button[data-act=closeFull]')
    await ev("IBGame.save.stats.bestLevel = Math.max(IBGame.save.stats.bestLevel, 12); IB.UI.showOverlay('menu')")
    await pg.click('button[data-act=challenges]'); await pg.wait_for_timeout(100)
    check(ctx, 'challenges screen lists every challenge', await ev("document.querySelectorAll('#full .chal .tile').length === IB.Challenges.list.length && document.querySelectorAll('#full [data-act=startChallenge]:not([disabled])').length > 0"))
    await pg.click('button[data-act=closeFull]')
    await pg.click('button[data-act=help]'); await pg.wait_for_timeout(100)
    check(ctx, 'how-to-play: illustrated cards + every pickup', await ev("document.querySelectorAll('#full .hcard svg').length >= 10 && document.querySelectorAll('#full .pl').length === IB.Pickups.list.length"))
    await pg.click('button[data-act=closeFull]')
    # workshop: buy, buy max, requirements, equip
    await ev("IBGame.save.points = 5e6; IBGame.persist()")
    await pg.click('button[data-act=shop]'); await pg.wait_for_timeout(100)
    check(ctx, 'workshop: locked tiles shown with a lock', await ev("document.querySelectorAll('#full .nd.lock').length") > 0)
    check(ctx, 'workshop: dependency lines drawn', await ev("document.querySelectorAll('#full .links path').length") > 0)
    await pg.click('button[data-act=sel][data-id=imp_crit]'); await pg.wait_for_timeout(60)
    check(ctx, 'workshop detail: requirements + stacking table', await ev("document.querySelector('.det .req') && document.querySelector('.det').textContent.includes('Impact Damage') && document.querySelectorAll('.det table tr').length >= 3"))
    await pg.click('.det .req button[data-act=sel][data-id=imp_dmg]'); await pg.wait_for_timeout(60)
    check(ctx, 'workshop: clicking a requirement selects it', await ev("document.querySelector('.nd.sel').dataset.node === 'imp_dmg'"))
    await pg.click('button[data-act=buy][data-id=imp_dmg][data-n="1"]'); await pg.wait_for_timeout(60)
    check(ctx, 'buy one rank', await ev("IBGame.save.ranks.imp_dmg === 1"))
    await pg.click('button[data-act=buy][data-id=imp_dmg][data-n="10"]'); await pg.wait_for_timeout(60)
    check(ctx, 'buy ten ranks', await ev("IBGame.save.ranks.imp_dmg === 11"))
    await pg.click('button[data-act=buy][data-id=imp_dmg][data-n=max]'); await pg.wait_for_timeout(60)
    r = await ev("IBGame.save.ranks.imp_dmg"); check(ctx, 'buy max', r > 15, f'rank {r}')
    for br in ['impact', 'manufacturing', 'paddle', 'demolition', 'elements', 'automation', 'defense', 'time', 'energy', 'abilities', 'economy', 'research', 'exploration', 'pickups', 'cross']:
        await pg.click(f'button[data-act=branch][data-id={br}]'); await pg.wait_for_timeout(40)
        check(ctx, f'branch {br} lists nodes', await ev("document.querySelectorAll('#full .nd').length") > 0 and await ev("!!document.querySelector('.det h3')"))
    await ev("IBGame.save.points = 5e6"); await pg.click('button[data-act=branch][data-id=abilities]'); await pg.click('button[data-act=sel][data-id=ab_rail]'); await pg.click('button[data-act=buy][data-id=ab_rail]'); await pg.wait_for_timeout(60)
    await pg.click('button[data-act=equip][data-id=rail]'); await pg.wait_for_timeout(60)
    check(ctx, 'unlock and equip an ability', await ev("IBGame.save.ranks.ab_rail === 1 && IBGame.save.loadout.includes('rail')"))
    for nid in ['ex_merchant', 'ex_recovery', 'ex_vault', 'ex_treasure', 'rs_reroll', 'rs_banish', 'rs_reserve']:
        await ev(f"IB.Meta.buy(IBGame.save, '{nid}', 3)")
    await ev("IB.Meta.buy(IBGame.save, 'rs_reroll', 3); IBGame.persist()")
    await pg.click('button[data-act=closeFull]')
    # start a run, real input
    await pg.click('button[data-act=newRun]'); await pg.wait_for_timeout(300)
    check(ctx, 'new run starts in serve', await ev("IBGame.mode === 'play' && IBGame.R.state === 'serve'"))
    x0 = await ev('IBGame.R.paddle.x'); await pg.keyboard.down('ArrowRight'); await pg.wait_for_timeout(250); await pg.keyboard.up('ArrowRight')
    x1 = await ev('IBGame.R.paddle.x'); check(ctx, 'arrow keys move the paddle', x1 > x0 + 80, f'{x0:.0f}->{x1:.0f}')
    check(ctx, 'ball stays parked while aiming', await ev("IBGame.R.balls[0].stuck && IBGame.R.balls[0].x === 640"))
    await pg.keyboard.press('Space'); await pg.wait_for_timeout(200)
    check(ctx, 'space drops the ball straight down', await ev("IBGame.R.state === 'play' && IBGame.R.balls[0].vx === 0 && IBGame.R.balls[0].vy > 0"))
    t1 = await ev('IBGame.R.time.t'); await pg.wait_for_timeout(400); t2 = await ev('IBGame.R.time.t')
    check(ctx, 'level timer runs during play', t2 > t1 + .2, f'{t1:.2f}->{t2:.2f}')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
    check(ctx, 'Escape pauses', await ev("IBGame.paused"))
    t3 = await ev('IBGame.R.time.t'); await pg.wait_for_timeout(400); check(ctx, 'timer frozen while paused', await ev('IBGame.R.time.t') == t3)
    await pg.click('button[data-act=build]'); await pg.wait_for_timeout(100); check(ctx, 'build view opens', await ev("document.querySelector('#ovPanel h2').textContent.includes('build')"))
    await pg.click('button[data-act=back]'); await pg.wait_for_timeout(100)
    await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(150); check(ctx, 'Resume button', not await ev('IBGame.paused'))
    await ev("IBGame.mouse.disabled = true; document.exitPointerLock && document.exitPointerLock()"); await pg.wait_for_timeout(150)
    if await ev('IBGame.paused'): await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    await ev("IB.Sim.addUpgrade(IBGame.R, 'chain', 2)"); await pg.wait_for_timeout(100)
    await pg.hover('#buildBtn'); await pg.wait_for_timeout(150)
    check(ctx, 'hovering Build shows the whole build', await ev("!document.getElementById('tt').hidden && document.getElementById('tt').textContent.includes('Chain Conduction') && document.getElementById('tt').textContent.includes('synergies')"))
    await pg.hover('#hSpeedBox'); await pg.wait_for_timeout(150)
    check(ctx, 'hovering the speed shows every band', await ev("document.getElementById('tt').textContent.includes('Overdrive') && document.getElementById('tt').textContent.includes('Critical')"))
    await pg.hover('#res .rs'); await pg.wait_for_timeout(150); check(ctx, 'hovering energy explains it', await ev("document.getElementById('tt').textContent.includes('abilities')"))
    await ev("IBGame.R.time.t = 60; IBGame.R.state = 'play'"); await pg.wait_for_timeout(250)
    check(ctx, 'speed band shows no banner over the arena', await ev("document.getElementById('banner').hidden || !document.getElementById('bnTitle').textContent.match(/DANGEROUS|OVERDRIVE|ACCELERATED/)"))
    await pg.screenshot(path=os.path.join(SHOTS, 'speed-gauge.png'))
    await ev("IBGame.R.time.t = 0")
    if await ev("IBGame.R.abilities.length > 0"):
        await ev("IBGame.R.energy = 0; IBGame.R.abilities[0].cd = 0"); await pg.wait_for_timeout(150); await ev("IBGame.R.energy = 999"); await pg.wait_for_timeout(120)
        check(ctx, 'ability pops when it becomes affordable', await ev("document.querySelector('#abil .ab').classList.contains('pop') && document.querySelector('#abil .ab').classList.contains('ready')"))
    else: check(ctx, 'ability equipped for the pop test', False)
    await ev("IB.Relics.add(IBGame.R, 'steelcore'); IB.Sim.addUpgrade(IBGame.R, 'frost', 1)"); await pg.wait_for_timeout(80)
    await pg.click('#buildBtn'); await pg.wait_for_timeout(100)
    for tab, txt in [('synergy', 'Both: +10% damage'), ('relics', 'Steel Core'), ('abilities', 'Workshop'), ('curses', 'curses'), ('perm', 'Permanent')]:
        await pg.click(f'button[data-act=btab][data-id={tab}]'); await pg.wait_for_timeout(60)
        check(ctx, f'build tab {tab}', await ev(f"document.getElementById('ovPanel').textContent.includes({txt!r})"))
    await pg.click('button[data-act=btab][data-id=synergy]'); await pg.wait_for_timeout(60); await pg.hover('#ovPanel .term'); await pg.wait_for_timeout(120); check(ctx, 'glossary terms explain on hover', await ev("!document.getElementById('tt').hidden && document.getElementById('tt').textContent.length > 20"))
    await pg.click('button[data-act=btab][data-id=upgrades]'); await pg.click('button[data-act=back]'); await pg.wait_for_timeout(80)
    await pg.click('button[data-act=inspect]'); await pg.wait_for_timeout(80)
    pos = await ev("(()=>{const R=IBGame.R,b=R.bricks.find(x=>x.alive); const r=document.getElementById('cv').getBoundingClientRect(); return [r.left+(b.x+b.w/2)/1280*r.width, r.top+(b.y+b.h/2)/800*r.height]})()")
    await pg.mouse.move(pos[0], pos[1]); await pg.wait_for_timeout(150)
    check(ctx, 'inspecting a brick shows its health and effects', await ev("!document.getElementById('tt').hidden && document.getElementById('tt').textContent.includes('Health')"))
    await pg.click('#ovPanel button[data-act=back]'); await pg.wait_for_timeout(80)
    await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    await ev("IBGame.mouse.disabled = true; document.exitPointerLock && document.exitPointerLock()")
    if await ev('IBGame.paused'): await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    await pg.click('#buildBtn'); await pg.wait_for_timeout(100); check(ctx, 'Build button pauses and shows the build', await ev("IBGame.paused && document.querySelector('#ovPanel h2').textContent.includes('build')"))
    await pg.keyboard.press('KeyB'); await pg.wait_for_timeout(100); check(ctx, 'B closes the build back to pause', await ev("IB.UI.curOv() === 'pause'"))
    await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    await ev("IBGame.mouse.disabled = true; document.exitPointerLock && document.exitPointerLock()"); await pg.wait_for_timeout(150)
    if await ev('IBGame.paused'): await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    await pg.click('#pauseBtn'); await pg.wait_for_timeout(100); check(ctx, 'on-screen pause button', await ev('IBGame.paused'))
    await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    # ability via the ability bar
    await ev("IBGame.R.state === 'serve' && IB.Sim.launch(IBGame.R); IBGame.R.energy = 200; IBGame.R.abilities[0].cd = 0")
    await pg.keyboard.press('KeyQ'); await pg.wait_for_timeout(120)
    check(ctx, 'Q fires the equipped ability', await ev("IBGame.R.abilities[0].cd > 0"))
    # save & resume mid-level across a reload
    await ev("IBGame.saveRun()"); lvl = await ev('IBGame.R.level'); tt = await ev('IBGame.R.time.t'); alive = await ev("IBGame.R.bricks.filter(b=>b.alive).length")
    await pg.reload(); await pg.wait_for_timeout(700)
    check(ctx, 'menu offers Continue after reload', await ev("!!document.querySelector('button[data-act=continue]')"))
    await pg.click('button[data-act=continue]'); await pg.wait_for_timeout(300)
    check(ctx, 'resume restores level, bricks and timer', await ev(f"IBGame.R.level === {lvl} && Math.abs(IBGame.R.time.t - {tt}) < .5 && IBGame.R.bricks.filter(b=>b.alive).length === {alive}"), f'L{lvl} t{tt:.1f} alive{alive}')
    check(ctx, 'resumed run starts paused', await ev('IBGame.paused'))
    await pg.click('button[data-act=resume]'); await pg.wait_for_timeout(100)
    # clear the level → draft actions → route → each stop kind
    await ev("(()=>{const R=IBGame.R; if (R.state === 'serve') IB.Sim.launch(R); for (const b of R.bricks) if (b.alive) IB.Sim.damage(R,b,1e300,{type:'impact',final:true,noProc:true}); })()")
    await pg.wait_for_timeout(1700)
    check(ctx, 'clearing a level opens the draft', await ev("IBGame.R.phase === 'draft' && document.querySelectorAll('#ovPanel .card').length >= 3"))
    check(ctx, 'draft cards: icon, one-liner and stat lines', await ev("[...document.querySelectorAll('#ovPanel .card')].every(c => c.querySelector('.ic svg') && c.querySelector('.sh')) && document.querySelectorAll('#ovPanel .card .sts').length > 0"))
    longest = await ev("Math.max(...[...document.querySelectorAll('#ovPanel .card .sh')].map(e => e.textContent.length))"); check(ctx, 'card summaries are short', longest <= 60, longest)
    n0 = await ev('IBGame.R.rerolls'); await pg.click('button[data-act=reroll]'); await pg.wait_for_timeout(80)
    check(ctx, 'reroll', await ev('IBGame.R.rerolls') == n0 - 1)
    await pg.click('button[data-act=banish]'); await pg.click('#ovPanel .card[data-i="0"] h3'); await pg.wait_for_timeout(80)
    check(ctx, 'banish', await ev('Object.keys(IBGame.R.banished).length') == 1)
    if await ev("!!document.querySelector('button[data-act=reserve]')"):
        await pg.click('button[data-act=reserve]'); await pg.wait_for_timeout(80); check(ctx, 'reserve', await ev('!!IBGame.R.reserved'))
    picks = await ev('Object.keys(IBGame.R.upg).length'); await pg.click('#ovPanel .card[data-act=pick] h3'); await pg.wait_for_timeout(150)
    check(ctx, 'pick a card', await ev('Object.keys(IBGame.R.upg).length') >= picks and await ev("IBGame.R.phase === 'route'"))
    await ev("IB.Sim.addUpgrade(IBGame.R, 'combustion', 2); IB.Sim.addUpgrade(IBGame.R, 'frost', 1); IB.UI.showOverlay('route')")
    check(ctx, 'route screen shows the build', await ev("document.querySelectorAll('#ovPanel .mini .ic').length >= 2"))
    await pg.click('#ovPanel .mini button[data-act=build]'); await pg.wait_for_timeout(80); await pg.click('button[data-act=btab][data-id=synergy]'); await pg.wait_for_timeout(60)
    check(ctx, 'build from the route screen: synergies + evolution paths', await ev("document.querySelector('#ovPanel').textContent.includes('Both: +10% damage') && document.querySelector('#ovPanel').textContent.includes('Evolution paths')"))
    await pg.click('button[data-act=btab][data-id=upgrades]')
    await pg.click('button[data-act=back]'); await pg.wait_for_timeout(80); check(ctx, 'back returns to the route', await ev("IB.UI.curOv() === 'route'"))
    await ev("IB.UI.hud(IBGame.R)"); check(ctx, 'build rail shows owned upgrades', await ev("document.querySelectorAll('#strip .ic').length >= 2"))
    for kind in ['merchant', 'event', 'recovery', 'vault']:
        await ev(f"(()=>{{const R=IBGame.R; R.phase='route'; R.routes=[{{kind:'{kind}'}}]; IB.UI.showOverlay('route'); }})()")
        await pg.click('#ovPanel .card[data-act=route]'); await pg.wait_for_timeout(120)
        check(ctx, f'{kind} stop opens', await ev("IBGame.R.phase === 'stop'"))
        if kind == 'merchant':
            await ev("IBGame.R.scrap = 200; IB.UI.showOverlay('stop')")
            b2 = await ev("document.querySelectorAll('button[data-act=buyItem]:not([disabled])').length"); await pg.click('button[data-act=buyItem]:not([disabled])'); await pg.wait_for_timeout(60)
            check(ctx, 'merchant purchase', await ev("IBGame.R.scrap < 200"), f'{b2} buyable')
            await pg.click('button[data-act=leave]')
        else:
            await pg.click('#ovPanel .card[data-act=stop]:not([disabled])')
        await pg.wait_for_timeout(150)
        check(ctx, f'{kind} leads to the next battle', await ev("IBGame.R.phase === 'level' && IBGame.R.state === 'serve' && IBGame.mode === 'play'"))
        await ev("(()=>{const R=IBGame.R; R.phase='level'; })()")
    # run end → summary → payout once
    bank = await ev('IBGame.save.points'); pts = await ev('IBGame.R.points')
    await ev("IBGame.pause()"); await pg.click('button[data-act=abandon]'); await pg.click('button[data-act=abandon]'); await pg.wait_for_timeout(900)
    check(ctx, 'ending a run shows the summary', await ev("IBGame.mode === 'summary' && document.querySelector('#ovPanel h2').textContent.includes('over')"))
    check(ctx, 'points paid into the bank once', abs(await ev('IBGame.save.points') - (bank + int(pts) + await ev('IBGame.R.recordBonus || 0'))) < 2, f'{bank}+{pts}')
    check(ctx, 'saved run cleared', await ev('IBGame.save.run === null'))
    await pg.screenshot(path=os.path.join(SHOTS, 'summary.png'))
    # settings: sliders, export, import, delete
    await pg.click('button[data-act=menu]'); await pg.wait_for_timeout(100); await pg.click('button[data-act=settings]'); await pg.wait_for_timeout(100)
    await pg.fill('#devPass', 'wrong'); await pg.click('button[data-act=devUnlock]'); await pg.wait_for_timeout(60)
    check(ctx, 'cheat menu stays locked with a wrong passphrase', not await ev("IB.Cheats.unlocked(IBGame.save)"))
    await pg.fill('#devPass', 'brick-wizard-2026'); await pg.click('button[data-act=devUnlock]'); await pg.wait_for_timeout(60)
    check(ctx, 'passphrase unlocks the cheat menu', await ev("IB.Cheats.unlocked(IBGame.save)"))
    await pg.click('button[data-act=cheats]'); await pg.wait_for_timeout(80); p0 = await ev('IBGame.save.points')
    await pg.click('button[data-act=cheat][data-c=points][data-v="1000"]'); await pg.wait_for_timeout(60)
    check(ctx, 'cheat applies and flags the save', await ev('IBGame.save.points') >= p0 + 1000 and await ev('IBGame.save.cheated === true'))
    await ev("IBGame.save.dev = null; IBGame.save.cheated = false"); await pg.click('button[data-act=closeFull]'); await pg.click('button[data-act=settings]'); await pg.wait_for_timeout(60)
    bg0 = await ev("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")
    await pg.click('button[data-act=palette][data-id=porcelain]'); await pg.wait_for_timeout(80)
    check(ctx, 'palette switch restyles the page', await ev("IBGame.save.settings.palette === 'porcelain' && document.documentElement.dataset.palette === 'porcelain'") and await ev("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()") != bg0)
    await pg.screenshot(path=os.path.join(SHOTS, 'settings-porcelain.png'))
    await pg.click('button[data-act=palette][data-id=nightfall]'); await pg.wait_for_timeout(60)
    await pg.fill('input[data-set=fx]', '0.5'); await pg.dispatch_event('input[data-set=fx]', 'input'); check(ctx, 'effects slider saves', await ev('IBGame.save.settings.fx') == .5)
    await pg.click('input[data-set=reducedMotion]'); check(ctx, 'reduced motion toggle saves', await ev('IBGame.save.settings.reducedMotion'))
    await pg.click('button[data-act=export]'); await pg.wait_for_timeout(100); code = await ev("document.getElementById('exp').value")
    check(ctx, 'export produces a save code', code.startswith('IB1:'))
    before = await ev('IBGame.save.points')
    await ev("IBGame.save.points = 1"); await pg.fill('#imp', code); await pg.click('button[data-act=import]'); await pg.wait_for_timeout(60)
    check(ctx, 'import asks for confirmation first', await ev('IBGame.save.points') == 1)
    await pg.click('button[data-act=import]'); await pg.wait_for_timeout(100)
    check(ctx, 'import restores progress', abs(await ev('IBGame.save.points') - before) < 2)
    await pg.fill('#imp', 'garbage'); await pg.click('button[data-act=import]'); await pg.wait_for_timeout(60)
    check(ctx, 'bad code rejected, progress untouched', abs(await ev('IBGame.save.points') - before) < 2)
    await pg.click('button[data-act=wipe]'); check(ctx, 'delete needs a second click', abs(await ev('IBGame.save.points') - before) < 2)
    await pg.click('button[data-act=wipe]'); await pg.wait_for_timeout(100); check(ctx, 'delete wipes after confirming', await ev('IBGame.save.points') == 0)
    check(ctx, 'no page or console errors', not errs, '; '.join(errs[:3]))
    await pg.close()

async def frame_ctx(b, name, sandbox, hidden):
    pg, errs = await new_page(b, (1280, 820))
    path = os.path.join(SHOTS, f'wrap-{name}.html'); open(path, 'w').write(wrapper(sandbox, hidden))
    await pg.goto('file://' + path); await pg.wait_for_timeout(600)
    if hidden: await pg.evaluate("document.getElementById('f').style.display='block'"); await pg.wait_for_timeout(500)
    fr = pg.frames[1]; ev = fr.evaluate
    f0 = await ev('IBGame.frames'); await pg.wait_for_timeout(300); check(name, 'render loop running', await ev('IBGame.frames') > f0 + 5)
    await ev("IBGame.save.settings.tips = false")
    check(name, 'canvas sized', await ev("document.getElementById('cv').width") > 300)
    await fr.click('button[data-act=newRun]'); await pg.wait_for_timeout(300)
    await pg.keyboard.press('Space'); await pg.wait_for_timeout(300)
    check(name, 'game runs', await ev("IBGame.R.state === 'play'"))
    box = await (await fr.query_selector('#cv')).bounding_box()
    locked = await ev('IBGame.mouse.locked')
    if locked:
        p0 = await ev('IBGame.R.paddle.x'); await pg.mouse.move(box['x'] + 100, box['y'] + 400); await pg.mouse.move(box['x'] + 400, box['y'] + 400, steps=6); await pg.wait_for_timeout(120)
        check(name, 'captured mouse moves paddle', abs(await ev('IBGame.R.paddle.x') - p0) > 40)
    else:
        await pg.mouse.move(box['x'] + box['width'] * .25, box['y'] + box['height'] * .7); await pg.wait_for_timeout(250)
        check(name, 'visible cursor moves paddle', abs(await ev('IBGame.R.paddle.x') - 1280 * .25) < 30, await ev('IBGame.R.paddle.x'))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200); check(name, 'Escape pauses', await ev('IBGame.paused'))
    check(name, 'mouse released while paused', not await ev('IBGame.mouse.locked'))
    await fr.click('button[data-act=resume]', timeout=3000); await pg.wait_for_timeout(200); check(name, 'resume clickable', not await ev('IBGame.paused'))
    await pg.keyboard.press('p'); await pg.wait_for_timeout(200); check(name, 'P pauses', await ev('IBGame.paused'))
    await fr.click('button[data-act=resume]', timeout=3000); await pg.wait_for_timeout(200)
    await pg.wait_for_timeout(1500); check(name, 'still running after 1.5s', await ev("IBGame.R.state === 'play' || IBGame.R.state === 'serve'"))
    await pg.screenshot(path=os.path.join(SHOTS, f'{name}.png'))
    blocked = 0
    check(name, 'no page or console errors', not errs, '; '.join(errs[:3]))
    await pg.close()

async def mobile(b):
    ctx = 'phone (touch)'
    c = await b.new_context(viewport={'width': 412, 'height': 860}, is_mobile=True, has_touch=True, device_scale_factor=2)
    pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    await pg.goto(GAME); await pg.wait_for_timeout(600); await pg.evaluate("IBGame.save.settings.tips = false")
    w = await pg.evaluate("document.documentElement.scrollWidth"); check(ctx, 'no horizontal overflow', w <= 413, w)
    await pg.tap('button[data-act=newRun]'); await pg.wait_for_timeout(300)
    box = await (await pg.query_selector('#cv')).bounding_box(); await pg.touchscreen.tap(box['x'] + box['width'] * .3, box['y'] + box['height'] * .8); await pg.wait_for_timeout(300)
    check(ctx, 'tap launches', await pg.evaluate("IBGame.R.state === 'play'"))
    check(ctx, 'trackpad mode: a tap does not jump the paddle under the finger', abs(await pg.evaluate('IBGame.R.paddle.x') - 640) < 5, await pg.evaluate('IBGame.R.paddle.x'))
    pad = await (await pg.query_selector('#tpad')).bounding_box(); check(ctx, 'touch pad sits below the arena', pad and pad['y'] >= box['y'] + box['height'] - 1 and pad['height'] >= 100, pad)
    cdp = await c.new_cdp_session(pg); x, y = pad['x'] + pad['width'] * .6, pad['y'] + pad['height'] / 2; x0 = await pg.evaluate('IBGame.R.paddle.x')
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    for i in range(8): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x - 6 * (i + 1), 'y': y}]}); await pg.wait_for_timeout(25)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(80)
    x1 = await pg.evaluate('IBGame.R.paddle.x'); check(ctx, 'dragging on the pad moves the paddle the same way', x1 < x0 - 100, f'{x0:.0f} → {x1:.0f}')
    await pg.evaluate("IBGame.save.settings.touchMode = 'direct'"); await pg.touchscreen.tap(box['x'] + box['width'] * .8, box['y'] + box['height'] * .5); await pg.wait_for_timeout(300)
    check(ctx, 'direct mode: paddle follows the finger', abs(await pg.evaluate('IBGame.R.paddle.x') - 1280 * .8) < 60, await pg.evaluate('IBGame.R.paddle.x'))
    await pg.evaluate("IBGame.save.settings.touchMode = 'pad'")
    await pg.tap('#pauseBtn'); await pg.wait_for_timeout(100); check(ctx, 'pause button works', await pg.evaluate('IBGame.paused'))
    await pg.tap('button[data-act=resume]'); await pg.wait_for_timeout(100); check(ctx, 'resume by tap', not await pg.evaluate('IBGame.paused'))
    await pg.screenshot(path=os.path.join(SHOTS, 'narrow.png'))
    check(ctx, 'no page or console errors', not errs, '; '.join(errs[:3])); await c.close()

async def tutorial(b):
    ctx = 'tutorial tips'
    pg, errs = await new_page(b); ev = pg.evaluate
    await pg.goto(GAME); await pg.wait_for_timeout(500); await ev("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(600)
    await pg.click('button[data-act=newRun]'); await pg.wait_for_timeout(300)
    check(ctx, 'first level shows the serve tip', await ev("IBGame.tipOpen && !document.getElementById('tip').hidden && document.getElementById('tip').textContent.includes('serve')"))
    t0 = await ev('IBGame.frames'); r0 = await ev('IBGame.R.realT'); await pg.wait_for_timeout(300); check(ctx, 'tip pauses the game', await ev('IBGame.R.realT') == r0)
    await pg.click('#tip button.primary'); await pg.wait_for_timeout(100); check(ctx, '"Got it" closes the tip', await ev("!IBGame.tipOpen && document.getElementById('tip').hidden"))
    await ev("IBGame.mouse.disabled = true; document.exitPointerLock && document.exitPointerLock()"); await pg.wait_for_timeout(100)
    await ev("IB.Sim.launch(IBGame.R); IB.Sim.dropPickup(IBGame.R, 640, 300, 'wide')"); await pg.wait_for_timeout(100)
    check(ctx, 'first pickup explains good vs bad', await ev("IBGame.tipOpen && document.getElementById('tip').textContent.includes('Green')"))
    await pg.keyboard.press('Enter'); await pg.wait_for_timeout(100); check(ctx, 'Enter dismisses a tip', await ev('!IBGame.tipOpen'))
    check(ctx, 'seen tips are remembered', await ev("IBGame.save.tips.serve && IBGame.save.tips.pickups"))
    await ev("IBGame.R.pickups[0].y = IBGame.R.paddle.y; IBGame.R.pickups[0].x = IBGame.R.paddle.x"); await pg.wait_for_timeout(200)
    check(ctx, 'catching a pickup applies it and shows its timer', await ev("IBGame.R.temp.some(e => e.id === 'wide') && document.querySelectorAll('#chips .fxc').length > 0"))
    await ev("IBGame.R.balls[0].y = 900"); await pg.wait_for_timeout(300)
    if await ev('IBGame.tipOpen'): await pg.click('#tip button[data-off="1"]'); await pg.wait_for_timeout(80)
    check(ctx, '"Turn off tips" disables them', await ev("IBGame.save.settings.tips === false || IBGame.save.tips.life"))
    await pg.screenshot(path=os.path.join(SHOTS, 'tutorial.png'))
    check(ctx, 'no page or console errors', not errs, '; '.join(errs[:3]))
    await pg.close()

async def short_screen(b):
    ctx = 'short landscape (844×390)'
    c = await b.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, device_scale_factor=2)
    pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    await pg.goto(GAME); await pg.wait_for_timeout(600); await pg.evaluate("IBGame.save.settings.tips = false")
    await pg.tap('button[data-act=newRun]'); await pg.wait_for_timeout(300)
    r = await pg.evaluate("(() => { const s = document.getElementById('stage').getBoundingClientRect(); return [s.width, s.bottom, document.documentElement.scrollHeight]; })()")
    check(ctx, 'arena uses the height (rail moves aside)', r[0] > 500 and r[1] <= 392, r)
    await pg.screenshot(path=os.path.join(SHOTS, 'short.png'))
    check(ctx, 'no page errors', not errs, '; '.join(errs[:3])); await c.close()

async def dev_link(b):
    ctx = 'developer link'
    pg, errs = await new_page(b); ev = pg.evaluate
    await pg.goto(GAME); await pg.wait_for_timeout(400); await ev("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(900)
    check(ctx, 'cheat button hidden without the passphrase', await ev("getComputedStyle(document.getElementById('cheatBtn')).display === 'none'"))
    await pg.goto(GAME + '?dev=wrong'); await pg.wait_for_timeout(900); check(ctx, 'wrong ?dev= does not unlock', not await ev("IB.Cheats.unlocked(IBGame.save)"))
    await pg.goto(GAME + '?dev=brick-wizard-2026'); await pg.wait_for_timeout(1200)
    check(ctx, '?dev=<passphrase> unlocks and shows the 🛠 button', await ev("IB.Cheats.unlocked(IBGame.save) && getComputedStyle(document.getElementById('cheatBtn')).display !== 'none'"))
    check(ctx, 'passphrase is removed from the address bar', 'dev=' not in await ev('location.href'))
    await pg.click('#cheatBtn'); await pg.wait_for_timeout(150); check(ctx, '🛠 opens the cheat menu', await ev("IBGame.fullOpen === 'cheats'"))
    check(ctx, 'no page or console errors', not errs, '; '.join(errs[:3]))
    await pg.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for fn in [full_flow(b), frame_ctx(b, 'sandbox-strict', 'allow-scripts', False), frame_ctx(b, 'sandbox-lock', 'allow-scripts allow-same-origin allow-pointer-lock', False),
                   frame_ctx(b, 'sandbox-hidden-then-shown', 'allow-scripts allow-same-origin', True), mobile(b), tutorial(b), short_screen(b), dev_link(b)]:
            try: await fn
            except Exception as e: check('crash', 'context crashed', False, ' '.join(str(e).splitlines()[:6]))
        await b.close()
    cur = None; fail = 0; w = max(len(r[1]) for r in results)
    for ctx, n, ok, d in results:
        if ctx != cur: print(f'\n== {ctx} =='); cur = ctx
        print(f"  {'PASS' if ok else 'FAIL'}  {n.ljust(w)}  {d}"); fail += not ok
    print(f'\n{len(results) - fail}/{len(results)} passed'); sys.exit(1 if fail else 0)
asyncio.run(main())

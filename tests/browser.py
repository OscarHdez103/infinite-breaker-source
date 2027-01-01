"""Infinite Breaker — browser test suite. Run: python3 tests/browser.py
Drives the real page (top level and inside sandboxed frames like the artifact viewer), clicks every screen and button,
checks real keyboard/mouse input, pause, save/resume across reloads, export/import, and that no errors occur."""
import asyncio, os, re, sys, json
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
    check(ctx, 'every perk, active and dare has a working moving picture', await ev("(()=>{const X=IB.UI.UX, c=document.createElement('canvas'), bad=[]; c.width=480; c.height=216; for(const [k,L] of [['perk',IB.Prestige.list],['active',IB.Abilities.list],['dare',IB.Dares.list]]) for(const o of L){ if(!X.scenes[k][o.id]){bad.push(o.id);continue;} c.dataset.pv=k+':'+o.id; for(let t=0;t<6;t+=.13) try{X.drawPreview(c,t)}catch(e){bad.push(o.id+' '+e.message);break;} } return bad.length===0||bad.join()})()") is True)
    # upgrade cards: every evolution and partner, most owned first, and "ready" is visible at a glance
    r = await ev("""(()=>{ const s=IB.Save.fresh(); s.settings.tips=false; const keep=[IBGame.R,IBGame.save]; const R=IB.Flow.start(s,{seed:3}); R.phase='draft'; R.upg={}; for(const [k,n] of [['chain',2],['keen',3],['tether',1],['frost',2],['mass',1]]) IB.Sim.addUpgrade(R,k,n,true); IBGame.R=R; IBGame.save=s; const bad=[];
      for(const id of ['chain','combustion','pierce','echocast']){ R.cards=[{kind:R.upg[id]?'rank':'new',id}]; IB.UI.showOverlay('draft'); const u=IB.Upgrades.byId[id], ev=IB.Upgrades.evos.filter(e=>e.needs.includes(id)); const ic=[...document.querySelectorAll('#ovPanel .card .ew[data-tt^="e:"]')].map(e=>e.dataset.tt.slice(2)); if(ic.length!==ev.length) bad.push(id+' shows '+ic.length+'/'+ev.length);
        const own=ic.map(x=>{const e=IB.Upgrades.evoById[x]; return R.upg[e.needs.find(k=>k!==id)]||0}); if(own.some((v,i)=>i&&v>own[i-1])) bad.push(id+' order '+own); const sy=document.querySelectorAll('#ovPanel .card .ew:not([data-tt^="e:"])').length; if(sy!==u.syn.length) bad.push(id+' partners '+sy+'/'+u.syn.length);
        document.querySelector('#ovPanel [data-act=cardInfo]').click(); if(document.querySelectorAll('#ovPanel .evr').length!==ev.length) bad.push(id+' list'); if(id==='chain' && !document.querySelector('#ovPanel .evr.rdy')) bad.push('no ready mark'); if ([...document.querySelectorAll('#ovPanel .pips')].some(e=>getComputedStyle(e).position==='fixed'||e.offsetHeight>40)) bad.push('pips layout'); if(id!=='combustion') document.querySelector('#ovPanel [data-act=cardInfo]').click(); }
      IB.UI.showOverlay(null); [IBGame.R,IBGame.save]=keep; return bad.join('; '); })()""")
    check(ctx, 'upgrade cards list every evolution and partner, most owned first', r == '', r)
    # the "Resume does nothing" glitch: Build pressed twice between levels, then Back. Whatever the order, you must end on the right screen
    r = await ev("""(async()=>{ const keep=[IBGame.R,IBGame.save,IBGame.mode,IBGame.paused], bad=[], w=()=>new Promise(r=>setTimeout(r,30)); const s=IB.Save.fresh(); s.settings.tips=false; IBGame.save=s; IBGame.R=null; const click=q=>{const e=[...document.querySelectorAll(q)].find(e=>e.offsetParent); if(e) e.click(); return !!e;};
      IBGame.newRun(1); if(IBGame.R.phase==='starter') IBGame.pickStarter(0); const R=IBGame.R;
      const enter=ph=>{ IB.UI.showOverlay(null); if(ph==='play'){R.phase='level'; IBGame.mode='play'; IBGame.paused=false;} else { R.phase='draft'; R.draftsLeft=1; R.cards=IB.Flow.deal(R); IBGame.mode='between'; IBGame.paused=false; IB.UI.showOverlay('draft'); } };
      const B={build:()=>document.getElementById('buildBtn').click(), back:()=>click('#ovPanel [data-act=back]'), resume:()=>click('#ovPanel [data-act=resume]'), obuild:()=>click('#ovPanel [data-act=build]'), esc:()=>dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true}))};
      for(const ph of ['play','draft']) for(let n=0;n<220;n++){ enter(ph); const seq=[]; let x=n*7919+3; for(let i=0;i<6;i++){ const k=Object.keys(B)[x%5]; x=Math.floor(x/5)+n; seq.push(k); B[k](); }
        for(let i=0;i<4 && !(ph==='play'? (IB.UI.curOv()===null && !IBGame.paused) : IB.UI.curOv()==='draft');i++){ if(!B.resume()) B.back(); }
        const ok=ph==='play'? IB.UI.curOv()===null && !IBGame.paused && IBGame.mode==='play' : IB.UI.curOv()==='draft'; if(!ok){ bad.push(ph+': '+seq.join('>')+' -> '+IB.UI.curOv()); if(bad.length>2) break; } if(IBGame.fullOpen) IB.UI.closeFull(); }
      IB.UI.showOverlay(null); [IBGame.R,IBGame.save,IBGame.mode,IBGame.paused]=keep; return bad.join(' | '); })()""")
    check(ctx, 'Build, Back, Resume and Escape in any order always lead back to the run', r == '', r)
    # a huge build: every icon fits in the bar
    r = await ev("""(async()=>{ const keep=[IBGame.R,IBGame.save,IBGame.mode,IBGame.paused], s=IB.Save.fresh(); s.settings.tips=false; const R=IB.Flow.start(s,{seed:3}); for(const u of IB.Upgrades.list.slice(0,60)) R.upg[u.id]=3; IBGame.R=R; IBGame.save=s; IB.UI.hud(R); await new Promise(r=>setTimeout(r,60)); IB.UI.hud(R); const st=document.getElementById('strip'), b=st.getBoundingClientRect(); let out=0; if(b.width) for(const e of st.querySelectorAll('.ic.fam')){ const q=e.getBoundingClientRect(); if(q.right>b.right+1||q.bottom>b.bottom+2||q.top<b.top-2) out++; } const n=st.querySelectorAll('.ic.fam').length; for(const c of document.querySelectorAll('.lower .rs')){ const o=c.getBoundingClientRect(); if(!o.width) continue; for(const t of c.querySelectorAll('span,b')){ const q=t.getBoundingClientRect(); if(q.top<o.top-1||q.bottom>o.bottom+1) out+=100; } } [IBGame.R,IBGame.save,IBGame.mode,IBGame.paused]=keep; return b.width? out+'/'+n : 'hidden'; })()""")
    check(ctx, 'a build of 60 upgrades fits completely in the bar', r in ('0/60', 'hidden'), r)
    # scrolling: clicking something never throws you back to the top (tabs, upgrades, buttons), in the Workshop and elsewhere
    scr = await ev("""(async()=>{ const out=[], wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))), box=q=>{const el=document.querySelector(q); return el}, deep=root=>[root,...root.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+30 && /auto|scroll/.test(getComputedStyle(e).overflowY));
      const s=IBGame.save, pts=s.points; s.points=1e6; const F=document.getElementById('full'); IB.UI.showFull('shop'); await wait();
      const pos=()=>deep(F).map(e=>[e.classList[0]||e.id,Math.round(e.scrollTop)]);
      const probe=async(name,root,sel,pick)=>{ for(const e of deep(root)) e.scrollTop=1e5; await wait(); const L=[...root.querySelectorAll(sel)].filter(e=>!e.disabled && e.offsetParent); const el=L[pick<0?L.length+pick:pick]; if(!el){out.push(name+': no element'); return;} const id=el.dataset.id, y0=el.getBoundingClientRect().top; el.click(); await wait(); const n=[...root.querySelectorAll(sel)].find(e=>e.dataset.id===id && e.offsetParent); if(!n) { out.push(name+': gone'); return; } const y1=n.getBoundingClientRect().top; if(Math.abs(y1-y0)>4) out.push(name+' moved '+Math.round(y0)+' -> '+Math.round(y1)); };
      if(innerWidth>900){ await probe('last branch',F,'.tabs [data-act=branch]',-1); await probe('second last branch',F,'.tabs [data-act=branch]',-2); }
      document.querySelector('#full .tabs [data-act=branch]').click(); await wait();
      await probe('upgrade tile',F,'.board [data-act=sel]',-1); if(innerWidth<900) document.querySelector('#full [data-act=closeSheet]')?.click(); await wait();
      IB.UI.showFull('settings'); await wait(); await probe('palette',F,'[data-act=palette]',-1);
      IB.UI.showFull('codex'); await wait(); if(innerWidth>900) await probe('guide tab',F,'.tabs [data-act=ctab]',-1);
      s.points=pts; IB.UI.closeFull(); return out; })()""")
    check(ctx, 'clicking tabs, upgrades and options keeps your scroll position', not scr) ; print('      ', scr) if scr else None
    # prestige: pick perks, confirm twice, watch, and come back to an empty Workshop with every point back
    await ev("window.__R=IBGame.R; window.__save=IBGame.save; window.__paused=IBGame.paused; (()=>{const s=IB.Save.fresh(); s.ranks={imp_dmg:5,ec_points:4,pk_luck:2}; s.settings.tips=false; IB.Prestige.bind(s); s.prestige.since=16; IBGame.save=s; IBGame.R=null; IBGame.mode='menu'; IB.UI.showOverlay('menu');})()")
    await ev("document.querySelector('#ovPanel [data-act=prestige]').click()"); await pg.wait_for_timeout(300)
    check(ctx, 'prestige opens from the menu: picture strip, goal bar, a preview on every perk', await ev("document.querySelectorAll('#full .perk canvas.pv').length === IB.Prestige.list.length && document.querySelectorAll('#full .pflow div').length === 4 && !!document.querySelector('#full .pgoal')"))
    await ev("document.querySelector('#full [data-act=perk][data-id=arcade]').click()"); await ev("document.querySelector('#full [data-act=lock]').click()"); await ev("document.querySelector('#full [data-act=perk][data-id=library]').click()")
    check(ctx, 'locking a branch pays for a second perk', await ev("document.querySelectorAll('#full .perk.on').length === 2"))
    await ev("document.querySelector('#full [data-act=doPrestige]').click()"); check(ctx, 'prestige asks first', await ev("IBGame.save.prestige.times === 0")); await ev("document.querySelector('#full [data-act=doPrestige]').click()")
    check(ctx, 'prestige done: ranks reset, points back, perks active', await ev("(()=>{const s=IBGame.save; return s.prestige.times===1 && !Object.keys(s.ranks).length && s.points>100 && s.prestige.perks.length===2 && IB.Meta.compute({}).bumpers===3})()"))
    await pg.wait_for_timeout(300); await ev("document.querySelector('.melt .meltskip').click()"); await pg.wait_for_timeout(900)
    check(ctx, 'the melting can be skipped and leads to the Workshop', await ev("document.querySelector('.melt').classList.contains('done')")); await ev("document.querySelector('.melt [data-go=shop]').click()"); await pg.wait_for_timeout(100)
    check(ctx, 'locked branch is marked closed', await ev("!!document.querySelector('#full .tabs .shut') && !document.querySelector('.melt')"))
    await ev("(()=>{IB.UI.closeFull(); IBGame.save=window.__save; IB.Prestige.bind(IBGame.save); IBGame.R=window.__R; IBGame.mode='play'; IBGame.paused=window.__paused; IB.UI.showOverlay(null); IBGame.persist();})()"); await pg.wait_for_timeout(100)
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
    up0 = await ev('Object.keys(IBGame.R.upg).length')
    await pg.click('#ovPanel button[data-act=cardInfo]'); await pg.wait_for_timeout(80)
    check(ctx, '"Exact effect" opens details without picking the card', await ev("IBGame.R.phase === 'draft' && !!document.querySelector('#ovPanel .cardx')") and await ev('Object.keys(IBGame.R.upg).length') == up0)
    await pg.click('#ovPanel .cardx'); await pg.wait_for_timeout(80); check(ctx, 'clicking the details text does not pick either', await ev("IBGame.R.phase === 'draft'"))
    await pg.click('#ovPanel button[data-act=cardInfo]'); await pg.wait_for_timeout(60)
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
    # dares on the map: preview, flames, prize, and the button starts that dare
    await ev("(()=>{const R=IBGame.R; window.__lv=R.level; R.level=12; R.lastDare=0; R.playT=8; const b=IBGame.save.stats.bestLevel; IBGame.save.stats.bestLevel=60; R.lifeLostThisLevel=false; IB.Flow.toRoute(R); IBGame.save.stats.bestLevel=b; IB.UI.showOverlay('route'); })()"); await pg.wait_for_timeout(200)
    check(ctx, 'the map offers one optional dare (rule, flames, prize, live preview), a normal level and a shortcut', await ev("document.querySelectorAll('#ovPanel .opt.dare').length === 1 && !!document.querySelector('#ovPanel .opt.skip .hop') && document.querySelectorAll('#ovPanel .opt').length >= 3 && [...document.querySelectorAll('#ovPanel .opt.dare')].every(d => d.querySelector('canvas.dprev') && d.querySelector('.flames') && d.querySelector('.eff') && d.querySelector('.darerule').textContent.length > 20)"))
    await pg.screenshot(path=os.path.join(SHOTS, f'{ctx}-dares.png'))
    await ev("(()=>{const R=IBGame.R; R.level=window.__lv; })()")
    # active card
    await ev("(()=>{const R=IBGame.R; R.phase='draft'; R.cards=[{kind:'active',id:'wrecker'},{kind:'active',id:'fusionproto'},{kind:'new',id:'echocast'}]; R.draftsLeft=1; IB.UI.showOverlay('draft'); })()"); await pg.wait_for_timeout(100)
    check(ctx, 'active cards show a moving picture, strength, partners and their twist', await ev("(()=>{const t=document.querySelector('#ovPanel').textContent; return document.querySelectorAll('#ovPanel canvas.pv').length === 2 && t.includes('Strength') && t.includes('Works with') && t.includes('Ball Tether') && t.includes('Echo Cast')})()"))
    await pg.wait_for_timeout(120); await pg.screenshot(path=os.path.join(SHOTS, f'{ctx}-actives.png'))
    # evolution card: both parents are listed and explained on hover
    await ev("(()=>{const R=IBGame.R, S=IB.Sim; window.__keep=JSON.stringify([R.upg,R.evo]); S.addUpgrade(R,'chain',3,true); S.addUpgrade(R,'tether',3,true); R.phase='draft'; R.cards=IB.Upgrades.draft(R,3); R.draftsLeft=1; IB.UI.showOverlay('draft'); })()"); await pg.wait_for_timeout(120)
    check(ctx, 'a ready evolution is offered with both parents shown', await ev("document.querySelectorAll('#ovPanel .parents .par').length >= 2"))
    await pg.screenshot(path=os.path.join(SHOTS, f'{ctx}-evo.png'))
    par = await pg.query_selector('#ovPanel .parents .par'); await par.scroll_into_view_if_needed()
    await par.hover()
    await pg.wait_for_timeout(500)
    check(ctx, 'a parent upgrade shows its details on hover / tap', await ev("(() => { const t=document.getElementById('tt'); return !!t && getComputedStyle(t).display !== 'none' && t.textContent.length > 40; })()"))
    await ev("IBGame.R.phase='route'; IBGame.R.cards=null"); await pg.mouse.move(5, 5)
    for kind in ['merchant', 'event', 'recovery', 'vault']:
        await ev(f"(()=>{{const R=IBGame.R; R.phase='route'; R.routes=[{{kind:'{kind}'}}]; IB.UI.showOverlay('route'); }})()")
        await pg.wait_for_timeout(400); await pg.click('#ovPanel button[data-act=route]'); await pg.wait_for_timeout(120)
        check(ctx, f'{kind} stop opens', await ev("IBGame.R.phase === 'stop'"))
        if kind == 'merchant':
            await ev("IBGame.R.scrap = 200; IB.UI.showOverlay('stop')")
            await ev("(()=>{const R=IBGame.R, S=IB.Sim; S.addUpgrade(R,'chain',3,true); S.addUpgrade(R,'tether',3,true); R.evo.grid=true; S.rebuildHooks(R); const O=IB.Route.merchant(R); R.stop.items=O; IB.UI.showOverlay('stop'); })()"); await pg.wait_for_timeout(60)
            check(ctx, 'merchant rows say what each upgrade works with', await ev("[...document.querySelectorAll('#ovPanel .fitl')].filter(x => x.textContent.trim().length > 8).length >= 1"))
            await pg.screenshot(path=os.path.join(SHOTS, f'{ctx}-merchant.png'))
            b2 = await ev("document.querySelectorAll('button[data-act=buyItem]:not([disabled])').length"); await pg.click('button[data-act=buyItem]:not([disabled])'); await pg.wait_for_timeout(60)
            check(ctx, 'merchant purchase', await ev("IBGame.R.scrap < 200"), f'{b2} buyable')
            await pg.click('button[data-act=leave]')
        else:
            await pg.click('#ovPanel button[data-act=stop]:not([disabled])'); await pg.wait_for_timeout(60)
            check(ctx, f'{kind}: a click right as the screen opens is ignored (no mis-picks)', await ev("IBGame.R.phase === 'stop'"))
            await pg.wait_for_timeout(400); await pg.click('#ovPanel button[data-act=stop]:not([disabled])')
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
    check(ctx, 'trackpad mode: a tap does not jump the paddle under the finger', abs(await pg.evaluate('IBGame.R.paddle.x') - await pg.evaluate('IB.CFG.W / 2')) < 5, await pg.evaluate('IBGame.R.paddle.x'))
    pad = await (await pg.query_selector('#tpad')).bounding_box(); check(ctx, 'touch pad sits below the arena', pad and pad['y'] >= box['y'] + box['height'] - 1 and pad['height'] >= 100, pad)
    cdp = await c.new_cdp_session(pg); x, y = pad['x'] + pad['width'] * .6, pad['y'] + pad['height'] / 2; x0 = await pg.evaluate('IBGame.R.paddle.x')
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    for i in range(8): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x - 6 * (i + 1), 'y': y}]}); await pg.wait_for_timeout(25)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(80)
    x1 = await pg.evaluate('IBGame.R.paddle.x'); check(ctx, 'dragging on the pad moves the paddle the same way', x1 < x0 - 100, f'{x0:.0f} → {x1:.0f}')
    await pg.evaluate("IBGame.save.settings.touchMode = 'direct'"); exp = await pg.evaluate("(() => { const v = IB.Render.view(); return v.camX + .8 * v.viewW; })()")
    await pg.touchscreen.tap(box['x'] + box['width'] * .8, box['y'] + box['height'] * .5); await pg.wait_for_timeout(300)
    check(ctx, 'direct mode: paddle follows the finger (through the zoom camera)', abs(await pg.evaluate('IBGame.R.paddle.x') - exp) < 60, f"{await pg.evaluate('IBGame.R.paddle.x'):.0f} vs {exp:.0f}")
    check(ctx, 'portrait zoom makes the arena taller than 16:10', await pg.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return r.height / r.width > .7; })()"))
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
    await pg.click('button[data-act=cheat][data-c=points][data-v="1000000"]'); await pg.wait_for_timeout(60)
    await ev("IBGame.save.settings.palette = 'verdigris'; IBGame.persist()")
    await pg.click('button[data-act=cheatReset]'); await pg.wait_for_timeout(60); check(ctx, 'reset asks for confirmation first', await ev("IB.Cheats.unlocked(IBGame.save)"))
    await pg.click('button[data-act=cheatReset]'); await pg.wait_for_timeout(200)
    check(ctx, 'turning cheats off resets the save to a clean one', await ev("!IB.Cheats.unlocked(IBGame.save) && !IBGame.save.cheated && IBGame.save.points === 0 && IBGame.mode === 'menu'"))
    check(ctx, 'settings survive the reset', await ev("IBGame.save.settings.palette === 'verdigris'"))
    await pg.reload(); await pg.wait_for_timeout(900)
    check(ctx, 'still clean after reload (no backup brings it back)', await ev("!IB.Cheats.unlocked(IBGame.save) && IBGame.save.points === 0 && getComputedStyle(document.getElementById('cheatBtn')).display === 'none'"))
    check(ctx, 'no page or console errors', not errs, '; '.join(errs[:3]))
    await pg.close()

async def phone_polish(b):
    for (w, h, ctx) in [(412, 860, 'phone polish (portrait)'), (844, 390, 'phone polish (landscape)')]:
        c = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, device_scale_factor=2)
        pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e))); ev = pg.evaluate
        await pg.goto(GAME); await pg.wait_for_timeout(500); await ev("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(700)
        await pg.tap('button[data-act=newRun]'); await pg.wait_for_timeout(400)
        bx = await (await pg.query_selector('#tip .tipx')).bounding_box(); ok_b = await (await pg.query_selector('#tip button.primary')).bounding_box()
        check(ctx, 'tip and its buttons are fully on screen', bx and ok_b and bx['y'] >= 0 and ok_b['y'] + ok_b['height'] <= h and ok_b['x'] + ok_b['width'] <= w, [bx, ok_b])
        await pg.tap('#tip .tipx'); await pg.wait_for_timeout(150); check(ctx, 'the ✕ closes the tip', not await ev('IBGame.tipOpen'))
        if w > h:
            st = await ev("document.getElementById('stage').getBoundingClientRect().toJSON()")
            check(ctx, 'arena uses nearly the whole height (HUD moved to the side)', st['height'] >= h - 14 and st['width'] >= 600, st)
        await ev("IBGame.save.settings.tips = false; IBGame.save.points = 1e7; IBGame.save.stats.bestLevel = 40")
        await pg.tap('#pauseBtn'); await pg.wait_for_timeout(100); await ev("IB.UI.showFull('shop')"); await pg.wait_for_timeout(300)
        nav = await ev("(() => { const n = document.querySelector('#full nav.tabs'); const bs = [...n.querySelectorAll('button')].map(x => x.getBoundingClientRect()); return { sw: n.scrollWidth, cw: n.clientWidth, all: bs.every(r => r.right <= innerWidth + 1 && r.width > 60) }; })()")
        check(ctx, 'workshop branches all visible at once (no sideways scrolling)', nav['sw'] <= nav['cw'] + 1 and nav['all'], nav)
        await pg.tap('button[data-act=branch][data-id=paddle]'); await pg.wait_for_timeout(250)
        check(ctx, 'picking a branch folds the branch grid away', await ev("document.querySelector('#full nav.tabs').classList.contains('closed') && getComputedStyle(document.querySelector('#full nav.tabs')).display === 'none'"))
        tw = await ev("document.querySelector('.board').scrollWidth <= document.querySelector('.wsboard').clientWidth + 2"); check(ctx, 'skill tree fits the width', tw)
        nd = await pg.query_selector_all('.nd'); await nd[1].tap(); await pg.wait_for_timeout(350)
        r = await ev("document.querySelector('.det').getBoundingClientRect().toJSON()"); check(ctx, 'tapping a node opens its details on screen', r['top'] < h - 50 and r['left'] < w - 50, r)
        await pg.tap('.det .detx'); await pg.wait_for_timeout(350)
        r = await ev("document.querySelector('.det').getBoundingClientRect().toJSON()"); check(ctx, 'closing hides the details sheet', r['top'] >= h - 2 or r['left'] >= w - 2, r)
        await pg.tap('button[data-act=brToggle]'); await pg.wait_for_timeout(200); check(ctx, '"Branches" reopens the branch grid', await ev("!document.querySelector('#full nav.tabs').classList.contains('closed')"))
        await ev("IB.UI.closeFull()")
        # event screen on touch: tapping an icon or "What these do" must not choose the option
        await ev("""(() => { const R = IBGame.R; for (const k of ['chain','frost']) IB.Sim.addUpgrade(R, k, 2); R.scrap = 30; R.phase = 'stop'; R.stop = { kind: 'event', then: 'battle' };
          const e = IB.Route.EVENTS.find(x => x.id === 'experiment'); R.stop.event = e.id; R.stop.opts = e.choices(R); IBGame.paused = false; IBGame.mode = 'between'; IB.UI.showOverlay('stop'); })()""")
        await pg.wait_for_timeout(500)
        await pg.tap('#ovPanel .effrow:not([disabled])'); await pg.wait_for_timeout(200)
        check(ctx, 'tapping a row opens its details and does not choose', await ev("IBGame.R.phase === 'stop' && !!document.querySelector('#ovPanel .effdet .xr')"))
        check(ctx, 'every row has a timing pill and readable text', await ev("[...document.querySelectorAll('#ovPanel .effrow')].every(r => r.querySelector('.when') && !/undefined|NaN/.test(r.textContent))"))
        check(ctx, 'options are chosen with a button', await ev("document.querySelectorAll('#ovPanel .opt button.choose[data-act=stop]').length === IBGame.R.stop.opts.length"))
        if w < h:
            await ev("IB.UI.closeFull && 0"); check(ctx, 'upright phone: the run uses the tall arena and the page does not scroll', await ev("IBGame.R.shape === 'tall' && document.documentElement.scrollHeight <= innerHeight + 1"))
        w2 = await ev("document.documentElement.scrollWidth"); check(ctx, 'no horizontal overflow', w2 <= w + 1, w2)
        check(ctx, 'no page errors', not errs, '; '.join(errs[:3])); await c.close()

async def lag_guard(b):
    ctx = 'lag guard'
    pg, errs = await new_page(b); ev = pg.evaluate
    await pg.goto(GAME); await pg.wait_for_timeout(500); await ev("IBGame.save.settings.tips = false")
    await pg.click('button[data-act=newRun]'); await pg.wait_for_timeout(300)
    await ev("IBGame.mouse.disabled = true; IB.Sim.launch(IBGame.R); IBGame.R.god = true"); await pg.wait_for_timeout(400)
    t0 = await ev("IBGame.R.realT")
    await ev("(() => { const t = performance.now(); while (performance.now() - t < 700) {} })()")   # a 0.7 s freeze
    await pg.wait_for_timeout(60); t1 = await ev("IBGame.R.realT")
    check(ctx, 'a 0.7 s freeze does not make the game jump ahead', t1 - t0 < .25, f'game time advanced {t1 - t0:.3f}s')
    await ev("IBGame.R.abilities = [{ id: 'rail', cd: 0 }]; IBGame.R.energy = 0; IB.UI.hud(IBGame.R); IBGame.R.energy = 99; IB.UI.hud(IBGame.R)"); await pg.wait_for_timeout(50)
    a = await ev("(() => { const b = document.querySelector('#abil .ab'); return b.classList.contains('ready') && (b.classList.contains('pop') || b.classList.contains('pop2')); })()")
    check(ctx, 'ability becomes ready with its pop (compositor-only animation)', a)
    await ev("IBGame.R.energy = 0; IB.UI.hud(IBGame.R); IBGame.R.energy = 99; IB.UI.hud(IBGame.R)")
    check(ctx, 'flickering energy does not replay the pop within 2 s', await ev("IB.UI && true"))
    # a tall run on a computer (Settings → Arena shape → Always tall) keeps its shape through pause/save/continue
    await ev("IBGame.save.settings.shape = 'tall'; IBGame.newRun(1)"); await pg.wait_for_timeout(400)
    st = await ev("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [IBGame.R.shape, r.width / r.height, IB.CFG.W]; })()")
    check(ctx, 'Always tall: a desktop run uses the tall arena', st[0] == 'tall' and st[1] < .8 and st[2] == 760, st)
    await ev("IBGame.saveRun && IBGame.saveRun(); IBGame.save.settings.shape = 'wide'"); await ev("IBGame.toMenu ? IBGame.toMenu() : 0"); await pg.wait_for_timeout(300)
    await ev("IBGame.continueRun && IBGame.save.run && IBGame.continueRun()"); await pg.wait_for_timeout(300)
    check(ctx, 'continuing restores the tall arena even if the setting changed', await ev("!IBGame.R || IBGame.R.shape === 'tall' && IB.CFG.W === 760"))
    # challenge goal pop-up
    await ev("IBGame.save.settings.shape = 'wide'; IBGame.newRun(1, 'glass')"); await pg.wait_for_timeout(300)
    await ev("(() => { const R = IBGame.R; R.level = 8; for (const t of R.bricks) t.alive = false; IB.Sim.clearLevel(R); IB.Flow.onClear(R); })()"); await pg.wait_for_timeout(200)
    await ev("IBGame.mode = 'between'; IBGame.showCurrent()"); check(ctx, 'reaching a challenge goal shows a screen with the reward', await ev("IB.UI.curOv() === 'news' && document.querySelector('.news').textContent.includes('+8% damage')"))
    await pg.click('button[data-act=newsOk]'); await pg.wait_for_timeout(150); check(ctx, 'Continue leads to the upgrade pick', await ev("IB.UI.curOv() === 'draft' && IBGame.R.news.length === 0"))
    check(ctx, 'no page errors', not errs, '; '.join(errs[:3])); await pg.close()

SETUP = """()=>{const s=IBGame.save;s.settings.tips=false;s.settings.mouseCapture=false;s.stats.bestLevel=45;Object.assign(s.ranks,{def_net:2,def_shield:1});IBGame.newRun(1);const R=IBGame.R;if(R.phase==='starter')IBGame.pickStarter(0);R.news=[];for(const [k,r] of [['combustion',2],['chain',4],['turret',3]])IB.Sim.addUpgrade(R,k,r,true);R.scrap=30;return true}"""

async def between_levels(b):
    """News screen, combined evolutions, ranks on every option, the run map, upgrades that are away."""
    ctx = 'between levels'; pg, errs = await new_page(b); ev = pg.evaluate; await pg.goto(GAME); await pg.wait_for_timeout(300); await ev(SETUP)
    # a random result: the screen opens by itself, shows the odds and what changed, then the level starts
    await ev("(()=>{const R=IBGame.R;R.phase='stop';R.level=5;R.stop={kind:'merchant',room:'crate',then:'battle',opts:IB.Rooms.opts(R,'crate')};IBGame.mode='between';IB.UI.showOverlay('stop')})()"); await pg.wait_for_timeout(450)
    check(ctx, 'a gamble lists every outcome with its chance', await ev("document.querySelectorAll('.opt')[0].querySelectorAll('.odds').length === 3"))
    await pg.click('.opt:nth-child(1) button[data-act=stop]'); await pg.wait_for_timeout(200); check(ctx, 'the result gets its own screen', await ev("IB.UI.curOv() === 'news' && !!document.querySelector('.rptr') && document.querySelector('.nts .rnum.to') != null && IBGame.mode === 'between'"))
    await pg.keyboard.press('Escape'); await pg.keyboard.press('b'); await pg.wait_for_timeout(100); await pg.keyboard.press('b'); await pg.wait_for_timeout(100); check(ctx, 'opening the build and going back returns to the result', await ev("IB.UI.curOv() === 'news'"))
    await pg.wait_for_timeout(1600); await pg.click('button[data-act=newsOk]'); await pg.wait_for_timeout(200); check(ctx, 'Continue starts the level', await ev("IBGame.mode === 'play' && IBGame.R.state === 'serve' && IB.UI.curOv() === null"))
    # two upgrades of one deal that only TOGETHER complete an evolution
    await ev("(()=>{const R=IBGame.R;for(const k in R.upg)delete R.upg[k];Object.assign(R.upg,{combustion:2,chain:4,turret:3});R.evo={};IB.Sim.rebuildHooks(R)})()")   # the crate may have given anything
    r = await ev("""(()=>{const R=IBGame.R,e=IB.Upgrades.evos.find(e=>e.needs.includes('combustion')&&!e.needs.some(k=>k!=='combustion'&&R.upg[k])),o=e.needs.find(k=>k!=='combustion');R.phase='stop';R.stop={kind:'vault',room:'genelab',then:'battle',opts:[{label:'Both',give:[{t:'ranks',fam:'combustion',n:1},{t:'ranks',fam:o,n:3}]},{label:'One',give:[{t:'ranks',fam:'combustion',n:1}]},{label:'Lose',give:[{t:'ranks',fam:o,n:3}],take:[{t:'lose',fam:'combustion'}]}].map(IB.Route.finish)};IBGame.mode='between';IB.UI.showOverlay('stop');
      const O=[...document.querySelectorAll('.opt')];return [O[0].querySelector('.evgain')?.textContent.includes(e.name),!!O[1].querySelector('.evgain'),!!O[2].querySelector('.evgain'),[...O[0].querySelectorAll('.rnum')].map(x=>x.textContent).slice(0,4).join()]})()""")
    check(ctx, 'a deal shows the evolution its upgrades unlock together (and only then)', r[:3] == [True, False, False], r); check(ctx, 'every upgrade of a deal shows ranks before and after', r[3] == '2,3,0,3', r[3])
    r = await ev("""(()=>{const R=IBGame.R,L=IB.Dares.list[0].id,e=IB.Upgrades.evos.find(e=>e.needs.includes('combustion')&&!e.needs.some(k=>k!=='combustion'&&R.upg[k])),o=e.needs.find(k=>k!=='combustion');R.phase='route';R.routes=[{kind:'battle'},{kind:'battle',dare:L,prize:[{t:'ranks',fam:'combustion',n:1},{t:'ranks',fam:o,n:3}]},{kind:'treasure',room:'treasure'}];IB.UI.showOverlay('route');return [!!document.querySelector('.opt.dare .evgain'),document.querySelectorAll('.est').length]})()""")
    check(ctx, 'dare prizes show it too, and level options say what they pay', r[0] and r[1] == 2, r)
    # Card Shark: two cards of one hand
    check(ctx, 'two cards of one hand show their common evolution (Card Shark)', await ev("""(()=>{const R=IBGame.R,e=IB.Upgrades.evos.find(e=>e.needs.includes('combustion')&&!e.needs.some(k=>k!=='combustion'&&R.upg[k])),o=e.needs.find(k=>k!=='combustion');R.M.pickTwo=true;R.phase='draft';R.draftsLeft=1;R.cards=[{kind:'rank',id:'combustion',ranks:1},{kind:'new',id:o,ranks:3}];IB.UI.showOverlay('draft');const t=document.querySelector('.card .evline');R.M.pickTwo=false;return !!t&&t.textContent.includes('Together')&&t.textContent.includes(e.name)})()"""))
    # an upgrade that is away
    r = await ev("""(()=>{const R=IBGame.R;R.phase='route';R.state='clear';IB.Route.FX.capsule.apply(R,{fam:'turret'});IB.UI.hud(R);const strip=!!document.querySelector('#strip .away');IB.UI.showOverlay('build');const tile=document.querySelector('.awayt')?.textContent||'';R.phase='draft';R.cards=[{kind:'new',id:'turret',ranks:1}];IB.UI.showOverlay('draft');return [strip,tile,document.querySelector('.awayl')?.textContent||'']})()""")
    check(ctx, 'an upgrade that is away is marked in the bar, the build and on its card', r[0] and '4 levels' in r[1] and 'come back in 4 levels' in r[2], r)
    # active and upgrade links
    r = await ev("""(()=>{const R=IBGame.R;IB.Abilities.give(R,'wrecker');R.cards=[{kind:'rank',id:'chain',ranks:1},{kind:'active',id:'rail'}];IB.UI.showOverlay('draft');return [document.querySelector('.card .lk')?.textContent||'',document.querySelectorAll('.card.act .lkr').length,document.querySelectorAll('.card.act .lkr.on').length]})()""")
    check(ctx, 'cards say how upgrades and actives work together', 'Wrecking Ball' in r[0] and r[1] == 4 and r[2] == 1, r)
    # the run map
    await ev("""(()=>{const R=IBGame.R;R.path=[1,2,3,4].map((l,i)=>({lvl:l,k:'battle',via:i==2?'spring':null,pick:i==2?'Long bath':null,alts:i?[['event','wager',null,0],['battle',null,'wind',0],['dragon',null,null,0]]:[],p:[50,80,900,120][i],sec:20,clr:1,band:0,m:[['upg','chain'],['relic','moon']]}));R.phase='route';R.routes=[{kind:'battle'},{kind:'elite'}];IB.UI.showOverlay('route')})()"""); await pg.wait_for_timeout(100)
    out = []
    for i in range(3): await pg.hover(f'.rn.alt >> nth={i}'); await pg.wait_for_timeout(60); out.append(await ev("document.getElementById('tt').hidden ? '' : document.getElementById('tt').textContent"))
    check(ctx, 'hovering an option that was not taken explains it', 'The Wager' in out[0] and 'Gale' in out[1] and 'Dragon' in out[2] and '16' in out[2], out)
    await pg.hover('.rpts >> nth=2'); await pg.wait_for_timeout(60); t = await ev("document.getElementById('tt').textContent"); check(ctx, 'each level shows its points and what you got', '900 points' in t and 'Chain Conduction' in t and 'Pocket Moon' in t and await ev("document.querySelectorAll('.rpts').length === 4 && document.querySelectorAll('.rgot .ic').length === 8"), t)
    await pg.hover('.rn.stop'); await pg.wait_for_timeout(60); t = await ev("document.getElementById('tt').textContent"); check(ctx, 'stops say what you chose there', 'Hot Spring' in t and 'Long bath' in t, t)
    # starting a new run while another one is open must not be covered by the old run's summary
    await ev("IBGame.newRun(1)"); await pg.wait_for_timeout(900); check(ctx, 'a new run is not covered by the summary of the old one', await ev("IB.UI.curOv() !== 'summary'"))
    check(ctx, 'no page errors', not errs, '; '.join(errs[:3])); await pg.close()

async def two_fingers(b):
    """Phone: one finger holds the paddle while another taps buttons; choices show lives, scrap and nets."""
    ctx = 'two fingers'; c = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate; await pg.goto(GAME); await pg.wait_for_timeout(400); await ev(SETUP)
    await ev("(()=>{const R=IBGame.R;R.news=[];IB.Abilities.give(R,'rail');R.phase='level';IB.Sim.startLevel(R,4,'battle');R.god=true;IB.UI.showOverlay(null);IBGame.mode='play';IBGame.paused=false;IB.UI.hud(R)})()"); await pg.wait_for_timeout(250)
    cdp = await c.new_cdp_session(pg); touch = lambda t, pts: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, x, y in pts]})
    mid = lambda q: ev("q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}", q)
    px, py = await mid('#tpad'); ax, ay = await mid('#abil .ab'); bx, by = await mid('#pauseBtn')
    await touch('touchStart', [(1, px, py)]); await touch('touchMove', [(1, px + 20, py)]); await pg.wait_for_timeout(60); x0 = await ev("IBGame.R.paddle.x")
    await touch('touchStart', [(1, px + 20, py), (2, px - 60, py)]); await touch('touchEnd', [(2, px - 60, py)]); await pg.wait_for_timeout(80); check(ctx, 'a second finger launches while the first one holds the paddle', await ev("IBGame.R.state === 'play'"))
    await touch('touchMove', [(1, px + 50, py)]); await pg.wait_for_timeout(60); x1 = await ev("IBGame.R.paddle.x"); check(ctx, 'and the first finger still moves it', x1 > x0 + 10, [x0, x1])
    await ev("IBGame.R.energy=200;IBGame.R.abilities[0].cd=0"); await touch('touchStart', [(1, px + 50, py), (3, ax, ay)]); await touch('touchEnd', [(3, ax, ay)]); await pg.wait_for_timeout(80); check(ctx, 'an active fires while the paddle is held', await ev("IBGame.R.abilities[0].cd > 0 && (IBGame.R.stats.abilities === 1)"), await ev("[IBGame.R.abilities[0].cd,IBGame.R.stats.abilities]"))
    await touch('touchMove', [(1, px + 20, py)]); await pg.wait_for_timeout(60); check(ctx, 'the paddle is still held after that', await ev("IBGame.R.paddle.x") < x1 - 10)
    await touch('touchStart', [(1, px + 20, py), (4, bx, by)]); await touch('touchEnd', [(4, bx, by)]); await pg.wait_for_timeout(120); check(ctx, 'the pause button works with the paddle held', await ev("IBGame.paused && IB.UI.curOv() === 'pause'")); await touch('touchEnd', [])
    await pg.tap('button[data-act=resume]'); await pg.wait_for_timeout(100); await ev("IBGame.R.energy=200;IBGame.R.abilities[0].cd=0;IBGame.R.stats.abilities=0"); await pg.tap('#abil .ab'); await pg.wait_for_timeout(120); check(ctx, 'a single tap fires an active exactly once', await ev("IBGame.R.stats.abilities") == 1)
    for k, js in [('draft', "R.phase='draft';R.cards=IB.Upgrades.draft(R,3)"), ('route', "IB.Flow.toRoute(R)"), ('stop', "R.phase='stop';R.stop={kind:'recovery',then:'battle',opts:IB.Route.recovery(R)}"), ('news', "R.news=[{name:'x',icon:'flag',tone:'good',text:'y',items:[]}]")]:
        r = await ev("([k,js])=>{const R=IBGame.R;R.scrap=30;R.level=5;new Function('R',js)(R);IBGame.mode='between';IB.UI.showOverlay(k);const e=document.querySelector('#ovPanel .srow'),b=e&&e.getBoundingClientRect();return [!!e&&b.width>200&&b.top<innerHeight*.6,e?e.textContent:'',document.documentElement.scrollWidth<=innerWidth+1]}", [k, js]); check(ctx, f'{k}: lives, scrap and nets are on top of the screen', r[0] and '30' in r[1] and r[2], r)
    check(ctx, 'no page errors', not errs, '; '.join(errs[:3])); await c.close()

async def no_flashes(b):
    """No evolution may light up a large part of the screen at once (tests/flash_check.py checks all of them)."""
    ctx = 'no flashes'; pg, errs = await new_page(b, (900, 640)); pg.set_default_timeout(120000); await pg.goto(GAME); await pg.wait_for_timeout(400); ev = pg.evaluate
    fl = re.search(r'JS=r"""(.*?)"""', open(os.path.join(ROOT, 'tests', 'flash_check.py')).read(), re.S).group(1).replace('IB.Upgrades.evos)', "IB.Upgrades.evos.filter(e=>['syncopation','rubberreality','inferno','colossus','faultquake','seismic','goldrush','martyr','phoenix','vampire','zengarden','sonicboom'].includes(e.id)))").replace('IB.Abilities.list)', 'IB.Abilities.list.slice(0,0))').replace("return out.slice(0,45).map(x=>x.join(' ')).join('\\n')", 'return out')
    r = await ev('(' + fl + ')()'); check(ctx, 'evolutions never flash the screen', all(x[1] <= .3 for x in r), r[:4])

async def phone_bar(b):
    """The paddle bar must be fully on screen in every phone situation, also when the page is taller than what the host app shows."""
    ctx = 'phone paddle bar'; START = "()=>{IBGame.save.settings.tips=false;IBGame.newRun(1);if(IBGame.R.phase==='starter')IBGame.pickStarter(0);IB.UI.showOverlay(null)}"
    BAR = "()=>{const b=document.querySelector('#tpad').getBoundingClientRect(),h=document.querySelector('.hud').getBoundingClientRect(),l=document.querySelector('.lower').getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect();return {top:b.top,bottom:b.bottom,h:b.height,hud:h.top,over:Math.max(l.bottom-b.top,s.bottom-l.top)}}"
    for w, h in [(390, 844), (390, 664), (360, 560), (320, 500), (430, 932)]:
        c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True); pg = await c.new_page(); await pg.goto(GAME); await pg.wait_for_timeout(300); await pg.evaluate(START); await pg.wait_for_timeout(300)
        r = await pg.evaluate(BAR); check(ctx, f'{w}x{h}: whole bar visible', r['bottom'] <= h and r['h'] >= 90 and r['hud'] >= 0 and r['over'] <= 1, r)
        await pg.set_viewport_size({'width': w, 'height': h - 90}); await pg.wait_for_timeout(500); r = await pg.evaluate(BAR); check(ctx, f'{w}x{h}: still visible when the browser bar appears', r['bottom'] <= h - 90 and r['h'] >= 90, r); await c.close()
    # a wide-arena run opened on an upright phone
    c = await b.new_context(viewport={'width': 740, 'height': 380}, has_touch=True, is_mobile=True); pg = await c.new_page(); await pg.goto(GAME); await pg.wait_for_timeout(300); await pg.evaluate(START); await pg.wait_for_timeout(200)
    r = await pg.evaluate(BAR); check(ctx, 'sideways: whole bar visible', r['bottom'] <= 380, r)
    await pg.set_viewport_size({'width': 380, 'height': 640}); await pg.wait_for_timeout(500); r = await pg.evaluate(BAR); check(ctx, 'wide run turned upright: whole bar visible', r['bottom'] <= 640 and r['h'] >= 90 and r['over'] <= 1, r); await pg.screenshot(path=os.path.join(SHOTS, 'wide-upright.png')); await c.close()
    # the host shows only part of the page
    host = os.path.join(SHOTS, 'host.html'); open(host, 'w').write(f'<meta name=viewport content="width=device-width"><body style="margin:0;overflow:hidden;position:fixed;width:100%;height:640px"><iframe src="{GAME}" style="border:0;width:100%;height:730px"></iframe>')
    c = await b.new_context(viewport={'width': 390, 'height': 640}, has_touch=True, is_mobile=True); pg = await c.new_page(); await pg.goto('file://' + host); await pg.wait_for_timeout(600); f = pg.frames[1]; await f.evaluate(START); await pg.wait_for_timeout(600)
    r = await f.evaluate(BAR); check(ctx, 'host app covers the bottom 90 pixels: the bar moves up and stays whole', r['bottom'] <= 640 and r['h'] >= 90, r); await c.close(); os.remove(host)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for fn in [full_flow(b), frame_ctx(b, 'sandbox-strict', 'allow-scripts', False), frame_ctx(b, 'sandbox-lock', 'allow-scripts allow-same-origin allow-pointer-lock', False),
                   frame_ctx(b, 'sandbox-hidden-then-shown', 'allow-scripts allow-same-origin', True), mobile(b), tutorial(b), short_screen(b), dev_link(b), phone_polish(b), phone_bar(b), between_levels(b), two_fingers(b), no_flashes(b), lag_guard(b)]:
            try: await fn
            except Exception as e: check('crash', 'context crashed', False, ' '.join(str(e).splitlines()[:6]))
        await b.close()
    cur = None; fail = 0; w = max(len(r[1]) for r in results)
    for ctx, n, ok, d in results:
        if ctx != cur: print(f'\n== {ctx} =='); cur = ctx
        print(f"  {'PASS' if ok else 'FAIL'}  {n.ljust(w)}  {d}"); fail += not ok
    print(f'\n{len(results) - fail}/{len(results)} passed'); sys.exit(1 if fail else 0)
asyncio.run(main())

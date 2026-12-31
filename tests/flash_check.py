# Finds effects that flash: measures sudden brightness changes over the arena for every evolution (and active)
import asyncio,sys,os
from playwright.async_api import async_playwright
JS=r"""async()=>{ const S=IB.Sim, C=IB.CFG, out=[]; IBGame.save.settings.tips=false; const cv=document.getElementById('cv'), sm=document.createElement('canvas'); sm.width=48; sm.height=30; const g=sm.getContext('2d',{willReadFrequently:true});
 const lum=()=>{g.drawImage(cv,0,0,48,30); const d=g.getImageData(0,0,48,30).data, a=new Float32Array(1440); for(let i=0;i<1440;i++) a[i]=.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2]; return a;};
 const H=[]; IBGame.mode='menu'; const run=(name,setup)=>{ const save=IB.Save.fresh(); save.ranks.imp_dmg=4; const R=S.newRun(save,{seed:7}); R.phase='level'; setup(R); S.startLevel(R,20,'battle'); for(const b of R.bricks){b.hp*=60;b.maxHp*=60;} R.god=true; S.launch(R); const inp={ability:[false,false,false]}; let prev=null, worst=0; const hist=[];
  for(let i=0;i<120*14;i++){ const b=R.balls.filter(b=>b.vy>0).sort((a,b)=>b.y-a.y)[0]; inp.mouseX=b?b.x+Math.sin(i/90)*46:C.W/2; if(R.state==='serve')inp.launch=true; if(i===700){R.time.t=220} if(i===1300){R.lives=2;S.loseLife(R);} if(R.abilities[0]&&i%240===0){R.energy=100;R.abilities[0].cd=0;inp.ability[0]=true} S.step(R,C.step,inp); if(i%6===0){ IB.Render.draw(R,1,.05); const l=lum(); hist.push(l); const p=hist[hist.length-3]; if(p&&hist.length>4){ let n=0; for(let k=0;k<1440;k++) if(Math.abs(l[k]-p[k])>26) n++; worst=Math.max(worst,n/1440);} if(hist.length>6)hist.shift(); } }
  out.push([name,+worst.toFixed(2)]); };
 run('none',R=>{});
 for(const e of IB.Upgrades.evos) run(e.id,R=>{for(const k of e.needs)S.addUpgrade(R,k,3,true);R.evo[e.id]=true;S.rebuildHooks(R)});
 for(const a of IB.Abilities.list) run('A:'+a.id,R=>{R.M.abilities=[a.id];R.abilities=[IB.Abilities.make(R,a.id)]});
 out.sort((a,b)=>b[1]-a[1]); return out.slice(0,45).map(x=>x.join(' ')).join('\n'); }"""
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':900,'height':640}); pg.set_default_timeout(500000); await pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'dist', 'index.html'))); await pg.wait_for_timeout(400); print(await pg.evaluate(JS))
if __name__ == '__main__': asyncio.run(m())

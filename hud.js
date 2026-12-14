import * as T from 'three';
import {altar,throne,gate,relicIcons,relicNames,itemNames,relicRegions} from './layout.js';
import {dist,nearby,HOLD,alive} from './rules.js';
export const $=id=>document.getElementById(id);
export function makeHUD(){const h=$('hud'),sets=relicNames.map((n,i)=>{const m=document.createElement('div');m.className='socket';m.title=n;m.innerHTML=`<i>${relicIcons[i]}</i><span>${['STAR','BELL','CROWN'][i]}</span>`;$('sockets').append(m);return m});const marks={};for(const [key,label] of Object.entries({r0:'STAR',r1:'BELL',r2:'CROWN',rg0:relicRegions[0].label,rg1:relicRegions[1].label,rg2:relicRegions[2].label,altar:'ALTAR',gate:'CASTLE GATE',pass:'CASTLE PASS',throne:'THRONE',kr:'KRAMPUS'})){const m=document.createElement('div');m.className='marker';m.innerHTML=`${label}<span></span>`;h.insertBefore(m,$('touch'));marks[key]=m}
 const rivalMarks=[];const textCache=new WeakMap(),attrCache=new WeakMap(),styleCache=new WeakMap();
 const text=(el,val)=>{if(textCache.get(el)!==val){textCache.set(el,val);el.textContent=val;}};
 const setAttr=(el,k,val)=>{let c=attrCache.get(el);if(!c)attrCache.set(el,c={});if(c[k]!==val){c[k]=val;el[k]=val;}};
 const setStyle=(el,k,val)=>{let c=styleCache.get(el);if(!c)styleCache.set(el,c={});if(c[k]!==val){c[k]=val;el.style[k]=val;}};
 function getRivalMarker(index,label,ally){
  while(rivalMarks.length<=index){const m=document.createElement('div');m.className='marker ai';m.hidden=true;m.append(document.createTextNode(''),document.createElement('span'));h.insertBefore(m,$('touch'));rivalMarks.push(m);}
  const m=rivalMarks[index];text(m.firstChild,label);setStyle(m,'color',ally?'#a7f5cb':'');return m;
 }
 let toastUntil=0; const projected=new T.Vector3();
 function marker(key,on,loc,height,p,camera){const m=marks[key];if(!on){setAttr(m,'hidden',true);return}projected.set(loc.x,height,loc.z).project(camera);const d=dist(loc,p);if(projected.z>1||projected.z<-1||Math.abs(projected.x)>1||Math.abs(projected.y)>.85){setAttr(m,'hidden',true);return}setAttr(m,'hidden',false);setStyle(m,'left',(50+Math.round(projected.x*500)/10)+'%');setStyle(m,'top',(50-Math.round(projected.y*500)/10)+'%');text(m.lastChild,d>3?Math.round(d)+' m':'');}
 function toast(msg,seconds=2.9){text($('toast'),msg);toastUntil=performance.now()+seconds*1000;}
 function objective(s,p){
  const socketed=s.relics.filter(x=>x.state==='socketed').length;
  if(p.dead>0)return ['RETURNING TO THE TRAIL',`Respawning in ${Math.ceil(p.dead)}…`,p.carry>=0||p.hasCastlePass?'Your carried relic or Castle Pass has dropped nearby.':'Return to the relic hunt.'];
  if(!s.unlocked){
  if(p.carry>=0)return ['01 / THE RELIC HUNT','Reach the Castle Altar','Socket your relic to awaken the keep.'];
  const target=s.relics.find(relic=>relic.state==='world');
  const hint=target?`${relicNames[target.i]} is in ${relicRegions[target.i].name}.`:'All free relics are being carried; watch for drops.';
  return ['01 / THE RELIC HUNT','Find a Christmas Relic',`${socketed}/3 socketed · ${hint}`];
  }
  if(!p.inside){
  if(p.castleAccessEligible)return ['02 / RELIC CONTRIBUTOR','Enter Yulekeep','Your permanent pass works now · the Gate Warden spawns outside on first entry.'];
  if(p.hasCastlePass)return ['02 / THE CASTLE PASS','Enter Yulekeep','You carry the Castle Pass · rivals can steal it.'];
  if(s.pass.state==='world')return ['02 / THE CASTLE PASS','Recover the Castle Pass','The Gate Warden is defeated · reach the dropped pass first.'];
  if(s.pass.state==='carried'){const owner=s.players.find(a=>a.id===s.pass.owner);return ['02 / THE CASTLE PASS','Steal the Castle Pass',`${owner?.name||'A rival'} carries it · land a hit to steal it.`];}
  if(!s.gateWarden.spawned)return ['02 / THE OPEN GATE','Wait for the first entrant','A relic contributor must enter before the Gate Warden appears.'];
  return ['02 / THE GATE WARDEN','Team up against the Warden','Defeat it, then fight for the last Castle Pass.'];
  }
  if(s.guardian.hp>0)return ['03 / THE FROST GUARDIAN','Defeat the Guardian','Leave marked attacks, then strike or fire a bolt.'];
  if(s.contested)return ['04 / THE THRONE','Throne contested','Clear the circle. The hold timer has reset.'];
  if(s.holder){const a=s.players.find(x=>x.id===s.holder),local=a.id===(s.localPlayerId||'you');return ['04 / THE THRONE',`${Math.ceil(HOLD-s.hold)}s · ${local?'Your hold':a.name+' holds'}`,s.mode==='team'?'Stay inside; opposing players must stay out.':'Stay in the circle; rivals do not interrupt solo captures.'];}
  return ['04 / THE THRONE','Hold the Throne',s.mode==='team'?'Your team must control the circle without an opposing player for 60 seconds.':'Stay in the circle for 60 seconds; rivals will not interrupt your solo capture.'];
 }
 function update(s,p,camera){
  const [phase,goal,detail]=objective(s,p);
  text($('phase'),phase);text($('goal'),goal);text($('detail'),detail);
  sets.forEach((e,i)=>setAttr(e,'className','socket'+(s.relics[i].state==='socketed'?' done':p.carry===i?' carry':'')));
  text($('hero'),p.name);text($('hp'),`${Math.ceil(p.hp)} / ${p.maxHp} HP`);setStyle($('hpFill'),'width',(Math.round(1000*p.hp/p.maxHp)/10)+'%');
  text($('seal'),p.castleAccessEligible?'◆ PERMANENT PASS':p.hasCastlePass?'◆ CASTLE PASS':'◇ NO PASS');setAttr($('seal'),'className',p.castleAccessEligible||p.hasCastlePass?'on':'');
  text($('buff'),[p.castleAccessEligible?'◆ Permanent Castle Access':'',p.hasCastlePass?'◆ Stealable Castle Pass':'',p.shield?'◆ Mistletoe shield':'',p.ward>0?`◈ Ward ${Math.ceil(p.ward)}s`:'',p.immune>0?'✦ Spawn protection':''].filter(Boolean).join(' · '));
  const n=nearby(s,p);setAttr($('prompt'),'hidden',!n);if(n)text($('promptText'),n.name);setStyle($('use'),'borderColor',n?'#ffe3a1':'');const toastOn=toastUntil>performance.now();let tc=attrCache.get($('toast'));if(!tc)attrCache.set($('toast'),tc={});if(tc.show!==toastOn){tc.show=toastOn;$('toast').classList.toggle('show',toastOn);}
  const k=s.mobs[0],kr=!p.inside&&dist(k,p)<8&&k.wind>0;
  const enemy=s.mobs.filter(a=>alive(a)&&a.inside===p.inside&&(a.kind!=='gateWarden'||a.spawned)&&dist(a,p)<15).sort((a,b)=>dist(a,p)-dist(b,p))[0]||null;
  setAttr($('encounter'),'hidden',!enemy);
  if(enemy){
   text($('enemyTitle'),`${String(enemy.name||enemy.kind||'Monster').toUpperCase()}${enemy.wind>0?' · ATTACK':''}`);
   setStyle($('enemyFill'),'width',`${Math.max(0,Math.round(1000*enemy.hp/enemy.maxHp)/10)}%`);
   text($('enemyHealth'),`${Math.ceil(enemy.hp)} / ${enemy.maxHp} HP`);
   setStyle($('enemyFill'),'background',enemy.kind==='guardian'||enemy.kind==='gateWarden'||enemy.kind==='relicBoss'?'linear-gradient(90deg,#5a72c7,#a2e6fa)':'linear-gradient(90deg,#9f2e50,#ed7267)');
  }
  s.relics.forEach((r,i)=>marker('r'+i,!p.inside&&r.state==='world'&&p.carry<0,r,2,p,camera));relicRegions.forEach((region,i)=>marker('rg'+i,!p.inside&&dist(p,region)<45,region,3.8,p,camera));marker('altar',!p.inside&&!s.unlocked,altar,2.65,p,camera);marker('gate',!p.inside&&s.unlocked,{x:0,z:gate},3.92,p,camera);marker('pass',!p.inside&&!p.castleAccessEligible&&s.pass.state==='world',s.pass,1.5,p,camera);marker('throne',p.inside&&s.guardian.hp<=0,throne,1.34,p,camera);
  const visibleRivals=s.players.filter(a=>a!==p&&a.hp>0&&a.inside===p.inside&&dist(p,a)<14);
  visibleRivals.forEach((a,i)=>{const ally=s.mode==='team'&&a.team&&a.team===p.team;const m=getRivalMarker(i,`${(a.name||'RIVAL').toUpperCase()}${a.ai?' · BOT':''}`,ally);projected.set(a.x,2.56,a.z).project(camera);const d=dist(a,p);if(projected.z>1||projected.z<-1||Math.abs(projected.x)>1||Math.abs(projected.y)>.85){setAttr(m,'hidden',true);return}setAttr(m,'hidden',false);setStyle(m,'left',(50+Math.round(projected.x*500)/10)+'%');setStyle(m,'top',(50-Math.round(projected.y*500)/10)+'%');text(m.lastChild,d>3?Math.round(d)+' m':'');});
  for(let i=visibleRivals.length;i<rivalMarks.length;i++)setAttr(rivalMarks[i],'hidden',true);
  marker('kr',kr,k,4.05,p,camera);
 }
 function result(s){h.hidden=true;$('end').hidden=false;const winner=s.players.find(x=>x.id===s.winner),local=s.players.find(x=>x.id===(s.localPlayerId||'you')),won=s.mode==='team'?winner?.team===local?.team:s.winner===(s.localPlayerId||'you');$('result').textContent=s.mode==='team'?(won?'Team victory':'Team defeat'):(won?'Throne claimed':'The Throne is lost');$('resultText').textContent=s.mode==='team'?`${winner?.team==='north'?'North':'South'} team held the Throne for 60 seconds.`:`${winner?.name||'A rival'} held the Throne for 60 seconds.`;}
 return {update,result,toast,reset(){toastUntil=0;$('toast').classList.remove('show')}};
}
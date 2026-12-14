import {altar,gate,throne,relicSites,relicGuardSites,gateWardenSpawn,relicNames,itemSites,itemNames,heroNames} from './layout.js';
export const HOLD=60;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const pt=(x,z)=>({x,z});
const unit=(x,z)=>{const m=Math.hypot(x,z)||1;return [x/m,z/m]};
const actor=(id,kind,x,z,hp,extras={})=>({id,kind,x,z,hp,maxHp:hp,spawn:pt(x,z),angle:0,y:0,vy:0,speed:0,carry:-1,castleAccessEligible:false,hasCastlePass:false,dead:0,deadAge:0,mode:'melee',attack:0,cd:0,flinch:0,wind:0,strike:0,stun:0,shield:false,ward:0,warm:0,immune:0,reject:0,inside:false,...extras});
export function createMatch(hero=0,config={}){
 const mode=config.mode==='team'?'team':'solo';
 let roster=config.players;
 if(!roster)roster=[{id:'you',name:heroNames[hero],heroIndex:hero},{id:'r1',name:heroNames[(hero+1)%3],heroIndex:(hero+1)%3,ai:true,delay:2.8,route:1},{id:'r2',name:heroNames[(hero+2)%3],heroIndex:(hero+2)%3,ai:true,delay:5.2,route:2}];
 const players=roster.map((entry,i)=>actor(entry.id||`player-${i+1}`,'hero',i===0?0:Math.sin(i*2.4)*20,i===0?13.8:18+Math.cos(i*2.4)*7,100,{name:entry.name||`Player ${i+1}`,style:entry.heroIndex??entry.style??i%3,ai:Boolean(entry.ai),delay:entry.delay??0,route:entry.route??i%3,team:entry.team||null,isHost:Boolean(entry.isHost)}));
 let botTeamCounts={north:players.filter(p=>p.team==='north').length,south:players.filter(p=>p.team==='south').length};
 for(let i=0;i<Math.max(0,Number(config.bots)||0);i++){
  const team=mode==='team'?(botTeamCounts.north<=botTeamCounts.south?'north':'south'):null;
  if(team)botTeamCounts[team]++;
  const index=players.length;
  players.push(actor(`bot-${i+1}`,'hero',Math.sin(index*2.4)*20,18+Math.cos(index*2.4)*7,100,{name:`Winter Bot ${i+1}`,style:(hero+index)%3,ai:true,delay:2.8+i*.35,route:i%3,team}));
 }
 const relicGuards=relicGuardSites.flatMap(({relicIndex,boss,minion})=>[
  actor(`relic-${relicIndex}-warden`,'relicBoss',boss.x,boss.z,180,{name:boss.name,relicIndex,cd:.45}),
  actor(`relic-${relicIndex}-minion`,'relicMinion',minion.x,minion.z,58,{name:minion.name,relicIndex,cd:.3})
 ]);
 const gateWarden=actor('gate-warden','gateWarden',gateWardenSpawn.x,gateWardenSpawn.z,420,{name:'Castle Gate Warden',cd:.55,spawned:false});
 const guardian=actor('guardian','guardian',0,-42,265,{name:'Castle Guardian',cd:.75});
 return {time:0,status:'playing',mode,players,
  mobs:[actor('krampus','krampus',-8,-3,999,{name:'Krampus',cd:1.15}),actor('g1','goblin',-13,4,45,{name:'Frostbite Goblin',cd:.35}),actor('g2','goblin',12,7,45,{name:'Frostbite Goblin',cd:.5}),guardian,...relicGuards,gateWarden],
  relicGuards,gateWarden,guardian,pass:{state:'locked',owner:null,x:gateWarden.x,z:gateWarden.z},relics:relicSites.map(([x,z],i)=>({x,z,i,state:'world',owner:null,drop:false})),items:itemSites.map(([x,z,type])=>({x,z,type,cd:0})),bolts:[],events:[],unlocked:false,hold:0,holder:null,contested:false,winner:null};
}
const event=(s,type,d={})=>s.events.push({type,...d});
export const alive=a=>a.hp>0&&!a.dead;
export const canEnter=(s,a)=>s.unlocked&&(a.castleAccessEligible||a.hasCastlePass);
const sameZone=(a,b)=>a.inside===b.inside;
export function move(s,a,dx,dz){
 let x=clamp(a.x+dx,a.inside?-11.65:-70,a.inside?11.65:70),z=clamp(a.z+dz,-56.6,a.inside?28:96);
 if(!a.inside&&z<-23.28){
  if(Math.abs(x)>2.42||!canEnter(s,a)){z=-23.28;if(!a.ai&&Math.abs(x)<4&&a.reject<=0){a.reject=2.25;event(s,'reject',{a,text:s.unlocked?'Gate rejects you · a relic pass or the Gate Warden pass is required':'The keep sleeps · all three relics are required'});}}
  else if(z<gate){a.inside=true;if(a.castleAccessEligible&&!s.gateWarden.spawned){s.gateWarden.spawned=true;event(s,'gateWardenSpawn',{a,warden:s.gateWarden});}}
 }else if(a.inside&&z>gate){if(Math.abs(x)>2.42)z=gate-.01;else a.inside=false}
 // Central altar and the throne's dais are physical obstacles. Socket from anywhere around the altar rim.
 if(!a.inside&&dist({x,z},altar)<1.32){const [ux,uz]=unit(x-altar.x||.001,z-altar.z);x=altar.x+ux*1.32;z=altar.z+uz*1.32}
 if(a.inside&&z<-52.3&&Math.abs(x)<2.05)z=-52.3;
 a.x=x;a.z=z;
}
export function nearby(s,a){if(!alive(a))return null;if(a.carry>=0&&dist(a,altar)<4.2&&!a.inside)return {type:'socket',name:'Socket '+relicNames[a.carry]};
 let best=null,d=2.18;if(a.carry<0&&!a.inside)for(const r of s.relics){let l=dist(a,r),guarded=s.relicGuards.some(g=>g.relicIndex===r.i&&alive(g));if(r.state==='world'&&!guarded&&l<d){best={type:'relic',object:r,name:'Take '+relicNames[r.i]};d=l}}
 if(!a.castleAccessEligible&&!a.hasCastlePass&&!a.inside&&s.pass.state==='world'){let l=dist(a,s.pass);if(l<d){best={type:'pass',object:s.pass,name:'Take the Castle Pass'};d=l}}
 for(const i of s.items){let l=dist(a,i);if(i.cd<=0&&l<d){best={type:'item',object:i,name:'Take '+itemNames[i.type]};d=l}}return best;}
export function interact(s,a,action=nearby(s,a)){
 if(!action||!alive(a)||s.status!=='playing')return false;
 if(action.type==='relic'){const r=action.object;if(a.carry>=0||r.state!=='world'||dist(a,r)>=2.18||a.inside||s.relicGuards.some(g=>g.relicIndex===r.i&&alive(g)))return false;r.state='carried';r.owner=a.id;a.carry=r.i;event(s,'pickup',{a,r});return true;}
 if(action.type==='pass'){const pass=action.object;if(a.castleAccessEligible||a.hasCastlePass||pass!==s.pass||pass.state!=='world'||dist(a,pass)>=2.18||a.inside)return false;pass.state='carried';pass.owner=a.id;a.hasCastlePass=true;event(s,'passPickup',{a,pass});return true;}
 if(action.type==='socket'){const r=s.relics[a.carry];if(!r||r.owner!==a.id||r.state!=='carried'||dist(a,altar)>=4.2||a.inside)return false;r.state='socketed';a.carry=-1;a.castleAccessEligible=true;event(s,'socket',{a,r});if(s.relics.every(o=>o.state==='socketed')){s.unlocked=true;event(s,'awaken');}return true;}
 const o=action.object;if(!o||o.cd>0||dist(a,o)>=2.18)return false;o.cd=29;
 if(o.type==='cocoa'){a.hp=Math.min(a.maxHp,a.hp+a.maxHp*.5);a.warm=1.55;}else if(o.type==='shield')a.shield=true;else a.ward=10;
 event(s,'item',{a,item:o.type});return true;
}
function end(s,status,winner=null){s.status=status;s.winner=winner;event(s,'end',{status,winner});}
function drop(s,a){if(a.carry<0)return;const r=s.relics[a.carry];Object.assign(r,{state:'world',owner:null,x:a.x,z:a.z,drop:true});a.carry=-1;event(s,'drop',{a,r});}
function dropPass(s,a){if(!a.hasCastlePass)return;Object.assign(s.pass,{state:'world',owner:null,x:a.inside?gateWardenSpawn.x:a.x,z:a.inside?gateWardenSpawn.z:a.z});a.hasCastlePass=false;event(s,'passDrop',{a,pass:s.pass});}
export function defeat(s,a,cause){if(a.kind==='hero'){drop(s,a);dropPass(s,a);a.dead=3.2;a.deadAge=0;a.hp=0;a.speed=0;a.y=0;a.vy=0;a.ward=0;a.shield=false;a.attack=0;event(s,cause==='grab'?'capture':'fallen',{a});}else{a.hp=0;a.speed=0;a.wind=0;a.deadAge=.001;if(a.kind==='gateWarden'&&a.spawned&&s.pass.state==='locked'){Object.assign(s.pass,{state:'world',owner:null,x:a.x,z:a.z});event(s,'passDrop',{a,pass:s.pass,fromGateWarden:true});}event(s,'mobDown',{a});}}
export function harm(s,a,n,from){if(!alive(a)||a.immune>0)return false;if(a.shield){a.shield=false;event(s,'shield',{a});return false;}if(a.kind==='krampus'){if(a.stun<=0){a.stun=1.14;a.flinch=.41;a.wind=0;a.cd=1.5;event(s,'hit',{a,from});}return true;}a.hp=Math.max(0,a.hp-n);a.flinch=.25;event(s,'hit',{a,from});if(a.kind==='hero'&&!a.castleAccessEligible&&a.hasCastlePass&&from?.kind==='hero'&&from.id!==a.id&&!from.castleAccessEligible&&(s.mode!=='team'||from.team!==a.team)){a.hasCastlePass=false;from.hasCastlePass=true;Object.assign(s.pass,{state:'carried',owner:from.id,x:from.x,z:from.z});event(s,'passStolen',{a:from,victim:a,pass:s.pass});}if(a.hp<=0)defeat(s,a,'damage');return true;}
function capture(s,k,a){if(!alive(a)||a.immune>0||a.y>1.1)return;if(a.shield){a.shield=false;event(s,'shield',{a});k.stun=1.55;k.flinch=.49;return;}defeat(s,a,'grab');}
function targets(s,a){return [...s.players,...s.mobs].filter(b=>a!==b&&alive(b)&&sameZone(a,b)&&!(s.mode==='team'&&a.kind==='hero'&&b.kind==='hero'&&a.team&&a.team===b.team)&&(b.kind!=='guardian'||s.unlocked)&&(b.kind!=='gateWarden'||s.unlocked&&b.spawned));}
function dot(a,b){const d=dist(a,b)||1;return ((a.x-b.x)*Math.sin(a.angle)+(a.z-b.z)*Math.cos(a.angle))/d;}
export function attack(s,a,mode){if(a.cd>0||!alive(a)||s.status!=='playing')return false;a.mode=mode;a.attack=mode==='shoot'?.37:.43;a.cd=mode==='shoot'?.64:.49;
 const options=targets(s,a);if(mode==='melee'){for(const b of options){const d=dist(a,b);if(d<(['guardian','relicBoss','gateWarden'].includes(b.kind)?4.05:3.05)&&(d<1.05||dot(a,b)>.13))harm(s,b,a.ai?19:34,a);}}
 else{const auto=options.filter(b=>dist(a,b)<24&&dot(a,b)>.86).sort((b,c)=>(1-dot(a,b))*11+dist(a,b)*.03-((1-dot(a,c))*11+dist(a,c)*.03))[0];const [dx,dz]=auto?unit(auto.x-a.x,auto.z-a.z):[-Math.sin(a.angle),-Math.cos(a.angle)];s.bolts.push({x:a.x+dx*.65,z:a.z+dz*.65,y:1.26+(a.y||0),dx,dz,life:.78,owner:a});}
 event(s,mode,{a});return true;
}
function bolts(s,dt){for(const b of s.bolts){b.life-=dt;if(b.life<=0)continue;const x=b.x+b.dx*38*dt,z=b.z+b.dz*38*dt;if((z<gate)!==(b.z<gate)||Math.abs(x)>(z<gate?12:31)){b.life=0;continue}const list=targets(s,b.owner).filter(t=>dist(t,b)<4);let steps=Math.max(1,Math.ceil(dt*65));for(let j=1;j<=steps&&b.life>0;j++){let probe=pt(b.x+(x-b.x)*j/steps,b.z+(z-b.z)*j/steps);const hit=list.find(t=>dist(probe,t)<(['guardian','gateWarden','relicBoss'].includes(t.kind)?1.43:t.kind==='krampus'?1.0:.67)&&Math.abs((t.y||0)+1.05-b.y)<1.6);if(hit){harm(s,hit,b.owner.ai?12:22,b.owner);b.life=0}}b.x=x;b.z=z;}s.bolts=s.bolts.filter(b=>b.life>0);}
const approach=(s,a,g,speed,dt)=>{const d=dist(a,g);if(d<.12)return;a.angle=angle(a,g);const [x,z]=unit(g.x-a.x,g.z-a.z);a.speed=speed;move(s,a,x*Math.min(d,speed*dt),z*Math.min(d,speed*dt));};
function fight(s,a,target,dt,range=3.5){const d=dist(a,target);a.angle=angle(a,target);if(d>range)approach(s,a,target,4.7,dt);else attack(s,a,d<3.6?'melee':'shoot');}
function ai(s,a,p,dt){if(s.time<a.delay)return;
 if(s.unlocked&&!a.inside&&!a.castleAccessEligible&&!a.hasCastlePass){
  if(s.pass.state==='world'){if(dist(a,s.pass)<1.48)interact(s,a,{type:'pass',object:s.pass});else approach(s,a,s.pass,4.8,dt);return;}
  if(s.pass.state==='carried'){const owner=s.players.find(b=>b.id===s.pass.owner&&alive(b));if(owner&&owner!==a&&sameZone(owner,a)&&(s.mode!=='team'||owner.team!==a.team)){const d=dist(a,owner);if(d>2.65)approach(s,a,owner,5.05,dt);a.angle=angle(a,owner);if(d<4.8)attack(s,a,'melee');}return;}
  if(s.gateWarden.spawned&&alive(s.gateWarden)){fight(s,a,s.gateWarden,dt,4.1);return;}
  approach(s,a,gateWardenSpawn,3.75,dt);return;
 }
 if(s.unlocked&&(a.inside||a.castleAccessEligible||a.hasCastlePass)){if(!a.inside){approach(s,a,Math.abs(a.x)>1.7&&a.z>-24.03?pt(0,-21):pt(0,-27),4.8,dt);return;}
  const boss=s.guardian;if(alive(boss)){fight(s,a,boss,dt,4.05);return;}
  const enemy=s.players.find(b=>b!==a&&alive(b)&&b.inside&&(s.mode!=='team'||b.team!==a.team)&&dist(b,throne)<5.9);
  if(enemy&&dist(a,enemy)<4.2){a.angle=angle(a,enemy);attack(s,a,dist(a,enemy)<3?'melee':'shoot');}
  if(dist(a,throne)>1.2)approach(s,a,throne,4.5,dt);return;
 }
 if(a.carry>=0){if(dist(a,altar)<4.14)interact(s,a,{type:'socket'});else approach(s,a,altar,4.45,dt);return;}
 if(!s.unlocked){const relic=s.relics[a.route];let free=relic.state==='world'?relic:s.relics.filter(o=>o.state==='world'&&(o.i===0?s.time>28:true)).sort((b,c)=>dist(a,b)-dist(a,c))[0];
  if(relic.state==='carried'&&relic.owner!==a.id){const c=s.players.find(b=>b.id===relic.owner);if(c&&alive(c)&&(s.mode!=='team'||c.team!==a.team)&&dist(a,c)<13){const d=dist(a,c);if(d>2.55)approach(s,a,c,5.05,dt);a.angle=angle(a,c);if(d<4.8)attack(s,a,d<3?'melee':'shoot');return;}}
  if(free){const guard=s.relicGuards.filter(g=>g.relicIndex===free.i&&alive(g)).sort((b,c)=>dist(a,b)-dist(a,c))[0];if(guard){fight(s,a,guard,dt,3.5);return;}if(dist(a,free)<1.48&&(free.i===a.route||s.time>18))interact(s,a,{type:'relic',object:free});else approach(s,a,free,3.65,dt);return;}
  if(alive(p)&&!p.inside&&p.carry>=0&&p.id!==a.id&&dist(a,p)<6.3){if(dist(a,p)>2.6)approach(s,a,p,4.8,dt);a.angle=angle(a,p);attack(s,a,'melee');return;}
 }
}
function begin(a,type,seconds,victim){a.cast=type;a.wind=seconds;a.victim=victim?.id;a.markAngle=a.angle;}
function monsters(s,dt){const alivePlayers=s.players.filter(alive);for(const a of s.mobs){if(!alive(a)||a.stun>0)continue;const k=a.kind==='krampus',b=a.kind==='guardian',warden=a.kind==='gateWarden',relicBoss=a.kind==='relicBoss',relicMinion=a.kind==='relicMinion';if(b){a.inside=true;if(!s.unlocked)continue;}if(warden&&(!s.unlocked||!a.spawned))continue;
 const aggro=k?13:b?Infinity:warden?18:relicBoss?13:relicMinion?10:7;
 const pool=alivePlayers.filter(p=>sameZone(p,a));const closest=pool.filter(p=>dist(a,p)<aggro).slice().sort((x,y)=>dist(a,x)-(x.carry>=0&&k?3:0)-dist(a,y)+(y.carry>=0&&k?3:0))[0];
 if(k){const ward=pool.filter(p=>p.ward>0&&dist(a,p)<10).sort((x,y)=>dist(a,x)-dist(a,y))[0];if(ward){a.wind=0;a.cd=1.6;const [x,z]=unit(a.x-ward.x||.01,a.z-ward.z);approach(s,a,pt(a.x+x*3,a.z+z*3),5.6,dt);continue;}}
 if(a.wind>0){a.wind=Math.max(0,a.wind-dt);if(a.wind===0){a.strike=.31;a.cd=k?1.65:b?1.55:warden?1.7:relicBoss?1.45:1.0;if(a.cast==='grab'){const p=pool.find(x=>x.id===a.victim);if(p&&dist(p,a)<3.32)capture(s,a,p);}else for(const p of pool){let d=dist(a,p);if(a.cast==='nova'?d<6.15:a.cast==='cleave'?d<4.45&&dot(a,p)>-.05:a.cast==='smash'?d<(warden?4.2:3.6)&&dot(a,p)>-.2:d<2.35&&dot(a,p)>.05)harm(s,p,b?(a.cast==='nova'?28:23):warden?32:relicBoss?24:13,a);}event(s,'strike',{a});}continue;}
 if(closest){const d=dist(a,closest),range=k?2.9:b?4.2:warden?3.75:relicBoss?2.7:relicMinion?1.8:1.95;a.angle=angle(a,closest);if(d>range)approach(s,a,closest,k?4.85:b?3.3:warden?4.25:relicBoss?3.65:3.7,dt);if(a.cd<=0&&d<(b?6.0:warden?5.4:relicBoss?3.9:range+.15)){if(b){a.nextNova=!a.nextNova;begin(a,a.nextNova?'nova':'cleave',a.nextNova?.84:.62,closest);}else begin(a,k?'grab':relicMinion?'slash':'smash',k?.62:relicMinion?.34:warden?.76:.58,closest);}}
 else if(k){const t=s.time*.19;approach(s,a,pt(-7+Math.sin(t)*7,-4+Math.cos(t)*8),2.45,dt);}else if(!b&&dist(a,a.spawn)>.7)approach(s,a,a.spawn,2.6,dt);
 }}
export function throneStep(s,dt){const boss=s.guardian;if(boss.hp>0||!s.unlocked||s.status!=='playing')return;const people=s.players.filter(p=>alive(p)&&p.inside&&dist(p,throne)<throne.r);let a=s.players.find(p=>p.id===s.holder);
 if(a&&!people.includes(a)){a=null;s.holder=null;s.hold=0;}
 if(s.mode==='team'){
  const holder=a||people[0];
  const opposed=holder&&people.some(p=>p.team!==holder.team);
  s.contested=Boolean(opposed);
  if(opposed){s.holder=null;s.hold=0;return;}
  if(!holder){s.holder=null;s.hold=0;return;}
  a=holder;
 }else{
  s.contested=false;
  if(!a)a=people[0];
  if(!a){s.holder=null;s.hold=0;return;}
 }
 if(s.holder!==a.id){s.holder=a.id;s.hold=0;}s.hold=Math.min(HOLD,s.hold+dt);if(s.hold>=HOLD)end(s,a.id==='you'?'won':'lost',a.id);}
export function step(s,input,dt,playerInputs={}){if(s.status!=='playing')return;dt=clamp(dt,0,.05);s.time+=dt;
 for(const a of [...s.players,...s.mobs]){for(const name of ['cd','attack','flinch','stun','strike','ward','warm','immune','reject'])a[name]=Math.max(0,a[name]-dt);a.speed=0;if(a.dead>0){a.deadAge+=dt;a.dead=Math.max(0,a.dead-dt);if(a.dead===0){Object.assign(a,{x:a.spawn.x,z:a.spawn.z,inside:false,hp:a.maxHp,immune:3,cd:.25,deadAge:0,angle:0});event(s,'respawn',{a});}}else if(a.hp<=0)a.deadAge+=dt;}
 for(const o of s.items)o.cd=Math.max(0,o.cd-dt);
 for(const p of s.players){if(p.ai)continue;const controls=playerInputs[p.id]||(p===s.players[0]?input:{});if(!alive(p))continue;
  if(controls.syncedPose){p.speed=controls.speed||0;p.angle=controls.angle??p.angle;}
  else{
   if(controls.jump&&p.y<=0){p.vy=7.5;event(s,'jump',{a:p});}p.y=Math.max(0,p.y+p.vy*dt);if(p.y>0)p.vy-=20*dt;else p.vy=0;
   if(controls.x||controls.z){p.speed=controls.run?8.1:5.05;let [x,z]=unit(controls.x,controls.z);p.angle=Math.atan2(-x,-z);move(s,p,x*p.speed*dt,z*p.speed*dt);}
  }
  if(controls.use)interact(s,p);if(controls.melee||controls.shoot){if(controls.shoot||!p.speed)p.angle=controls.angle??p.angle;attack(s,p,controls.shoot?'shoot':'melee');}}
 const p=s.players[0];for(const a of s.players){if(s.status!=='playing')return;if(a.ai&&alive(a))ai(s,a,p,dt);}
 if(s.status!=='playing')return;monsters(s,dt);bolts(s,dt);throneStep(s,dt);
}

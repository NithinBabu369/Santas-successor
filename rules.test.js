import {createMatch,interact,nearby,harm,attack,move,step,throneStep,defeat,HOLD} from './rules.js';
import {altar,gate,throne,relicNames,relicRegions} from './layout.js';

export function runRulesTests(){
 const results=[];
 const test=(name,run)=>{try{run();results.push({name,pass:true});}catch(e){results.push({name,pass:false,reason:e.message});}};
 const check=(yes,n)=>{if(!yes)throw Error(n);};
 const at=(p,x,z)=>Object.assign(p,{x,z});
 const clearGuards=(s,i,from=s.players[0])=>s.relicGuards.filter(g=>g.relicIndex===i&&g.hp>0).forEach(g=>harm(s,g,g.hp,from));
 const equip=(s,p,i)=>{clearGuards(s,i);const r=s.relics[i];at(p,r.x,r.z);check(interact(s,p,{type:'relic',object:r}),'could not pick up relic');};
 const socket=(s,p,i)=>{equip(s,p,i);at(p,altar.x,altar.z+2.7);check(interact(s,p),'could not socket relic');};
 const unlock=(s,contributor=s.players[0])=>{for(let i=0;i<3;i++)socket(s,contributor,i);};
 const spawnWarden=(s,entrant=s.players.find(p=>p.castleAccessEligible))=>{check(entrant&&entrant.castleAccessEligible,'no relic contributor can summon the Gate Warden');at(entrant,0,gate+1);move(s,entrant,0,-2);check(entrant.inside&&s.gateWarden.spawned,'first contributor could not summon the Gate Warden');};
 const time=(s,secs,input={})=>{for(let n=0;n<Math.round(secs*50);n++)step(s,input,.02);};
 const quiet=s=>{s.players.slice(1).forEach(a=>a.delay=Infinity);for(const a of s.mobs)a.stun=Infinity;};
 test('Each reachable relic has a powerful guard and minion that must be defeated',()=>{
  const s=createMatch(),p=s.players[0];check(relicRegions.length===3&&s.relicGuards.length===6,'wrong relic guard count');
  for(let i=0;i<relicRegions.length;i++){
   const region=relicRegions[i],relic=s.relics[i],guards=s.relicGuards.filter(g=>g.relicIndex===i);
   check(region.relicIndex===i&&relicNames[i]===['Star of Bethlehem','Bell of Yuletide','Evergreen Crown'][i],'region has the wrong relic');
   check(Math.hypot(region.x-relic.x,region.z-relic.z)<.01,'relic is outside its region');
   check(guards.length===2&&guards[0].kind==='relicBoss'&&guards[1].kind==='relicMinion'&&guards[0].maxHp>guards[1].maxHp,'region guard tiers are incorrect');
   at(p,0,13.8);move(s,p,region.x-p.x,region.z-p.z);
   check(Math.hypot(p.x-region.x,p.z-region.z)<.01,'region is outside the accessible world');
   check(!interact(s,p,{type:'relic',object:relic})&&!nearby(s,p),'guarded relic can be collected');
   if(i===0){guards.forEach(g=>g.cd=0);time(s,.18);check(guards.some(g=>g.wind>0),'relic guards did not engage a nearby player');}
   guards.forEach(g=>harm(s,g,g.hp,p));
   check(interact(s,p,{type:'relic',object:relic})&&p.carry===i,'relic remained unavailable after defeating its guards');
   p.carry=-1;relic.state='world';relic.owner=null;
  }
 });
 test('Relic contributors enter permanently; the Warden waits for the first entry',()=>{
  const s=createMatch(),[p,a]=s.players;socket(s,p,0);check(p.castleAccessEligible&&!s.unlocked&&!s.gateWarden.spawned,'first socket granted access too early');
  socket(s,p,1);check(!s.unlocked,'two relics awakened the keep');socket(s,p,2);
  check(s.unlocked&&p.castleAccessEligible&&!s.gateWarden.spawned&&s.pass.state==='locked','relic delivery did not grant permanent access');
  at(p,s.gateWarden.x,s.gateWarden.z+1);p.angle=Math.PI;attack(s,p,'melee');check(s.gateWarden.hp===s.gateWarden.maxHp,'dormant Warden could be attacked before first entry');
  at(p,0,gate+1);move(s,p,0,-2);check(p.inside&&s.gateWarden.spawned,'contributor had to wait for the Warden or failed to summon it');
  check(s.events.some(e=>e.type==='gateWardenSpawn'&&e.a===p),'first entry did not publish the Warden spawn');
  check(!a.castleAccessEligible,'non-contributor received permanent access');
  at(a,0,gate+1);move(s,a,0,-2);check(!a.inside&&a.z>gate,'non-contributor entered without the last-entry pass');
  quiet(s);harm(s,s.gateWarden,s.gateWarden.hp,a);check(s.pass.state==='world','Warden defeat did not drop the bonus pass');
  at(a,s.pass.x,s.pass.z);check(interact(s,a,{type:'pass',object:s.pass})&&a.hasCastlePass,'non-contributor could not claim the bonus pass');
  at(a,0,gate+1);move(s,a,0,-2);check(a.inside,'bonus pass did not grant entry');
  defeat(s,a,'damage');defeat(s,p,'damage');time(s,3.3);
  check(p.hp===100&&p.castleAccessEligible,'permanent access was lost on death');at(p,0,gate+1);move(s,p,0,-2);check(p.inside,'contributor had to regain a pass after respawn');
 });
 test('AI relic contributors enter on their permanent pass and summon the Warden',()=>{
  const s=createMatch(),a=s.players[1];quiet(s);a.delay=0;s.players[2].delay=Infinity;unlock(s,a);time(s,5);
  check(a.castleAccessEligible&&a.inside&&!a.hasCastlePass&&s.gateWarden.spawned,'AI contributor could not enter before the Warden fight');
 });
 test('Remaining players can team up for, steal, and recover the last-entry pass',()=>{
  const s=createMatch(),[p,a,b]=s.players;quiet(s);unlock(s,p);spawnWarden(s,p);const w=s.gateWarden;at(a,w.x,w.z);at(b,w.x,w.z+1);
  harm(s,w,200,a);check(w.hp===220&&s.pass.state==='locked','one teammate defeated the Warden prematurely');harm(s,w,220,b);
  check(s.pass.state==='world'&&s.events.some(e=>e.type==='passDrop'&&e.fromGateWarden),'team did not earn the last-entry pass');
  at(a,s.pass.x,s.pass.z);check(interact(s,a,{type:'pass',object:s.pass})&&a.hasCastlePass,'non-contributor could not claim the pass');
  harm(s,a,1,b);check(!a.hasCastlePass&&b.hasCastlePass&&s.pass.owner===b.id&&s.events.some(e=>e.type==='passStolen'),'bonus pass could not be stolen');
  move(s,b,0,-9);check(b.inside,'last-entry pass carrier could not enter');
  harm(s,b,100,s.mobs[1]);check(!b.hasCastlePass&&s.pass.state==='world'&&s.pass.owner===null&&s.pass.z===-17.8,'death did not drop the pass outside the keep');
  at(a,s.pass.x,s.pass.z);check(interact(s,a,{type:'pass',object:s.pass})&&a.hasCastlePass,'dropped pass could not be recovered');defeat(s,a,'damage');
  p.inside=false;at(p,s.pass.x,s.pass.z);check(!interact(s,p,{type:'pass',object:s.pass}),'permanent-pass holder took the last-entry pass');
 });
 test('Relic death drops and recovery work independently of the Castle Pass',()=>{
  const s=createMatch(),[p,a]=s.players;quiet(s);socket(s,p,0);equip(s,p,1);const deathX=p.x,deathZ=p.z;harm(s,p,100,a);
  const r=s.relics[1];check(r.state==='world'&&r.owner===null&&r.x===deathX&&r.z===deathZ&&a.carry<0,'death automatically transferred or misplaced relic');
  time(s,3.32);check(p.hp===100&&!p.inside,'respawn failed');at(p,r.x,r.z);check(interact(s,p)&&p.carry===1,'could not recover dropped relic');
 });
 test('Krampus captures and drops relics without affecting pass rules',()=>{
  const s=createMatch(),[p]=s.players;quiet(s);socket(s,p,0);equip(s,p,1);const k=s.mobs[0];Object.assign(at(k,p.x,p.z+2),{stun:0,cd:0});time(s,.10);check(k.cast==='grab'&&k.wind>0,'no grab tell');time(s,1);check(p.dead>0&&s.relics[1].state==='world'&&s.events.some(e=>e.type==='capture'),'capture or relic drop failed');k.stun=Infinity;time(s,3.3);check(p.hp===100,'post-capture respawn failed');
 });
 test('Cocoa heals half max HP; shield blocks one grab; ward repels within 10 m',()=>{
  const s=createMatch(),[p]=s.players;quiet(s);const [c,sh,w]=s.items;at(p,c.x,c.z);p.hp=25;check(interact(s,p)&&p.hp===75,'cocoa did not heal 50');at(p,sh.x,sh.z);check(interact(s,p)&&p.shield,'shield pickup failed');
  const k=s.mobs[0];Object.assign(at(k,p.x,p.z+2),{stun:0,cd:0});time(s,1);check(!p.shield&&p.hp===75&&p.dead===0&&s.events.some(e=>e.type==='shield'),'shield did not block grab');
  at(p,w.x,w.z);check(interact(s,p)&&p.ward===10,'ward duration wrong');at(k,p.x-5,p.z);k.stun=0;time(s,.4);check(k.x<p.x-6&&p.ward>9&&p.ward<10,'ward did not repel');
 });
 test('Monsters attack promptly while keeping a readable tell',()=>{
  const s=createMatch(),[p]=s.players;quiet(s);const gob=s.mobs[1];at(p,gob.x,gob.z+2);gob.stun=0;gob.cd=0;
  time(s,.12);check(gob.wind>0&&gob.wind<=.58,'monster windup remained slow');time(s,.62);check(s.events.some(e=>e.type==='strike'&&e.a===gob),'monster did not strike promptly after its tell');
 });
 test('Castle Guardian telegraphs attacks and can be defeated',()=>{
  const s=createMatch(),[p]=s.players;quiet(s);unlock(s,p);at(p,0,gate+1);move(s,p,0,-2);const boss=s.guardian;Object.assign(at(p,0,-38.2),{angle:0});boss.stun=0;boss.cd=0;
  time(s,.08);check(boss.cast==='nova'&&boss.wind>0,'frost nova did not telegraph');time(s,2.4);check(boss.cast==='cleave'&&boss.wind>0,'melee cleave did not telegraph');
  boss.stun=Infinity;boss.wind=0;for(let i=0;i<9&&boss.hp>0;i++){p.cd=0;attack(s,p,'melee');}check(boss.hp===0,'Guardian defeated condition never reached');
 });
 test('Solo throne capture continues when occupied by rivals',()=>{
  const s=createMatch(),[p,a]=s.players;quiet(s);unlock(s);p.inside=true;at(p,throne.x,throne.z);throneStep(s,2);check(s.hold===0,'claim enabled before Guardian fell');s.guardian.hp=0;
  throneStep(s,6);check(s.holder===p.id&&s.hold===6,'sole occupant could not hold');
  a.inside=true;at(a,throne.x+1,throne.z);throneStep(s,1);check(!s.contested&&s.holder===p.id&&s.hold===7,'a rival incorrectly contested solo capture');a.inside=false;
  at(p,throne.x,throne.z-4);throneStep(s,1);check(!s.hold,'exit did not reset');
  at(p,throne.x,throne.z);throneStep(s,6);harm(s,p,100,a);throneStep(s,1);check(!s.hold,'death did not reset');time(s,3.32);at(p,0,gate+1);p.inside=true;at(p,throne.x,throne.z);
  throneStep(s,HOLD-1);check(s.status==='playing'&&s.hold===59,'won early');throneStep(s,1);check(s.winner===p.id&&s.status==='won','60-second hold did not win');
 });
 test('Team throne capture is contested only by the opposing team',()=>{
  const s=createMatch(),[p,ally,enemy]=s.players;quiet(s);unlock(s);s.mode='team';s.guardian.hp=0;
  p.team=ally.team='north';enemy.team='south';p.inside=true;at(p,throne.x,throne.z);throneStep(s,6);
  ally.inside=true;at(ally,throne.x+1,throne.z);throneStep(s,1);check(!s.contested&&s.holder===p.id&&s.hold===7,'teammate interrupted the capture');
  enemy.inside=true;at(enemy,throne.x-1,throne.z);throneStep(s,1);check(s.contested&&!s.holder&&s.hold===0,'opposing team failed to contest the capture');
  enemy.inside=false;throneStep(s,1);check(!s.contested&&s.holder===p.id&&s.hold===1,'team capture did not resume after opponents left');
 });
 test('Team members cannot damage their own teammates',()=>{
  const s=createMatch(),[p,ally]=s.players;s.mode='team';p.team=ally.team='north';at(p,0,0);at(ally,0,1);p.angle=0;
  check(attack(s,p,'melee'),'team melee action did not resolve');check(ally.hp===ally.maxHp,'team melee damaged an ally');
 });
 return results;
}

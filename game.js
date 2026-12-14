import * as T from 'three';
import {altar,throne,gate,relicNames,relicColors,itemNames} from './layout.js';
import {buildWorld,mesh,ring,relic,item} from './world.js';
import {makeRig,pose} from './rig.js';
import {createMatch,step,dist,alive,move} from './rules.js';
import {buildEffects} from './effects.js';
import {makeHUD,$} from './hud.js';
import {createNetBuffer,resetNetBuffer,pushSnapshot,sampleActor} from './netBuffer.js';
const scene=new T.Scene();scene.fog=new T.FogExp2(0x9a91ae,.0135);
const camera=new T.PerspectiveCamera(52,1,.094,196);
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0x8183a2);$('view').append(renderer.domElement);const canvas=renderer.domElement;
scene.add(new T.HemisphereLight(0xe5eaff,0x69718e,1.74));const sun=new T.DirectionalLight(0xffe0ba,2.04);sun.position.set(-17,21,13);scene.add(sun);const aft=new T.PointLight(0x8bcfff,38,30,1.85);aft.position.set(0,4,-45);scene.add(aft);
const world=buildWorld(scene), fx=buildEffects(scene), hud=makeHUD();
const heroRigs=new Map();const mobRigs=['krampus','goblin','goblin','guardian','relicBoss','relicMinion','relicBoss','relicMinion','relicBoss','relicMinion','gateWarden'].map(k=>makeRig(scene,k));
const playerPointer=ring(scene,0xc6f4fb,0,.051,0,1,.06,.65);playerPointer.geometry.dispose();playerPointer.geometry=new T.RingGeometry(.90,1,12,1,Math.PI*.41,Math.PI*.18);
const rObjs=[0,1,2].map(i=>{const obj=relic(scene,i),r=ring(scene,relicColors[i],0,.069,0,1.38,.065,.86);return {obj,r}});const passObj=item(scene,'castlePass'),passRing=ring(scene,0xffd06f,0,.076,0,.8,.07,.86);const iObjs=createMatch().items.map(({x,z,type})=>{const o=item(scene,type),r=ring(scene,{cocoa:0xf3b36a,shield:0x69f0ab,ward:0xc990ff}[type],x,.076,z,.68,.05,.69);o.position.set(x,.75,z);return {o,r}});
// Hosted servers may broadcast well below 30 Hz. Remote actors are extrapolated
// from the newest authoritative snapshot, so they stay smooth between packets.
const FIXED_NET_STEP=1/30;
let selected=0,status='menu',match=createMatch(0),yaw=0,pitch=.24,now=0,previous=0,attackClick=0,shotClick=0,oneUse=false,oneJump=false,muted=false,selectedMode='solo',localId='you',socket=null,room=null,networkGame=null,networkInputsClock=0,localPrediction=null,lastAttackSent=false,localAction={nextAt:0,attackUntil:0,mode:'melee'},inputSeq=0,lastSnapshotTick=-1,networkBusy=false;const keys=new Set(),joy={id:null,x:0,y:0},actions=new Map(),pendingNetworkActions={use:false,jump:false};let drag=null,socketScriptPromise=null;const networkVisuals=new Map(),snapshotBuffer=createNetBuffer(),predictionHistory=[];const stick=$('stick');let freeLook=false,pointerLocked=false,reconnecting=false,rejoinTimer=null,lastRoomCode='',lastPlayerId='';
const localPlayer=()=>match.players.find(a=>a.id===localId)||match.players[0];
const isLocalVictory=(s=match,winnerId=s.winner)=>{const winner=s.players.find(a=>a.id===winnerId),local=s.players.find(a=>a.id===localId);return s.mode==='team'?Boolean(winner?.team&&winner.team===local?.team):winnerId===localId;};
function heroRig(player){let rig=heroRigs.get(player.id);if(!rig||rig.style!==player.style){if(rig){scene.remove(rig.root);scene.remove(rig.shadow)}rig=makeRig(scene,'hero',player.style);rig.style=player.style;heroRigs.set(player.id,rig)}return rig;}
function resize(){const w=$('view').clientWidth,h=$('view').clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<.8?61:51;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
function resetInputs(){keys.clear();actions.clear();joy.id=null;joy.x=joy.y=0;stick.firstElementChild.style.transform='';drag=null;oneUse=oneJump=false;attackClick=shotClick=0;pendingNetworkActions.use=pendingNetworkActions.jump=false;}
function setNetworkBusy(busy){networkBusy=busy;$('hostMatch').disabled=busy;$('joinMatch').disabled=busy;}
function setNetworkStatus(text){$('networkStatus').textContent=text;}
function releasePointerLock(){if(document.pointerLockElement===canvas)document.exitPointerLock()}
function fallbackFromPointerLock(){if(!freeLook)return;setFreeLook(false);hud.toast('Pointer lock unavailable · using drag to orbit.');}
function clearRejoinState(){reconnecting=false;clearTimeout(rejoinTimer);lastRoomCode='';lastPlayerId='';}
function setFreeLook(on){
 freeLook=Boolean(on);
 const button=$('freeLook');button.setAttribute('aria-pressed',String(freeLook));button.textContent=freeLook?'FREE LOOK ●':'FREE LOOK';
 if(!freeLook)releasePointerLock();
 hud.toast(freeLook?'Free look on · click the game to capture the mouse; Esc releases it.':'Free look off · drag to orbit.');
}

function socketServerUrl() {
  const queryWs = new URLSearchParams(location.search)
    .get('ws')
    ?.trim();

  const configured = window.SANTA_SUCCESSOR_CONFIG?.wsUrl?.trim();

  // Local preview uses the separate local multiplayer server.
  // Render uses the same origin for the game and Socket.IO.
  const fallback =
    ['localhost', '127.0.0.1'].includes(location.hostname) &&
    location.port === '8000'
      ? `${location.protocol}//${location.hostname}:3001`
      : location.origin;

  const raw = (queryWs || configured || fallback)
    .replace(/^wss:/i, 'https:')
    .replace(/^ws:/i, 'http:');

  try {
    return new URL(raw).origin;
  } catch {
    throw new Error(
      'WS_URL must be a valid WebSocket or HTTP URL.'
    );
  }
}

function loadSocketClient(){if(window.io)return Promise.resolve();if(!socketScriptPromise)socketScriptPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=`${socketServerUrl()}/socket.io/socket.io.js`;script.onload=()=>{if(window.io)resolve();else{socketScriptPromise=null;reject(new Error('Socket.IO client did not load.'))}};script.onerror=()=>{socketScriptPromise=null;reject(new Error('Could not load multiplayer client from WS_URL. Start the Siege server or configure WS_URL.'))};document.head.append(script)});return socketScriptPromise;}
function configureSocket(){
 if(!socket){
  socket=window.io(`${socketServerUrl()}/siege`,{autoConnect:false,transports:['websocket','polling'],tryAllTransports:true,reconnection:true,reconnectionAttempts:Infinity,reconnectionDelay:500,reconnectionDelayMax:3000,pingInterval:25000,pingTimeout:60000});
  socket.on('connect',()=>{
   if(!reconnecting||!(networkGame||room))return;
   reconnecting=false;clearTimeout(rejoinTimer);setNetworkStatus('Reconnecting to your match…');
   emitRequest('siege:rejoin',{code:lastRoomCode,id:lastPlayerId}).then(result=>{
    if(result?.ok){localId=socket.id;lastPlayerId=socket.id;if(room)room.hostId=result.room.hostId;if(networkGame)networkGame.hostId=result.room.hostId;match.localPlayerId=localId;setNetworkStatus('Reconnected.');hud.toast('Reconnected to your match.');}
    else leaveOnlineMatch(result?.error||'Could not rejoin the match.');
   });
  });
  socket.on('siege:lobby',next=>{room=next;updateLobby(next)});
  socket.on('siege:started',next=>startOnlineMatch(next));
  socket.on('siege:state',applyMatchSnapshot);
  socket.on('siege:closed',message=>{clearRejoinState();setNetworkStatus(message);if(status==='won'||status==='lost'){networkGame=null;room=null;return;}if(networkGame||room)leaveOnlineMatch(message)});
  socket.on('siege:error',setNetworkStatus);
  socket.on('connect_error',error=>setNetworkStatus(`Multiplayer connection failed: ${error.message}`));
  socket.on('disconnect',()=>{
   if(status==='won'||status==='lost'){networkGame=null;room=null;return;}
   if(networkGame||room){
    reconnecting=true;setNetworkStatus('Connection lost · reconnecting…');clearTimeout(rejoinTimer);
    rejoinTimer=setTimeout(()=>{if(reconnecting)leaveOnlineMatch('Could not reconnect to the match server.')},25000);
   }
  });
 }
 return socket;
}
async function connectSocket(){
 await loadSocketClient();const client=configureSocket();if(client.connected)return client;
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Timed out connecting to the multiplayer server.')),7000);client.once('connect',()=>{clearTimeout(timer);resolve(client)});client.once('connect_error',error=>{clearTimeout(timer);reject(error)});client.connect()});
}
function emitRequest(event,payload){return new Promise(resolve=>{const timer=setTimeout(()=>resolve({ok:false,error:'The multiplayer server did not respond.'}),7000);socket.emit(event,payload,result=>{clearTimeout(timer);resolve(result||{ok:false,error:'Empty server response.'})})});}
function updateLobby(next){
 const current=next||room;if(!current)return;
 selectedMode=current.mode;document.querySelectorAll('[data-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===current.mode)));$('soloOptions').hidden=true;
 $('onlineLobby').hidden=false;$('leaveRoom').hidden=false;$('roomCode').textContent=current.code;$('seatCount').textContent=`${current.players.length}/${current.maxPlayers} HUMANS · ${current.bots} BOTS`;
 $('roomPlayers').replaceChildren(...current.players.map(player=>{const row=document.createElement('div');row.className='roomPlayer';const name=document.createElement('span');name.textContent=`${player.name}${player.isHost?' · HOST':''}`;const details=document.createElement('small');details.textContent=`${['Vanguard','Scout','Guard'][player.heroIndex]}${current.mode==='team'?` · ${player.team==='north'?'NORTH':'SOUTH'}`:''}`;row.append(name,details);return row}));
 const isHost=current.hostId===socket?.id;const teams=new Set(current.players.map(player=>player.team));$('teamPicker').hidden=current.mode!=='team'||current.status!=='waiting';$('botSettings').hidden=!isHost||current.status!=='waiting';$('launchMatch').hidden=!isHost||current.status!=='waiting';
 if(isHost)$('botCount').value=String(current.bots);
 document.querySelectorAll('[data-team]').forEach(button=>button.setAttribute('aria-pressed',String(current.players.find(player=>player.id===socket?.id)?.team===button.dataset.team)));
 const participantCount=current.players.length+current.bots;
 const canStart=participantCount>=current.minParticipants&&(current.mode!=='team'||teams.size>1||current.bots>0);
 $('launchMatch').disabled=!canStart;
 setNetworkStatus(current.status==='playing'?'Match in progress':`${current.mode==='team'?'Team':'Solo'} lobby · ${participantCount<current.minParticipants?`need ${current.minParticipants-participantCount} more players or bots`:current.mode==='team'&&teams.size<2&&!current.bots?'need players on both teams':'ready to start'}`);
}
function startOnlineMatch(lobby){
 fx.unlock();room=lobby;lastRoomCode=lobby.code;lastPlayerId=socket.id;selectedMode=lobby.mode;localId=socket.id;match=createMatch(selected,{mode:lobby.mode,localId,players:lobby.players.map(player=>({id:player.id,name:player.name,heroIndex:player.heroIndex,team:player.team,isHost:player.isHost})),bots:lobby.bots});match.localPlayerId=localId;
 networkGame={hostId:lobby.hostId};networkInputsClock=0;inputSeq=0;lastSnapshotTick=-1;networkVisuals.clear();resetNetBuffer(snapshotBuffer);predictionHistory.length=0;
 const p=localPlayer();localPrediction={...p};localAction={nextAt:0,attackUntil:0,mode:'melee'};selected=p.style;status='playing';resetInputs();yaw=0;pitch=.24;hud.reset();$('menu').hidden=$('end').hidden=true;$('hud').hidden=false;
}
function leaveOnlineMatch(message='Returned to lobby.'){
 releasePointerLock();clearRejoinState();
 networkGame=null;localPrediction=null;lastSnapshotTick=-1;networkVisuals.clear();resetNetBuffer(snapshotBuffer);predictionHistory.length=0;room=null;status='menu';match=createMatch(selected);localId='you';resetInputs();$('hud').hidden=true;$('end').hidden=true;$('menu').hidden=false;$('onlineLobby').hidden=true;$('soloOptions').hidden=selectedMode!=='solo';setNetworkStatus(message);
}
function updateMode(mode){if(room?.status==='waiting')return;selectedMode=mode;document.querySelectorAll('[data-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));$('soloOptions').hidden=mode!=='solo';$('teamPicker').hidden=true;}
for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>updateMode(button.dataset.mode));
function validPlayerName(){const name=String($('playerName').value||'').trim();if(!name||name.length>16)throw new Error('Enter a player name between 1 and 16 characters.');return name;}
async function hostMatch(){if(networkBusy)return;setNetworkBusy(true);try{const name=validPlayerName();setNetworkStatus('Connecting to multiplayer server…');await connectSocket();const response=await emitRequest('siege:host',{name,mode:selectedMode,heroIndex:selected,bots:Number($('botCount').value)});if(!response.ok)throw new Error(response.error);room=response.room;lastRoomCode=room.code;lastPlayerId=socket.id;updateLobby(room);}catch(error){setNetworkStatus(error.message)}finally{setNetworkBusy(false);}}
async function joinMatch(){if(networkBusy)return;setNetworkBusy(true);try{const name=validPlayerName();const code=String($('joinCode').value||'').trim().toUpperCase();if(code.length<4)throw new Error('Enter a valid room code to join.');$('joinCode').value=code;setNetworkStatus('Connecting to multiplayer server…');await connectSocket();const response=await emitRequest('siege:join',{name,code,heroIndex:selected});if(!response.ok)throw new Error(response.error);room=response.room;lastRoomCode=room.code;lastPlayerId=socket.id;updateLobby(room);}catch(error){setNetworkStatus(error.message)}finally{setNetworkBusy(false);}}
async function applyBotCount(){const count=Number($('botCount').value);if(!Number.isSafeInteger(count)||count<0){setNetworkStatus('Enter a non-negative whole number of bots.');return}const response=await emitRequest('siege:bots',{count});if(!response.ok)setNetworkStatus(response.error);}
async function chooseTeam(team){const response=await emitRequest('siege:team',{team});if(!response.ok)setNetworkStatus(response.error);}
async function chooseHero(heroIndex){if(room?.status==='waiting'&&socket?.connected){const response=await emitRequest('siege:hero',{heroIndex});if(!response.ok)setNetworkStatus(response.error);}}
async function launchOnlineMatch(){const response=await emitRequest('siege:start');if(!response.ok)setNetworkStatus(response.error);}
const known=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' ','e','q','f']);
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(status!=='playing'||!known.has(k))return;e.preventDefault();keys.add(k);if(!e.repeat){if(k==='e')oneUse=true;if(k===' ')oneJump=true;}});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',resetInputs);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInputs()});
function cap(el,id){try{el.setPointerCapture(id)}catch{}}
canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('pointerdown',e=>{if(status!=='playing'||drag&&e.pointerType==='touch')return;e.preventDefault();fx.unlock();if(freeLook){if(!pointerLocked){try{const request=canvas.requestPointerLock?.();if(!request)throw new Error('unsupported');request?.catch?.(()=>fallbackFromPointerLock())}catch{fallbackFromPointerLock()}return}if(e.button===2){shotClick=.18;return}if(e.button===0||e.button===1)attackClick=.19;return}if(e.pointerType!=='touch'&&e.button===2){shotClick=.18;return;}if(e.button!==0&&e.button!==1&&e.pointerType!=='touch')return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,moved:false,mouse:e.pointerType!=='touch'&&e.button===0};cap(canvas,e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const {clientX:x,clientY:y}=e;if(Math.hypot(x-drag.x,y-drag.y)>4)drag.moved=true;if(drag.moved){yaw-=(x-drag.px)*.007;pitch=Math.max(.11,Math.min(.66,pitch+(y-drag.py)*.004));}drag.px=x;drag.py=y;});
function dragEnd(e){if(drag?.id!==e.pointerId)return;if(e.type==='pointerup'&&drag.mouse&&!drag.moved)attackClick=.19;drag=null;}for(const e of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(e,dragEnd);
function moveJoy(e){const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,m=Math.hypot(x,y),n=Math.max(31,m);joy.x=x/n;joy.y=y/n;stick.firstElementChild.style.transform=`translate(${joy.x*26}px,${joy.y*26}px)`;}
function releaseJoy(e){if(joy.id!==e.pointerId)return;joy.id=null;joy.x=joy.y=0;stick.firstElementChild.style.transform='';}
stick.addEventListener('pointerdown',e=>{if(joy.id!==null)return;e.preventDefault();joy.id=e.pointerId;cap(stick,e.pointerId);moveJoy(e);});stick.addEventListener('pointermove',e=>{if(joy.id===e.pointerId)moveJoy(e)});for(const e of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(e,releaseJoy);
for(const id of ['jump','use','shoot','slash']){const btn=$(id);btn.addEventListener('pointerdown',e=>{e.preventDefault();cap(btn,e.pointerId);if(id==='use')oneUse=true;if(id==='jump')oneJump=true;if(id==='shoot')shotClick=.18;if(id==='slash')attackClick=.19;actions.set(e.pointerId,id);});for(const type of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(type,e=>actions.delete(e.pointerId));btn.addEventListener('click',e=>{if(e.detail!==0)return;if(id==='use')oneUse=true;if(id==='jump')oneJump=true;if(id==='shoot')shotClick=.18;if(id==='slash')attackClick=.19;});}
function start(){releasePointerLock();clearRejoinState();fx.unlock();status='playing';localId='you';networkGame=null;localPrediction=null;networkVisuals.clear();match=createMatch(selected);match.localPlayerId=localId;resetInputs();yaw=0;pitch=.24;hud.reset();$('menu').hidden=$('end').hidden=true;$('hud').hidden=false;}
$('start').addEventListener('click',start);$('hostMatch').addEventListener('click',hostMatch);$('joinMatch').addEventListener('click',joinMatch);$('joinCode').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});$('joinCode').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();joinMatch();}});$('applyBots').addEventListener('click',applyBotCount);$('launchMatch').addEventListener('click',launchOnlineMatch);document.querySelectorAll('[data-team]').forEach(button=>button.addEventListener('click',()=>chooseTeam(button.dataset.team)));
 $('leaveRoom').addEventListener('click',()=>{if(socket?.connected)socket.emit('siege:leave');leaveOnlineMatch('Left the multiplayer room.')});
$('replay').addEventListener('click',()=>{releasePointerLock();clearRejoinState();if(socket?.connected&&(networkGame||room))socket.emit('siege:leave');networkGame=null;localPrediction=null;lastSnapshotTick=-1;networkVisuals.clear();resetNetBuffer(snapshotBuffer);predictionHistory.length=0;room=null;status='menu';match=createMatch(selected);localId='you';resetInputs();$('end').hidden=true;$('hud').hidden=true;$('onlineLobby').hidden=true;$('soloOptions').hidden=selectedMode!=='solo';$('menu').hidden=false;});
for(const b of document.querySelectorAll('[data-hero]'))b.addEventListener('click',()=>{selected=Number(b.dataset.hero);match=createMatch(selected);document.querySelectorAll('[data-hero]').forEach(c=>c.setAttribute('aria-pressed',c===b));chooseHero(selected);});
$('mute').addEventListener('click',()=>{muted=!muted;fx.setMuted(muted);$('mute').textContent=muted?'♪×':'♫';$('mute').setAttribute('aria-pressed',muted);if(!muted)fx.unlock();});
$('freeLook').addEventListener('click',()=>setFreeLook(!freeLook));
document.addEventListener('pointerlockchange',()=>{pointerLocked=document.pointerLockElement===canvas;if(pointerLocked)drag=null});
document.addEventListener('mousemove',e=>{if(!pointerLocked||status!=='playing')return;e.preventDefault();yaw-=e.movementX*.0035;pitch=Math.max(.11,Math.min(.66,pitch+e.movementY*.0025));});
document.addEventListener('visibilitychange',()=>{if(document.hidden)releasePointerLock()});
function input(){const has=(a,b)=>keys.has(a)||keys.has(b),touch=Math.hypot(joy.x,joy.y);const x=(+has('d','arrowright')-has('a','arrowleft'))+(touch>.14?joy.x:0),z=(+has('s','arrowdown')-has('w','arrowup'))+(touch>.14?joy.y:0);const c=Math.cos(yaw),s=Math.sin(yaw);return {x:x*c+z*s,z:z*c-x*s,angle:yaw,run:keys.has('shift')||touch>.85,jump:oneJump,use:oneUse,shoot:keys.has('f')||shotClick>0||[...actions.values()].includes('shoot'),melee:keys.has('q')||attackClick>0||[...actions.values()].includes('slash')};}
function restoreEvent(e,actors){const restored={...e};for(const key of ['a','victim','warden']){const id=restored[`${key}Id`];delete restored[`${key}Id`];if(id)restored[key]=actors.get(id);}if(Number.isInteger(restored.relicIndex)){restored.r=match.relics[restored.relicIndex];delete restored.relicIndex;}if(restored.hasPass){restored.pass=match.pass;delete restored.hasPass;}return restored;}
function applyMatchSnapshot(packet){
 if(!networkGame||!packet)return;
 if(Number.isFinite(packet.tick)&&packet.tick<lastSnapshotTick)return;
 if(Number.isFinite(packet.tick))lastSnapshotTick=packet.tick;
 const sync=(previous,rows)=>{const existing=new Map(previous.map(a=>[a.id,a]));return rows.map(({pos,vel,relic,...fields})=>Object.assign(existing.get(fields.id)||{},fields,{x:pos[0],y:pos[1],z:pos[2],vx:vel[0],vy:vel[1],vz:vel[2],carry:relic}))};
 match.players=sync(match.players,packet.players);match.mobs=sync(match.mobs,packet.mobs);const actors=new Map([...match.players,...match.mobs].map(a=>[a.id,a]));
 // Poses are timestamped with the authoritative server tick, not packet arrival time.
 const poses=new Map();
 for(const actor of actors.values())poses.set(actor.id,{x:actor.x,y:actor.y,z:actor.z,angle:actor.angle,vx:actor.vx,vy:actor.vy,vz:actor.vz});
 pushSnapshot(snapshotBuffer,packet.tick,poses);
 match.relicGuards=packet.relicGuardIds.map(id=>actors.get(id)).filter(Boolean);match.gateWarden=actors.get(packet.gateWardenId);match.guardian=actors.get(packet.guardianId);
 match.relics=packet.relics.map(a=>({...a}));match.pass={...packet.pass};match.items=packet.items.map(a=>({...a}));match.bolts=packet.bolts.map(({ownerId,...bolt})=>({...bolt,owner:actors.get(ownerId)})).filter(b=>b.owner);
 match.time=packet.time;match.status=packet.status;match.mode=packet.mode;match.unlocked=packet.unlocked;match.hold=packet.throne.hold;match.holder=packet.throne.holder;match.contested=packet.throne.contested;match.winner=packet.throne.winner;match.localPlayerId=localId;
 if(match.guardian)match.guardian.hp=packet.throne.guardianHp;
 const authoritativePlayer=match.players.find(player=>player.id===localId);if(authoritativePlayer)reconcileLocalPrediction(authoritativePlayer);
 for(const id of networkVisuals.keys())if(!actors.has(id))networkVisuals.delete(id);
 match.events.push(...packet.events.map(e=>restoreEvent(e,actors)));events();
 if(match.status!=='playing'&&status==='playing'){status=isLocalVictory()?'won':'lost';releasePointerLock();resetInputs();hud.result(match);}
}
function stepPredictedMotion(actor,controls,dt){
 if(controls?.jump&&actor.y<=0)actor.vy=7.5;
 actor.y=Math.max(0,actor.y+actor.vy*dt);if(actor.y>0)actor.vy-=20*dt;else actor.vy=0;
 if(controls?.x||controls?.z){const length=Math.hypot(controls.x,controls.z)||1,x=controls.x/length,z=controls.z/length;actor.speed=controls.run?8.1:5.05;actor.angle=Math.atan2(-x,-z);move(match,actor,x*actor.speed*dt,z*actor.speed*dt);}else actor.speed=0;
 if(controls?.shoot||!actor.speed)actor.angle=controls?.angle??actor.angle;
}
function reconcileLocalPrediction(authoritative){
 if(!localPrediction||!alive(authoritative)||!alive(localPrediction)){
  localPrediction={...authoritative};return;
 }
 const dx=authoritative.x-localPrediction.x,dz=authoritative.z-localPrediction.z;
 const distErr=Math.hypot(dx,dz);
 if((authoritative.inside!==localPrediction.inside&&distErr>2.2)||distErr>3.2){
  localPrediction={...authoritative};return;
 }
 Object.assign(localPrediction,{dead:authoritative.dead,deadAge:authoritative.deadAge,hp:authoritative.hp,maxHp:authoritative.maxHp,carry:authoritative.carry,hasCastlePass:authoritative.hasCastlePass,castleAccessEligible:authoritative.castleAccessEligible,shield:authoritative.shield,ward:authoritative.ward,warm:authoritative.warm,immune:authoritative.immune});
 // Compare the authoritative pose with the prediction for the same input the
 // server acknowledged. Pulling toward the raw server position instead makes
 // the camera rubber-band every snapshot on a laggy host; the acknowledged
 // delta is real drift and can be corrected without losing responsiveness.
 const ack=authoritative.ackSeq||0;
 let entry=null;
 if(ack>0)for(const h of predictionHistory){if(h.seq<=ack)entry=h;else break}
 if(entry){
  const ex=authoritative.x-entry.x,ez=authoritative.z-entry.z,err=Math.hypot(ex,ez);
  if(err>.12){const amount=Math.min(err-.1,.35);localPrediction.x+=ex/err*amount;localPrediction.z+=ez/err*amount}
  while(predictionHistory.length&&predictionHistory[0].seq<=ack)predictionHistory.shift();
 }
 const dy=authoritative.y-localPrediction.y;
 if(Math.abs(dy)>.002)localPrediction.y+=Math.sign(dy)*Math.min(Math.abs(dy)*.3,.1);
}
function predictLocalPlayer(authoritative,controls,dt){
 if(!localPrediction||!alive(authoritative)){localPrediction={...authoritative};return authoritative}
 const player=localPrediction;
 stepPredictedMotion(player,controls,dt);
 const time=performance.now(),requestedMode=controls?.shoot?'shoot':controls?.melee?'melee':null;
 if(requestedMode&&time>=localAction.nextAt){localAction.mode=requestedMode;localAction.nextAt=time+(requestedMode==='shoot'?640:490);localAction.attackUntil=time+(requestedMode==='shoot'?370:430)}
 const attack=Math.max(authoritative.attack||0,Math.max(0,(localAction.attackUntil-time)/1000));
 return {...authoritative,x:player.x,y:player.y,z:player.z,angle:player.angle,speed:player.speed,inside:player.inside,attack,mode:attack>0?localAction.mode:authoritative.mode};
}
function smoothNetworkActor(actor,dt){
 // sampleActor interpolates between authoritative ticks on a steady render
 // clock. Only a very light visual smoothing remains, to absorb the odd
 // micro-correction without adding noticeable lag.
 const sampled=sampleActor(snapshotBuffer,actor.id);
 const tx=sampled?.x??actor.x,ty=sampled?.y??actor.y,tz=sampled?.z??actor.z,ta=sampled?.angle??actor.angle;
 let visual=networkVisuals.get(actor.id);
 if(!visual||visual.inside!==actor.inside||Math.hypot(tx-visual.x,tz-visual.z)>6){visual={x:tx,y:ty,z:tz,angle:ta,inside:actor.inside};networkVisuals.set(actor.id,visual)}
 else{const amount=1-Math.exp(-10*dt),angleError=Math.atan2(Math.sin(ta-visual.angle),Math.cos(ta-visual.angle));visual.x+=(tx-visual.x)*amount;visual.y+=(ty-visual.y)*amount;visual.z+=(tz-visual.z)*amount;visual.angle+=angleError*amount}
 return {...actor,x:visual.x,y:visual.y,z:visual.z,angle:visual.angle};
}
function events(){const p=localPlayer();for(const e of match.events.splice(0)){const self=e.a===p,close=e.a&&dist(e.a,p)<11;
 if(self||close||['socket','awaken','end'].includes(e.type))fx.sound(e.type==='end'&&!isLocalVictory(match,e.winner)?'fallen':e.type);
 if(e.type==='pickup'){fx.burst(e.a,relicColors[e.r.i],18);if(self)hud.toast('Relic secured · bring it to the altar.');}
 if(e.type==='socket'){fx.burst(altar,relicColors[e.r.i],28,4.5);if(self)hud.toast('Relic secured · the relics are needed to open Yulekeep.');else hud.toast(e.a.name+(e.a.ai?' (AI)':'')+' socketed a relic.');}
 if(e.type==='awaken'){fx.burst(altar,0xffd49c,29,5);hud.toast('Yulekeep opens · relic contributors may enter now.',4.5);}
 if(e.type==='gateWardenSpawn'){fx.burst(e.warden,0xffd06f,24,4.2);hud.toast('The Castle Gate Warden has spawned outside for the remaining players.',4.5);}
 if(e.type==='drop'&&self)hud.toast('Relic dropped · you can recover it after respawn.');
 if(e.type==='passPickup'){fx.burst(e.pass,0xffd06f,23,3.8);if(self)hud.toast('Castle Pass secured · rivals can steal it.');}
 if(e.type==='passDrop'){fx.burst(e.pass,0xffd06f,18,3);if(e.fromGateWarden)hud.toast('Gate Warden defeated · claim the Castle Pass.');else if(self)hud.toast('Castle Pass dropped · recover it after respawning.');}
 if(e.type==='passStolen'){fx.burst(e.victim,0xff806d,15,2.2);if(self)hud.toast('You stole the Castle Pass.');else if(e.victim===p)hud.toast('Your Castle Pass was stolen!');}
 if(e.type==='item'){fx.burst(e.a,{cocoa:0xffd17a,shield:0x71ff9f,ward:0xca8aff}[e.item],25,3.2);if(e.item==='cocoa')fx.burst(e.a,0xbcff9e,11,3.6);if(self)hud.toast(itemNames[e.item]+{cocoa:' · restored up to 50 HP',shield:' · blocks the next hit or grab',ward:' · repels Krampus for 10s'}[e.item]);}
 if(e.type==='shield'){fx.burst(e.a,0x70ffb3,23);if(self)hud.toast('Mistletoe shield absorbed the attack.');}
 if(e.type==='hit')fx.burst(e.a,e.a.kind==='guardian'?0x89eaff:0xffbd9d,7);
 if(e.type==='capture'&&self)hud.toast('Krampus caught you · any carried relic or pass was dropped.');
 if(e.type==='reject'&&(!e.a||self))hud.toast(e.text);
 if(e.type==='end'){status=isLocalVictory(match,e.winner)?'won':'lost';releasePointerLock();resetInputs();hud.result(match);}
}}
function follow(p){const polar=camera.aspect<.8;let distance=polar?8.9:7.1,angleH=yaw;let lx=p.x,ly=1.55+p.y*.35,lz=p.z-.65;
 if(status==='menu'){distance=polar?9.6:8.7;angleH=polar?.08:.43;lx=p.x-.41;lz=p.z-2.8;ly=2.34;}
 else if(p.inside&&p.z>-31)distance=Math.min(distance,Math.max(2.25,(gate-p.z)*.92+.9));
 const h=Math.cos(pitch)*distance;let x=p.x+Math.sin(angleH)*h+(status==='menu'?2.32:polar?.42:.76),z=p.z+Math.cos(angleH)*h;
 if(status!=='menu'&&p.inside){x=Math.max(-11.6,Math.min(11.6,x));z=Math.max(-56.3,Math.min(gate-.22,z));}else if(status!=='menu'&&!p.inside&&p.z>-24.01){z=Math.max(-23.25,z);}
 camera.position.set(x,1.40+Math.sin(pitch)*distance+(status==='menu'?.36:0)+p.y*.47,z);camera.lookAt(lx,ly,lz);camera.updateMatrixWorld();world.sky.position.copy(camera.position);
}
function visuals(dt,controls){const p=localPlayer(),isOnline=Boolean(networkGame),renderPlayer=isOnline?predictLocalPlayer(p,controls,dt):p,menu=status==='menu',activeHeroIds=new Set();for(const a of match.players){activeHeroIds.add(a.id);const actor=isOnline?(a===p?renderPlayer:smoothNetworkActor(a,dt)):a;pose(heroRig(a),actor,now,dt,a===p||!menu&&((p.inside===a.inside)||Math.abs(a.z-gate)<4));}for(const [id,rig] of heroRigs)if(!activeHeroIds.has(id)){scene.remove(rig.root);scene.remove(rig.shadow);heroRigs.delete(id);}for(let i=0;i<mobRigs.length;i++){const a=match.mobs[i],active=a.kind==='guardian'?p.inside||match.unlocked&&!menu:a.kind==='gateWarden'?a.spawned&&!menu:!p.inside;pose(mobRigs[i],isOnline?smoothNetworkActor(a,dt):a,now,dt,active&&(a.hp>0||a.deadAge<2.1));}
 rObjs.forEach(({obj,r},i)=>{const a=match.relics[i];obj.visible=r.visible=!p.inside&&a.state==='world';obj.position.set(a.x,(a.drop?.84:1.13)+Math.sin(now*2.6+i)*.21,a.z);obj.rotation.y=now*1.35+i;r.position.set(a.x,.073,a.z);r.material.opacity=.58+Math.sin(now*3+i)*.23;});
 passObj.visible=passRing.visible=!p.inside&&match.pass.state==='world';passObj.position.set(match.pass.x,.78+Math.sin(now*2.9)*.16,match.pass.z);passObj.rotation.y=now*1.25;passRing.position.set(match.pass.x,.075,match.pass.z);passRing.material.opacity=.68+Math.sin(now*3.1)*.2;
 iObjs.forEach(({o,r},i)=>{const a=match.items[i];o.visible=r.visible=a.cd<=0&&p.inside===(a.z<gate);o.position.y=.66+Math.sin(now*2.6+i)*.17;o.rotation.y=now*1.4+i;});
 world.beacon.visible=!p.inside&&!match.unlocked;world.sockets.forEach(({b,obj},i)=>{b.visible=obj.visible=match.relics[i].state==='socketed';obj.rotation.y=now*.63;});world.doors.position.y=match.unlocked?Math.min(6.6,world.doors.position.y+dt*4.6):0;
 world.throneRing.material.color.setHex(match.guardian.hp>0?0x8db9e2:match.contested?0xef8a95:0xffd383);world.throneRing.material.opacity=match.guardian.hp>0?.24:.74+Math.sin(now*3.5)*.17;
 playerPointer.visible=!menu&&alive(p);playerPointer.position.set(renderPlayer.x,.074,renderPlayer.z);playerPointer.rotation.z=renderPlayer.angle;
// Bolt positions stay authoritative: extrapolating them locally between
// packets made them jump backwards whenever a delayed snapshot arrived.
fx.update(match,renderPlayer,dt,now);follow(renderPlayer);if(status==='playing')hud.update(match,renderPlayer,camera);renderer.render(scene,camera);
}
function frame(ts){
 requestAnimationFrame(frame);const dt=previous?Math.min(.05,(ts-previous)/1000):.016;previous=ts;now+=dt;
 let controls=null;
 if(status==='playing'){
  controls=input();
  if(!networkGame)step(match,controls,dt);
 }
 visuals(dt,controls);
 if(status==='playing'){
  if(networkGame){
   pendingNetworkActions.use=pendingNetworkActions.use||controls.use;pendingNetworkActions.jump=pendingNetworkActions.jump||controls.jump;
   networkInputsClock+=dt;
   const attacking=controls.melee||controls.shoot;
   const immediate=pendingNetworkActions.use||pendingNetworkActions.jump||(attacking&&!lastAttackSent);
   lastAttackSent=attacking;
   if(networkInputsClock>=FIXED_NET_STEP||immediate){
    networkInputsClock=networkInputsClock%FIXED_NET_STEP;
    const poseTarget=localPrediction&&alive(localPlayer())?localPrediction:localPlayer();
    const seq=++inputSeq;
    socket.emit('siege:input',{seq,...controls,use:pendingNetworkActions.use,jump:pendingNetworkActions.jump,px:+poseTarget.x.toFixed(3),py:+poseTarget.y.toFixed(3),pz:+poseTarget.z.toFixed(3),pspeed:+poseTarget.speed.toFixed(2)});
    predictionHistory.push({seq,x:poseTarget.x,y:poseTarget.y,z:poseTarget.z});
    if(predictionHistory.length>32)predictionHistory.shift();
    pendingNetworkActions.use=pendingNetworkActions.jump=false;
   }
  }
  oneUse=oneJump=false;attackClick=Math.max(0,attackClick-dt);shotClick=Math.max(0,shotClick-dt);events();
 }
}
function snapshot(a){return {id:a.id,name:a.name,kind:a.kind,x:a.x,y:a.y,z:a.z,hp:a.hp,team:a.team,ai:a.ai,inside:a.inside,castleAccessEligible:a.castleAccessEligible,hasCastlePass:a.hasCastlePass,spawned:a.spawned,animation:a.animation,ward:a.ward,shield:a.shield,dead:a.dead,heading:a.angle,cast:a.wind>0?a.cast:null};}
window.getGameState=()=>{const p=localPlayer();return {status,time:+match.time.toFixed(2),mode:match.mode,player:snapshot(p),players:match.players.map(snapshot),rivals:match.players.filter(a=>a!==p).map(snapshot),krampus:snapshot(match.mobs[0]),guardian:snapshot(match.guardian),relicGuards:match.relicGuards.map(snapshot),gateWarden:snapshot(match.gateWarden),pass:{state:match.pass.state,owner:match.pass.owner,x:match.pass.x,z:match.pass.z},relics:match.relics.map(({state,owner,x,z})=>({state,owner,x,z})),sockets:match.relics.filter(r=>r.state==='socketed').length,unlocked:match.unlocked,hold:+match.hold.toFixed(3),holder:match.holder,contested:match.contested,winner:match.winner,muted};};
window.setGameState=patch=>{const p=localPlayer();for(const k of ['x','y','z','angle'])if(Number.isFinite(patch?.player?.[k]))p[k]=patch.player[k];if(patch?.player?.inside===true&&(p.castleAccessEligible||p.hasCastlePass)&&match.unlocked)p.inside=true;if(Number.isFinite(patch?.yaw))yaw=patch.yaw;return window.getGameState()};
window.__game={scene,camera,renderer,get player(){return heroRig(localPlayer()).root}};
$('start').disabled=false;requestAnimationFrame(frame);
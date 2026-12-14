import * as T from 'three';
import {mesh,box,mat,glow,C,I,D,relic,item} from './world.js';
const fur=mat(0xe6e6df), steel=mat(0x566987,{metalness:.35}), dark=mat(0x241f30), leather=mat(0x48303a), skin=mat(0xe1a98b), gold=mat(0xcba362,{metalness:.28}), ice=glow(0xa6e6ff), redEye=glow(0xff7367), darkFur=mat(0x322637), horn=mat(0xbc8865);
const limbGeo=new T.CylinderGeometry(.76,1,1,7), jointGeo=new T.SphereGeometry(1,9,6), chainGeo=new T.TorusGeometry(.103,.026,5,10), hatGeo=new T.ConeGeometry(1,1,7);
const shadowGeo=new T.PlaneGeometry(1,1);
const shadowMat=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');const grad=ctx.createRadialGradient(32,32,2,32,32,32);grad.addColorStop(0,'#101426c9');grad.addColorStop(.54,'#10142674');grad.addColorStop(1,'#10142600');ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);const tex=new T.CanvasTexture(c);return new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});})();
function branch(p,name,x,y,z){const o=new T.Bone();o.name=name;o.position.set(x,y,z);p.add(o);return o}
function rod(p,m,a,b,w,d=w){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),c=A.add(B).multiplyScalar(.5);const o=mesh(p,limbGeo,m,c.x,c.y,c.z,w,v.length(),d);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o}
const candy=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#ffeadf';x.fillRect(0,0,128,128);x.strokeStyle='#a91c3a';x.lineWidth=17;for(let i=-192;i<260;i+=38){x.beginPath();x.moveTo(i,0);x.lineTo(i+128,128);x.stroke()}const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return mat(0xffffff,{map,roughness:.38})})();
function profile(p,m,rows,x=0,y=0,z=0,depth=.7){return mesh(p,new T.LatheGeometry(rows.map(([r,h])=>new T.Vector2(r,h)),12),m,x,y,z,1,1,depth)}
const rolled=mat(0xcdd8e8,{metalness:.36,roughness:.42}), iron=mat(0x3b4c69,{metalness:.38,roughness:.45}), coatShade=mat(0x681c34), bootSole=mat(0x292636);
function vanguardCoat(spine,coat){
 profile(spine,coat,[[0,-.19],[.437,-.19],[.458,-.1],[.396,.1],[.362,.218],[.386,.37],[.43,.50],[.404,.59],[.29,.66],[0,.69]],0,0,0,.78);
 profile(spine,fur,[[.386,-.216],[.445,-.192],[.469,-.151],[.463,-.089],[.427,-.078]],0,0,0,.8);
 for(const s of [-1,1]){const skirt=mesh(spine,D,s<0?coatShade:coat,s*.194,-.14,s*.008,.214,.205,.33);skirt.rotation.z=s*.19;const seam=rod(spine,fur,[s*.11,-.257,.30],[s*.087,-.02,.335],.034);seam.scale.z*=.7;}
 profile(spine,leather,[[.381,.096],[.411,.123],[.402,.246],[.373,.258]],0,0,0,.83);box(spine,gold,0,.182,-.345,.22,.157,.068);box(spine,dark,0,.184,-.387,.122,.075,.027);box(spine,gold,.244,.18,.234,.081,.17,.073);
 profile(spine,fur,[[.279,.581],[.336,.616],[.327,.692],[.245,.731]],0,0,0,.88);
 const plate=mesh(spine,D,iron,0,.42,.269,.339,.25,.112);plate.rotation.x=.12;mesh(spine,I,rolled,0,.45,.371,.108,.147,.025);
}
function weapons(hand){const sword=new T.Group(),cross=new T.Group();hand.add(sword,cross);sword.name='Candy-Cane Claymore';cross.name='Frostfire Crossbow';sword.rotation.x=-.52;sword.rotation.z=.25;rod(sword,leather,[0,.19,0],[0,-.22,0],.075);box(sword,gold,0,-.17,0,.52,.095,.15);box(sword,candy,0,-.75,0,.21,1.11,.10);mesh(sword,I,candy,0,-1.32,0,.135,.19,.075);mesh(sword,I,gold,0,.18,0,.09);box(cross,leather,0,.045,-.34,.19,.17,.81);box(cross,steel,0,.16,-.4,.12,.075,.69);for(const s of [-1,1]){rod(cross,steel,[0,.11,-.52],[s*.39,.12,-.45],.057);rod(cross,steel,[s*.39,.12,-.45],[s*.62,.12,-.29],.043);rod(cross,fur,[s*.61,.12,-.29],[0,.13,-.09],.011);mesh(cross,I,ice,s*.61,.125,-.29,.063)}mesh(cross,I,ice,0,.16,-.74,.062);cross.visible=false;return {sword,cross}}
export function makeRig(scene,kind,style=0){
 const root=new T.Group();scene.add(root);root.name=kind;const body=branch(root,'Root',0,0,0), hip=branch(body,'Hips',0,1.03,0), spine=branch(hip,'Spine',0,.05,0), neck=branch(spine,'Head',0,.79,-.025);
 const armL=branch(spine,'LeftArm',-.46,.59,0),armR=branch(spine,'RightArm',.46,.59,0),legL=branch(hip,'LeftLeg',-.205,-.02,0),legR=branch(hip,'RightLeg',.205,-.02,0), kneeL=branch(legL,'LeftShin',0,-.47,0),kneeR=branch(legR,'RightShin',0,-.47,0), left=branch(armL,'LeftHand',0,-.635,-.045),right=branch(armR,'RightHand',0,-.635,-.045);
 let kit, packs=[], ward, shield, scale=1;
 if(kind==='hero'){
  const coat=mat([0x9e2845,0x237375,0x304e86][style]), edge=style===0?fur:gold;
  if(style===0)vanguardCoat(spine,coat);else{mesh(spine,new T.CylinderGeometry(.37,.45,.70,8),coat,0,.30,0,1,1,.72);mesh(spine,C,leather,0,.12,0,.416,.155,.30);box(spine,gold,0,.122,-.303,.18,.15,.045);box(spine,dark,0,.12,-.329,.10,.073,.018);mesh(spine,C,edge,0,-.04,0,.445,.115,.315);mesh(spine,C,edge,0,.65,0,.30,.115,.235);const cape=box(spine,coat,0,.17,.279,style===0?.56:.53,.64,.085);cape.rotation.x=-.10;box(spine,edge,0,-.11,.316,.54,.071,.058);}
  mesh(neck,jointGeo,skin,0,.225,0,.28,.33,.25);for(const x of [-.105,.105])box(neck,dark,x,.24,-.23,.051,.052,.034);
  if(style===0){mesh(neck,D,fur,0,.05,-.141,.25,.27,.195);mesh(neck,C,fur,0,.39,0,.319,.133,.273);const h=mesh(neck,hatGeo,coat,0,.58,.045,.304,.43,.263);h.rotation.z=-.31;mesh(neck,I,fur,.145,.77,.052,.111)}
  if(style===1){for (const x of [-.29,.29]){const ear=mesh(neck,I,skin,x,.25,-.035,.13,.092,.075);ear.rotation.z=x>0?.42:-.42}mesh(neck,D,coat,0,.39,.033,.31,.29,.268);box(neck,edge,0,.36,-.221,.37,.075,.06);mesh(neck,D,leather,0,.19,.23,.265,.25,.09)}
  if(style===2){mesh(neck,C,dark,0,.57,0,.32,.42,.286);mesh(neck,C,steel,0,.79,0,.33,.102,.30);box(neck,gold,0,.58,-.284,.36,.083,.035);mesh(neck,I,gold,0,.69,-.282,.092,.13,.071);box(neck,fur,0,.08,-.219,.28,.137,.066)}
  for(const a of [armL,armR]){let s=Math.sign(a.position.x);if(style===0){
  const pauldron=new T.Group();a.add(pauldron);pauldron.position.set(s*.074,.03,0);pauldron.rotation.z=-s*.24;
  profile(pauldron,iron,[[0,-.181],[.217,-.168],[.289,-.102],[.319,-.02],[.305,.059],[.262,.124],[.161,.183],[0,.205]],0,0,0,.91);
  profile(pauldron,rolled,[[.218,-.155],[.269,-.132],[.303,-.079],[.316,-.044]],0,0,0,.925);
  const plate=mesh(a,D,steel,s*.10,-.176,.008,.206,.118,.238);plate.rotation.z=-s*.24;for(const z of [-.133,.133])mesh(pauldron,I,gold,s*.263,-.073,z,.041,.035,.041);
  profile(a,coat,[[0,-.46],[.155,-.46],[.192,-.28],[.174,-.17],[0,-.13]],0,0,0,.9);
  profile(a,fur,[[.158,-.51],[.197,-.481],[.205,-.416],[.168,-.395]],0,0,-.025,.88);
  mesh(a,D,iron,0,-.574,-.039,.148,.143,.149);mesh(a,D,rolled,s*.022,-.554,.052,.125,.081,.078);
 }else{const pad=mesh(a,D,steel,s*.045,.035,0,.275,.22,.27);pad.rotation.z=s*.19;mesh(a,C,coat,0,-.244,0,.181,.48,.155);mesh(a,C,edge,0,-.445,-.018,.193,.11,.17);mesh(a,D,dark,0,-.575,-.025,.151,.15,.15);box(a,gold,s*.24,.02,0,.034,.091,.20)}}
  for(const [leg,knee] of [[legL,kneeL],[legR,kneeR]]){mesh(leg,C,coat,0,-.205,0,.183,.44,.177);if(style===0){profile(knee,fur,[[.158,-.113],[.202,-.093],[.215,-.02],[.203,.042],[.168,.066]],0,0,0,.91);profile(knee,dark,[[0,-.50],[.171,-.49],[.162,-.25],[.176,-.1],[.154,-.07]],0,0,0,.96);mesh(knee,D,leather,0,-.438,-.121,.201,.134,.283);mesh(knee,D,bootSole,0,-.491,-.126,.196,.056,.284);mesh(knee,D,iron,0,-.171,-.146,.135,.117,.048);box(knee,gold,.124,-.26,.094,.06,.10,.04)}else{mesh(knee,C,edge,0,.02,0,.168,.11,.16);mesh(knee,C,dark,0,-.234,0,.141,.41,.148);mesh(knee,D,leather,0,-.416,-.106,.178,.145,.257);box(knee,steel,0,-.07,-.133,.20,.16,.055)}}
  kit=weapons(right);packs=[0,1,2].map(i=>{const o=relic(spine,i);o.position.set(0,.41,.395);o.scale.setScalar(.57);o.visible=false;return o});ward=item(left,'ward');ward.position.set(-.09,-.195,-.08);ward.scale.setScalar(.65);ward.visible=false;
  shield=mesh(root,new T.IcosahedronGeometry(1.51,1),new T.MeshBasicMaterial({color:0x74ffae,transparent:true,opacity:.16,wireframe:true,depthWrite:false}),0,1.13,0);shield.scale.y=1.17;shield.visible=false;
 }else{
  const k=kind==='krampus',b=['guardian','relicBoss','gateWarden'].includes(kind);scale=k?1.46:b?1.83:kind==='relicMinion'?.88:.75;root.scale.setScalar(scale);const hide=mat(k?0x633748:b?0x667e9e:0x4d8270), armor=mat(k?0x393043:b?0x385675:0x293f49);
  if(k||b){armL.position.x=-.60;armR.position.x=.60;legL.position.x=-.245;legR.position.x=.245}
  mesh(spine,D,hide,0,.24,-.015,k?.57:.49,.64,.38);mesh(spine,C,armor,0,-.05,0,.475,.34,.33);box(spine,gold,0,-.042,-.34,.18,.14,.05);mesh(neck,D,hide,0,.20,-.035,.31,.34,.29);mesh(neck,D,armor,0,.11,-.234,.22,.13,.19);const eye=b?ice:k?redEye:glow(0xdaf7ac);for(const s of [-1,1]){mesh(neck,I,eye,s*.132,.25,-.275,.067,.037,.04);mesh(neck,I,fur,s*.11,.04,-.30,.032,.075,.031)}
  for(const a of [armL,armR]){const s=Math.sign(a.position.x);mesh(a,D,armor,s*.03,.06,0,k||b?.33:.224,.3,.31);mesh(a,C,hide,s*.06,-.36,0,k||b?.23:.145,.65,.20);mesh(a,D,armor,s*.07,-.68,-.061,.22,.24,.21);for(let j=0;j<3;j++){const q=mesh(a,I,b?ice:horn,s*.08+j*.085-.09,-.835,-.08,.05,.112,.055);q.rotation.x=-.32}}
  for(const [leg,knee] of [[legL,kneeL],[legR,kneeR]]){mesh(leg,C,hide,0,-.205,0,.205,.47,.195);mesh(knee,C,armor,0,-.21,.012,.171,.48,.17);mesh(knee,D,armor,0,-.431,-.091,.214,.141,.251)}
  if(k){for(const s of [-1,1]){let last=[s*.22,.38,.01];for(let j=1;j<=8;j++){let a=(j/8)*2.25, next=[s*(.23+Math.sin(a)*.39),.38+(.9-Math.cos(a))*.35+j*.032,.02+j*.035];rod(neck,horn,last,next,.121-j*.012);last=next}for(let j=0;j<7;j++){const q=mesh(right,chainGeo,steel,.15,-j*.135,.13+(j*j)*.006);q.rotation.y=j%2?1.25:-.17}}
   for(let j=0;j<16;j++){let a=j*2.4;const q=mesh(spine,D,darkFur,Math.sin(a)*(.18+j%3*.108),.64-j*.018,.20+Math.abs(Math.cos(a))*.21,.172,.31,.17);q.rotation.x=-.74;q.rotation.z=Math.sin(a)*.69}rod(spine,armor,[0,-.15,.26],[0,-.44,.82],.10);rod(spine,armor,[0,-.44,.82],[.29,-.3,1.17],.071);
  }else if(b){for(const s of [-1,1]){const q=mesh(spine,D,armor,s*.71,.57,.26,.49,.83,.141);q.rotation.z=-s*.63;const w=mesh(spine,I,hide,s*1.05,.97,.33,.32,.65,.075);w.rotation.z=-s*.58;mesh(neck,I,ice,s*.233,.55,.033,.105,.26,.115)}mesh(spine,I,ice,0,.34,-.39,.14,.225,.07);rod(right,armor,[0,0,0],[0,-.74,0],.09);mesh(right,D,hide,0,-.69,0,.40,.31,.20);mesh(right,I,ice,0,-.92,0,.24,.19,.16)}else{for(const s of [-1,1]){const q=mesh(neck,I,hide,s*.373,.24,.037,.24,.085,.092);q.rotation.z=s*.25}rod(right,steel,[0,0,0],[0,-.48,0],.062)}
 }
 const shadow = mesh(scene, shadowGeo, shadowMat); shadow.rotation.x = -Math.PI / 2;
 return {root,body,hip,spine,neck,armL,armR,legL,legR,kneeL,kneeR,kit,packs,ward,shield,shadow,scale,angle:0};
}
export function pose(r,a,t,dt,active){const {root,body,hip,spine,neck,armL,armR,legL,legR,kneeL,kneeR,shadow}=r;root.visible=active;shadow.visible=active;if(!active)return;root.position.set(a.x,a.y||0,a.z);const d=Math.atan2(Math.sin(a.angle-r.angle),Math.cos(a.angle-r.angle));r.angle+=d*Math.min(1,dt*17);root.rotation.y=r.angle;shadow.position.set(a.x,.056,a.z);shadow.scale.set(1.84*r.scale,1.25*r.scale,1);
 const speed=a.speed||0,w=Math.sin(t*(speed>5?13:9)),q=Math.min(1,speed/4);let state='Idle';hip.position.y=1.03+(q?Math.abs(w)*.067*q:Math.sin(t*3)*.014);body.rotation.set(0,0,0);spine.rotation.set(speed>5?.17:.035,w*.09*q,0);neck.rotation.set(0,0,0);legL.rotation.x=w*.62*q;legR.rotation.x=-w*.62*q;kneeL.rotation.x=Math.max(0,-w)*.67*q;kneeR.rotation.x=Math.max(0,w)*.67*q;armL.rotation.set(-w*.43*q,0,-.14);armR.rotation.set(w*.38*q,0,.15);
 if(speed>.3)state=speed>5?'Run':'Walk';if(a.y>.07){state='Jump';legL.rotation.x=-.68;legR.rotation.x=.26;kneeL.rotation.x=.65;kneeR.rotation.x=.48;armL.rotation.x=-.81;armR.rotation.x=-.50}
 if(a.attack>0){let f=1-a.attack/(a.mode==='shoot'?.37:.43);if(a.mode==='shoot'){state='Shooting Attack';armR.rotation.x=-1.43+Math.sin(f*Math.PI)*.22;armL.rotation.x=-1.05;spine.rotation.y=-.23}else{state='Melee Attack';armR.rotation.x=-1.72*Math.sin(Math.PI*f)-.34;armR.rotation.z=.3+Math.sin(f*Math.PI)*1.11;spine.rotation.y=(f-.5)*1.54}}
 if(a.wind>0){const k=a.cast==='grab',n=a.cast==='nova';state=k?'Capture_Grab':n?'Frost_Nova_Cast':a.cast==='slash'?'Melee_Slash':'Melee_Cleave';armR.rotation.x=n?-2.7:-2.05;armL.rotation.x=k||n?-2.1:-.4;spine.rotation.x=k?.28:-.15;spine.rotation.y=!k&&!n?-.43:0}
 if(a.strike>0){armR.rotation.x=-.92;armL.rotation.x=-1.02;spine.rotation.x=.36;spine.rotation.y=.61}
 if(a.flinch>0){state=a.kind==='krampus'?'Stun_Flinch':'Take Damage';spine.rotation.x=-.24;spine.rotation.z=.16;neck.rotation.x=.27}
 if(a.dead>0||a.hp<=0){state='Die';body.rotation.z=Math.min(1.45,(a.deadAge||.01)*4.8);body.position.y=-Math.min(.67,(a.deadAge||0)*1.33)}else body.position.y=0;
 if(r.kit){r.kit.cross.visible=a.mode==='shoot';r.kit.sword.visible=a.mode!=='shoot';r.packs.forEach((o,i)=>o.visible=a.carry===i);r.ward.visible=a.ward>0;r.shield.visible=!!a.shield;r.shield.rotation.y=t*.86}
 a.animation=state;
}
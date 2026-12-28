import { BufferGeometry, Group, Mesh, MeshPhysicalMaterial, Shape, ShapeGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const MASCOT_DIMENSIONS = { head:1.05, eyeWidth:.18, eyeHeight:.25, eyeOffsetX:.15, mouthWidth:.36, mouthHeight:.1 } as const;
type Expression='neutral'|'happy'|'effort'|'surprised';
type Gaze={x:number;y:number};
const X=3.5,Y=-1.975,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const smooth=(a:number,b:number,s:number,d:number)=>a+(b-a)*(1-Math.exp(-s*d));

function makeMouth(e:Expression):ShapeGeometry{
 const s=new Shape();
 if(e==='effort'){
  const p=[[-.18,-.018],[-.135,.035],[-.09,-.018],[-.045,.035],[0,-.018],[.045,.035],[.09,-.018],[.135,.035],[.18,-.018],[.18,-.052],[.135,.001],[.09,-.052],[.045,.001],[0,-.052],[-.045,.001],[-.09,-.052],[-.135,.001],[-.18,-.052]];
  s.moveTo(p[0]![0]!,p[0]![1]!);for(let i=1;i<p.length;i++)s.lineTo(p[i]![0]!,p[i]![1]!);s.closePath();
 }else if(e==='happy'){s.moveTo(-.17,.025);s.quadraticCurveTo(0,-.13,.17,.025);s.lineTo(.17,-.025);s.quadraticCurveTo(0,-.19,-.17,-.025);s.closePath();}
 else if(e==='surprised')s.absellipse(0,-.015,.065,.09,0,Math.PI*2,false,0);
 else{s.moveTo(-.16,-.015);s.quadraticCurveTo(0,-.055,.16,-.015);s.lineTo(.16,-.055);s.quadraticCurveTo(0,-.095,-.16,-.055);s.closePath();}
 const g=new ShapeGeometry(s,12);g.computeVertexNormals();return g;
}

/** Conducta autónoma con prioridad: interacción, reacción al cubo e idle. */
export class Mascota{
 readonly root=new Group(); private readonly head=new Group();
 private readonly leftEye:Mesh;private readonly rightEye:Mesh;private readonly mouth:Mesh;
 private readonly geometries:BufferGeometry[]=[];private readonly materials:MeshPhysicalMaterial[]=[];
 private elapsed=0;private idleTimer=2.4;private idleActionTimer=0;private blinkTimer=2.6;private blink=0;private blinkPhase:'idle'|'close'|'open'='idle';
 private expression:Expression='neutral';private returnExpression:Expression='neutral';private expressionTimer=0;
 private gaze:Gaze={x:0,y:0};private gazeTarget:Gaze={x:0,y:0};private pointerGaze:Gaze|null=null;private attention=0;
 private tilt=0;private tiltTarget=0;private nod=0;private nodTarget=0;private bounce=0;private bounceTarget=0;private mouthReveal=1;private eyeHeight=1;private eyeHeightTarget=1;private eyeHeightHold=0;
 private reducedMotion=false;private disposed=false;
 constructor(){
  this.root.name='Mascota';this.root.position.set(X,Y,0);this.head.name='MascotaHead';this.root.add(this.head);
  const yellow=new MeshPhysicalMaterial({color:'#f5d52b',roughness:.48,metalness:0,clearcoat:.16,clearcoatRoughness:.42});
  const black=new MeshPhysicalMaterial({color:'#090909',roughness:.34,metalness:0,clearcoat:.08});this.materials.push(yellow,black);
  const hg=new RoundedBoxGeometry(1.05,1.05,1.05,5,.09);this.geometries.push(hg);
  const hm=new Mesh(hg,yellow);hm.name='MascotaHeadMesh';hm.castShadow=true;hm.receiveShadow=true;this.head.add(hm);
  const eg=new RoundedBoxGeometry(.18,.25,.035,4,.035);this.geometries.push(eg);
  this.leftEye=new Mesh(eg,black);this.leftEye.name='MascotaEyeLeft';this.leftEye.position.set(-.15,.12,.535);this.leftEye.castShadow=true;this.head.add(this.leftEye);
  this.rightEye=new Mesh(eg,black);this.rightEye.name='MascotaEyeRight';this.rightEye.position.set(.15,.12,.535);this.rightEye.castShadow=true;this.head.add(this.rightEye);
  this.mouth=new Mesh(makeMouth('neutral'),black);this.mouth.name='MascotaMouth';this.mouth.position.set(0,-.2,.536);this.head.add(this.mouth);this.geometries.push(this.mouth.geometry);
 }
 update(dt:number){
  if(this.disposed)return;const d=clamp(dt,0,.05);this.elapsed+=d;
  this.expressionTimer=Math.max(0,this.expressionTimer-d);if(!this.expressionTimer&&this.expression!==this.returnExpression)this.setExpression(this.returnExpression,0);
  this.attention=Math.max(0,this.attention-d);
  if(this.pointerGaze)this.gazeTarget=this.pointerGaze;
  else if(!this.attention){
   this.idleTimer-=d;
   if(this.idleActionTimer>0){this.idleActionTimer-=d;if(this.idleActionTimer<=0){this.gazeTarget={x:0,y:0};this.tiltTarget=0;this.nodTarget=0;this.bounceTarget=0;}}
   if(this.idleTimer<=0&&this.idleActionTimer<=0)this.chooseIdle();
  }
  this.gaze.x=smooth(this.gaze.x,this.gazeTarget.x,5.5,d);this.gaze.y=smooth(this.gaze.y,this.gazeTarget.y,5.5,d);
  this.tilt=smooth(this.tilt,this.tiltTarget,3.2,d);this.nod=smooth(this.nod,this.nodTarget,3.5,d);this.bounce=smooth(this.bounce,this.bounceTarget,2.8,d);
  if(!this.reducedMotion){this.root.position.y=Y+Math.sin(this.elapsed*1.15)*.018+Math.sin(this.elapsed*1.7)*.012+this.bounce;this.head.rotation.z=this.tilt+Math.sin(this.elapsed*.8)*.012;this.head.rotation.x=this.nod;}
  else{this.root.position.y=Y;this.head.rotation.set(this.nod,0,this.tilt);}
  this.leftEye.position.x=-.15+this.gaze.x*.045;this.rightEye.position.x=.15+this.gaze.x*.045;
  this.leftEye.position.y=.12+this.gaze.y*.035;this.rightEye.position.y=.12+this.gaze.y*.035;
  this.leftEye.rotation.y=this.rightEye.rotation.y=this.gaze.x*.12;this.leftEye.rotation.x=this.rightEye.rotation.x=-this.gaze.y*.1;
  this.updateBlink(d);
  if(this.eyeHeightHold>0)this.eyeHeightHold=Math.max(0,this.eyeHeightHold-d);else this.eyeHeightTarget=1;
  this.eyeHeight=smooth(this.eyeHeight,this.eyeHeightTarget,24,d);
  const sy=this.eyeHeight*(1-this.blink*.96);
  this.leftEye.scale.y=this.rightEye.scale.y=sy;
  this.mouthReveal=smooth(this.mouthReveal,1,12,d);this.mouth.scale.set(this.mouthReveal,this.mouthReveal,1);
 }
 private updateBlink(d:number){
  if(this.reducedMotion)return;this.blinkTimer-=d;
  if(this.blinkPhase==='idle'&&this.blinkTimer<=0)this.blinkPhase='close';
  else if(this.blinkPhase==='close'){this.blink=Math.min(1,this.blink+d/.075);if(this.blink>=1)this.blinkPhase='open';}
  else if(this.blinkPhase==='open'){this.blink=Math.max(0,this.blink-d/.09);if(!this.blink){this.blinkPhase='idle';this.blinkTimer=2.1+Math.random()*3.2;}}
 }
 private chooseIdle(){
  this.idleActionTimer=1.05+Math.random()*.75;
  this.idleTimer=this.idleActionTimer+1.2+Math.random()*1.4;
  switch(Math.floor(Math.random()*6)){
   case 0:this.gazeTarget={x:-.95,y:.35};this.tiltTarget=-.14;this.nodTarget=.025;break;
   case 1:this.gazeTarget={x:.95,y:.3};this.tiltTarget=.14;this.nodTarget=-.025;break;
   case 2:this.gazeTarget={x:0,y:-.9};this.nodTarget=.11;break;
   case 3:this.gazeTarget={x:.15,y:.05};this.tiltTarget=0;this.nodTarget=0;break;
   case 4:this.gazeTarget={x:-.35,y:-.2};this.tiltTarget=.16;this.bounceTarget=.055;break;
   default:this.gazeTarget={x:0,y:0};this.tiltTarget=0;this.nodTarget=0;this.bounceTarget=0;
  }
 }
 private setExpression(e:Expression,duration:number){
  if(this.disposed)return;if(e!==this.expression){this.expression=e;const g=makeMouth(e);this.mouth.geometry=g;this.geometries.push(g);this.mouthReveal=.72;}this.expressionTimer=duration;
 }
 reactToTap(){if(this.disposed)return;this.returnExpression=this.expression==='effort'?'neutral':this.expression;this.setExpression('effort',1.15);this.eyeHeightTarget=.08;this.eyeHeightHold=.18;this.attention=1.5;this.gazeTarget={x:0,y:0};this.tiltTarget=0;this.nodTarget=.04;this.bounceTarget=.035;}
 setPointerTarget(x:number,y:number){if(!this.disposed){this.pointerGaze={x:clamp(x,-1,1),y:clamp(y,-1,1)};this.attention=1.2;}}
 clearPointerTarget(){this.pointerGaze=null;}
 reactToCubeAction(kind:'turn'|'scramble'|'solved'='turn'){
  if(this.disposed)return;this.attention=kind==='scramble'?2.4:1.7;this.gazeTarget={x:-.65,y:-.1};this.tiltTarget=-.1;
  this.nodTarget=kind==='turn'?.065:.025;this.bounceTarget=kind==='solved'?.075:.045;
  this.returnExpression=kind==='solved'?this.expression:'neutral';
  this.setExpression(kind==='solved'?'happy':kind==='scramble'?'surprised':'effort',kind==='solved'?2.2:kind==='scramble'?.85:.42);this.idleTimer=4;
 }
 setReducedMotion(enabled:boolean){this.reducedMotion=enabled;if(enabled){this.blink=0;this.blinkPhase='idle';}}
 dispose(){if(this.disposed)return;this.disposed=true;this.root.removeFromParent();for(const g of this.geometries)g.dispose();for(const m of this.materials)m.dispose();}
}

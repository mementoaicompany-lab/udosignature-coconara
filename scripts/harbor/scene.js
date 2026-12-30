import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
async function make(){
const W=1440,H=810, S=new T.Scene(),cam=new T.OrthographicCamera(-8,8,4.5,-4.5,.1,100);
const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
R.setSize(W,H,false);R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
document.body.append(R.domElement);
const status=document.querySelector('output');
let seed=9024;const rnd=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
const PI=Math.PI, tau=PI*2,{sin,cos}=Math, ease=(v,a,b)=>{const p=Math.max(0,Math.min(1,(v-a)/(b-a)));return p*p*(3-2*p)};
const white=0xfffcf0,red=0xf64136,pink=0xf53a79,sand=0xffc269,yellow=0xffb326,blue=0x113359,glass=0x14638a,ink=0x19253a,leaf=0x67b333;
const mats=new Map(),geos=new Map();
const shade=c=>{if(typeof c==='object')return c;if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.72}));return mats.get(c)};
function add(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
function group(p,...q){return add(p,new T.Group(),...q)}
function mesh(p,g,c,...xyz){const o=add(p,new T.Mesh(g,shade(c)),...xyz);o.castShadow=o.receiveShadow=true;return o}
function box(p,c,x,y,z,w,h,d,r=0){
 let geo;if(r){const k=[w,h,d,r].join();if(!geos.has(k))geos.set(k,new RoundedBoxGeometry(w,h,d,2,r));geo=geos.get(k)}
 const o=mesh(p,geo||unit,c,x,y,z);if(!r)o.scale.set(w,h,d);return o
}
const unit=new T.BoxGeometry(),orb=new T.SphereGeometry(1,24,16),rock=new T.DodecahedronGeometry(1);
function ball(p,c,x,y,z,w,h=w,d=w,g=orb){let o=mesh(p,g,c,x,y,z);o.scale.set(w,h,d);return o}
function cyl(p,c,x,y,z,r,h,top=r){return mesh(p,new T.CylinderGeometry(top,r,h,28),c,x,y,z)}
function pole(p,c,x,y,z,x2,y2,z2,r=.025){
 let vec=new T.Vector3(x2-x,y2-y,z2-z),o=cyl(p,c,(x+x2)/2,(y+y2)/2,(z+z2)/2,r,vec.length());
 o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vec.normalize());return o
}
function sign(p,txt,c,b,x,y,z,w,h){
 const a=document.createElement('canvas');a.width=1024;a.height=256;
 let g=a.getContext('2d');g.fillStyle=b;g.fillRect(0,0,1024,256);g.font='188px Head';g.textAlign='center';g.textBaseline='middle';g.fillStyle=c;g.fillText(txt,512,135,954);
 const tex=new T.CanvasTexture(a);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
 const o=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}),x,y,z);o.castShadow=false;
}
function shadow(p,x,z,w,d,y=.011,opacity=.31){
 const el=document.createElement('canvas');el.width=el.height=128;const g=el.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64);
 grad.addColorStop(0,'rgba(0,40,80,1)');grad.addColorStop(.5,'rgba(0,40,80,.75)');grad.addColorStop(1,'rgba(0,40,80,0)');g.fillStyle=grad;g.fillRect(0,0,128,128);
 const o=mesh(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:new T.CanvasTexture(el),transparent:true,opacity,depthWrite:false}),x,y,z);
 o.rotation.x=-PI/2;o.castShadow=false;return o
}
function gradient(w,h,top,bottom){
 const g=new T.PlaneGeometry(w,h,1,1),colors=[];
 for(const c of [top,top,bottom,bottom])colors.push(...new T.Color(c).toArray());
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true}));
}
add(S,new T.HemisphereLight(0xfffeff,0xffdfce,1.93));
const sun=add(S,new T.DirectionalLight(0xffefd2,2.27));S.add(sun.target);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-11,right:11,bottom:-9,top:9,near:.05,far:55});sun.shadow.normalBias=.011;sun.shadow.bias=-.00024;
const bg=group(S);
add(bg,gradient(90,10,0x0090ff,0xdcfcff),0,.86,-17);
const sea=add(S,gradient(110,26,0x0175db,0x05f3ce),13,0,3.5);sea.rotation.x=-PI/2;
const waves=[],winds=[],birds=[],clouds=[];
function puff(p,x,y,z,r){
 const g=group(p,x,y,z);
 for(const [xx,yy,s] of [[0,0,1],[-.78,-.1,.65],[.81,-.19,.57],[-1.15,-.3,.5],[1.24,-.33,.36]])ball(g,white,xx,yy,0,s*1.2,s*.82,s*.73).castShadow=false;
 g.scale.setScalar(r);return g
}
for(let j=0;j<6;j++){let x=j*6-10;clouds.push([puff(bg,x,2.04+rnd()*.9,-11,.4+rnd()*.25),x])}
function mill(x,y,z){
 const h=1.49;
 cyl(bg,white,x,y+h/2,z,.07,h,.045);let g=group(bg,x,y+h,z+.08);
 for(let n=0;n<3;n++){let arm=group(g);arm.rotation.z=n*tau/3;ball(arm,white,0,.47,0,.05,.46,.03)}
 ball(g,red,0,0,.07,.115);winds.push(g)
}
for(let j=-3;j<15;j++){
 const x=j*2.75,z=-9+rnd()*.6,h=.4+rnd()*.64;
 ball(bg,0x4d9f69,x,-.25,z,3.2,h+.28,1.35,rock);ball(bg,0x82be51,x,.04,z+.5,2.3,h*.57,1.21,rock);
 if(j%3===0)mill(x,h-.36,z);
 for(let i=0;i<4;i++){
 const q=x+rnd()*2.8;
 ball(bg,0x39506a,q,0,-7.75,.5,.2,.31,rock);
 if(rnd()>.37){box(bg,white,q,.35,-7.26,.56,.526,.41);cyl(bg,rnd()>.4?0xec5b36:0x267da4,q,.7,-7.26,.49,.24,.1).scale.z=.71;box(bg,glass,q,.28,-7.048,.125,.247,.02)}
 }
}
for(let j=0;j<440;j++){
 const x=rnd()*53-10,z=rnd()*19-7.5,mat=new T.MeshBasicMaterial({color:rnd()>.6?0xf2ffff:0x30f4e3,transparent:true,opacity:.5});
 const o=mesh(S,unit,mat,x,.015,z);o.castShadow=false;o.scale.set(.13+rnd()*.78,.017,.07+rnd()*.063);waves.push([o,x,rnd()*tau]);
}
function beacon(x,z){
 const g=group(S,x,0,z);shadow(g,0,0,6,3);
 for(let j=0;j<15;j++)ball(g,j%2?0x334359:0x5a6267,3*rnd()-1.5,.12,rnd()*1.2-.55,.8,.2+rnd()*.5,.58,rock);
 for(let j=0;j<5;j++)cyl(g,j%2?red:white,0,.69+j*.44,0,.53-j*.044,.46,.486-j*.044);
 cyl(g,blue,0,2.91,0,.53,.17);cyl(g,0xffc034,0,3.3,0,.32,.72);
 for(let j=0;j<6;j++)cyl(g,ink,sin(j*tau/6)*.32,3.31,cos(j*tau/6)*.32,.027,.7);
 cyl(g,red,0,3.8,0,.58,.43,.06);ball(g,blue,0,4.04,0,.08);g.scale.setScalar(.72)
}
beacon(15,-4.6);
for(let j=0;j<3;j++){
 let b=group(S);
 let wings=[];for(let k of [-1,1]){const wing=group(b);ball(wing,white,k*.205,.08,0,.26,.05,.13).rotation.z=.34*k;ball(wing,white,k*.517,.09,0,.18,.042,.08).rotation.z=-k*.39;wings.push(wing)}
 ball(b,white,0,0,0,.092,.095,.23);ball(b,yellow,0,.01,.21,.05,.03,.06);
 b.scale.setScalar(.68-j*.12);birds.push([b,...wings])
}
const ferry=group(S);
function ring(p,x,y,z,r){
 const g=group(p,x,y,z);
 for(let j=0;j<8;j++){const q=mesh(g,new T.TorusGeometry(r,r*.29,12,12,PI/4+.002),j%2?white:red);q.rotation.z=j*PI/4}
}
function hull(y,h,b,t,c){
 const vs=[],is=[],N=48;
 for(const [s,k] of [[b,y],[t,y+h]])for(let j=0;j<N;j++){
 const a=j*tau/N,f=v=>Math.sign(v)*Math.pow(Math.abs(v),.54);
 vs.push(s*(3.25*f(cos(a))+.14),k,s*1.14*f(sin(a))*(1-.16*cos(a)))
 }
 for(let i=0;i<N;i++){let k=(i+1)%N;is.push(i,N+i,k,k,N+i,N+k);if(i>0&&i<N-1)is.push(N,N+i+1,N+i)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setIndex(is);g.computeVertexNormals();mesh(ferry,g,c)
}
hull(-.28,.65,.8,.91,blue);hull(.36,.18,.91,.945,red);hull(.53,.48,.945,1,white);hull(.995,.1,1,1.01,blue);hull(1.09,.06,.99,.99,sand);
for(let i=-2;i<=2;i++){
 if(i===0)continue;let x=i*.866;
 for(let s of [-1,1]){const q=cyl(ferry,blue,x,.765,s*(1.084-.061*x),.112,.15);q.rotation.x=PI/2}
}
box(ferry,white,-.09,1.63,0,4.66,1.16,1.74,.15);
for(let k of [-1,1]){
 for(let i=0;i<7;i++)box(ferry,glass,-1.97+i*.63,1.65,k*.85,.48,.62,.12,.058);
 for(let i=0;i<3;i++)box(ferry,glass,2.23,1.67,(i-1)*.5,.08,.56,.38,.04);
 for(let x of [-2.58,2.45])ring(ferry,x,1.35,k*.83,.285);
 for(let j=0;j<=10;j++)cyl(ferry,white,-2.49+j*.495,2.51,k*.83,.02,.41);
 pole(ferry,white,-2.48,2.71,k*.83,2.45,2.71,k*.83,.035)
}
box(ferry,0x158bb5,-.08,2.27,0,5.08,.17,2.03,.085);
box(ferry,white,1.03,2.81,0,1.83,1.05,1.39,.15);
for(let j=0;j<3;j++){
 box(ferry,glass,1.945,2.93,(j-1)*.407,.079,.44,.32,.035);
 box(ferry,glass,1.04+(j-1)*.536,2.93,.686,.439,.44,.082,.04)
}
box(ferry,red,1.04,3.38,0,2.03,.14,1.56,.07);
cyl(ferry,white,.89,3.73,.12,.048,.64);ball(ferry,yellow,.89,4.07,.12,.107);
cyl(ferry,red,-1.42,2.81,0,.465,1.1,.42);cyl(ferry,blue,-1.42,3.33,0,.465,.21);
ball(ferry,0xff8024,-.97,2.61,.44,.94,.216,.29);
for(let x of [-1.4,-.62])box(ferry,white,x,2.61,.49,.079,.46,.51,.036);
const flag=group(ferry,-2.45,3.28,0);cyl(ferry,white,-2.45,2.95,0,.029,1.22);
box(flag,red,-.36,0,0,.69,.44,.04,.02);
sign(ferry,'우 도','#133c6c','#fff9e8',.05,.785,1.155,1.25,.37);
const boatShade=shadow(S,0,0,8.8,4,.04,.58);
const wakes=[];
for(let i=0;i<88;i++){
 const a=rnd();let o=ball(S,i%4?white:0xb1f6fd,0,0,0,.1);o.castShadow=false;wakes.push([o,a,i%2?1:-1,rnd()])
}
function tree(p,x,z,s){
 const g=group(p,x,.9,z);g.scale.setScalar(s);cyl(g,0x87523e,0,.73,0,.103,1.43);ball(g,0x409840,0,1.63,0,.66,1.15,.67);ball(g,0x75c738,.18,1.46,.42,.45,.63,.43)
}
const walks=[];
function person(p,x,z,sailor=false,clothes=0xffa428){
 const g=group(p,x,.94,z),hair=0x432328,skin=0xffb386;
 const legs=[];
 for(const k of [-1,1]){
 let leg=group(g,.105*k,.39,0);cyl(leg,blue,0,-.164,0,.082,.34);box(leg,hair,0,-.33,.035,.18,.134,.33,.063);legs.push(leg)
 }
 const shirt=sailor?white:clothes;
 box(g,shirt,0,.58,0,.49,.53,.35,.16);
 if(sailor)box(g,blue,0,.645,.175,.07,.33,.06,.02);
 else box(g,pink,0,.61,-.22,.438,.48,.22,.105);
 let arm=group(g,.23,.73,.015);pole(arm,skin,0,0,0,.29,0,.05,.08);ball(arm,skin,.29,0,.05,.097);
 pole(g,skin,-.23,.72,0,-.306,.46,.09,.085);ball(g,skin,-.31,.455,.09,.087);
 ball(g,hair,0,1.07,-.045,.368,.38,.355);ball(g,skin,0,1.073,.05,.346,.33,.337);
 for(let k of [-1,1]){
 ball(g,ink,k*.127,1.054,.37,.029,.045,.024);ball(g,0xff7a68,k*.201,.995,.308,.052,.033,.033);
 }
 const smile=mesh(g,new T.TorusGeometry(.066,.011,9,12,2.22),hair,0,1.015,.384);smile.rotation.z=-PI/2-1.11;
 if(sailor){
 cyl(g,white,0,1.4,0,.363,.245,.402);cyl(g,blue,0,1.29,.054,.395,.083);
 ball(g,yellow,0,1.407,.39,.062)
 }else{
 ball(g,yellow,0,1.361,0,.393,.27,.39);cyl(g,red,0,1.354,0,.396,.105);
 cyl(g,yellow,0,1.268,0,.537,.095)
 }
 if(!sailor&&x>0){box(arm,white,.312,.091,.12,.268,.18,.042,.016);box(arm,red,.403,.091,.148,.046,.172,.021)}
 walks.push({g,arm,legs,sailor,x});return g
}
function port(x,arrive){
 const p=group(S,x,0,2.46);shadow(p,0,0,14,9);
 box(p,0x97634c,0,.16,0,10.7,1.25,5.89,.11);
 box(p,sand,0,.79,0,11,.29,6,.12);
 for(let i=0;i<21;i++)box(p,i%2?0xf9cf8d:0xffdc9b,i*.52-5.2,.93,0,.513,.035,5.91,.014);
 for(let j=0;j<7;j++){
 let x=j*1.63-4.9;cyl(p,0x5a372f,x,.47,2.98,.159,1.44);cyl(p,white,x,1.07,2.98,.166,.13);
 if(j<6&&j%2)ring(p,x+.8,.421,3.05,.316)
 }
 const a=arrive?-1.12:1.45;
 const h=group(p,a,.94,-.5);
 const col=arrive?pink:0x02769d;
 box(h,arrive?0xffedce:0xffdf97,0,1.14,0,4.05,2.27,2.61,.13);
 box(h,white,0,1.01,1.304,3.5,1.76,.09,.045);
 box(h,glass,0,1.04,1.375,3.2,1.419,.056,.027);
 if(!arrive){
 const clerk=person(h,-.6,1.647,true);clerk.position.y=.211;clerk.position.z=1.58;clerk.rotation.y=.3;
 h.children[2].scale.x=.55;h.children[2].position.x=.82;
 box(h,blue,-.78,1.05,1.375,1.54,1.42,.056);
 box(h,blue,0,.646,1.675,3.76,.14,.61,.066);box(h,0xffd470,0,.23,1.733,3.68,.696,.29);
 }
 for(let k=-1;k<=1;k+=2)box(h,white,k*.954,1.066,1.41,.118,1.59,.121);
 box(h,col,0,2.31,0,4.56,.32,3.12,.14);
 for(let j=-6;j<=6;j++){
 const awn=group(h,j*.347,2.11,1.648);awn.rotation.x=.425;
 box(awn,j%2?white:col,0,0,0,.355,.134,.842,.054);
 ball(awn,j%2?white:col,0,0,.375,.181,.126,.153)
 }
 box(h,white,0,2.812,.46,3.81,1.086,.32,.15);
 box(h,col,0,2.812,.585,3.65,.946,.23,.1);
 sign(h,arrive?'코코나라':'성산항 매표소','#fff',arrive?'#ee316b':'#087398',0,2.812,.713,3.334,.856);
 tree(p,a-2.84,-.74,1.2);tree(p,a+2.645,-1.35,1.03);
 if(arrive){
 for(let j=0;j<2;j++){
 let g=group(p,a+1.23+j*1.4,.93,1.74);g.rotation.y=-.41;
 for(let k of [-1,1]){cyl(g,ink,k*.543,.247,0,.247,.237).rotation.x=PI/2;cyl(g,white,k*.543,.247,.126,.128,.072).rotation.x=PI/2}
 box(g,pink,0,.394,0,1.6,.244,.367,.11);box(g,blue,-.293,.594,0,.817,.222,.426,.099);
 box(g,pink,.465,.712,0,.315,.73,.45,.127).rotation.z=.21;pole(g,blue,.362,1.05,-.38,.362,1.05,.38,.045);ball(g,white,.57,.925,0,.094)
 }
 }else{
 person(p,3.95,1.71,true).rotation.y=-.61;person(p,2.65,2.125).rotation.y=.89
 }
 return p
}
await document.fonts.load('188px Head');
const start=port(-6,false),finish=port(32,true);
const visitor=person(finish,-4.98,1.727);visitor.rotation.y=1.03;
const wipe=group(S);
puff(wipe,0,0,0,8.8);puff(wipe,1,3.6,.84,7.8);
function frame(t){
 const fade=t-15.28;if(fade>=0)t=fade-.72;
 const move=ease(t,6.98,12.98),speed=4*move*(1-move),q=ease(t,12,15.2);
 const x=2.99+20.2*move;
 const check=ease(t,2.3,4.87)-ease(t,6.85,8.98);
 const track=-.92+1.26*ease(t,0,5.9)-2.35*check+2.65*ease(t,6.38,8.86)+20.2*move+6.09*ease(t,11.28,14.06);
 const middle=1.946+speed*.1+.27*check;
 cam.zoom=1.012+.54*check+.182*sin(PI*move)+.03*cos(t*PI/4);cam.updateProjectionMatrix();
 cam.position.set(track+.05,8.28,30);cam.lookAt(track,middle,0);
 sun.target.position.set(track,0,0);sun.position.set(track-6,11,6);
 bg.position.x=track*.68;
 ferry.position.set(x,.033+.054*sin(3.14*t),2.21+.49*sin(PI*move));
 ferry.rotation.set(.04*sin(t*tau/4),-.398+.31*speed,.021*sin(t*tau/3.2)+speed*.037);
 flag.rotation.y=sin(t*11)*.454;
 boatShade.position.x=x;boatShade.position.z=ferry.position.z;
 for(const [o,u,s,r] of wakes){
 let b=(u+t*.25)%1;
 o.position.set(x+2.86-(6.2+speed*3.6)*b,.059+.04*sin(r*55+t*7)+.046*speed,2.21+.49*sin(PI*move)+s*(.78+sin(PI*b)*.382+.27*r+speed*1.27*b)+(.33-.31*speed)*(2.86-6*b));
 let size=(.066+.095*r)*(.36+speed)*sin(PI*b)**.42;o.scale.set(size*2.17,size*.6,size)
 }
 for(const [o,x,seed] of waves){let a=seed+t*PI/2;o.position.x=x+sin(a)*.29;o.material.opacity=.12+.49*(.5+.5*cos(a));}
 for(const [o,x] of clouds)o.position.x=x+.34*cos(t*PI/8);
 winds.forEach((o,j)=>o.rotation.z=t*tau/8+j);
 birds.forEach(([o,a,b],j)=>{
 o.position.set(track+2+j*1.37+.67*cos(t*.785+j),3.97+j*.48+.17*sin(t*1.57+j),-4.31);
 a.rotation.z=.494*cos(5.496*t+j);b.rotation.z=-a.rotation.z
 });
 for(const {arm,legs,g,sailor,x} of walks){
 const walking=g===visitor;
 arm.rotation.z=sailor?.72+.45*sin(t*5):walking?-.75+.37*sin(t*9):-.14+.45*sin(t*3.14);
 g.rotation.z=.038*sin(t*PI/2+x);
 if(walking){
 const a=Math.min(1,Math.max(0,(t-11.94)/2.97));
 g.position.x=x+a*2.96;g.position.y=.952+.067*Math.abs(sin(a*PI*6));legs[0].rotation.x=.595*sin(6*PI*a);legs[1].rotation.x=-legs[0].rotation.x;
 g.rotation.y=1.02-.93*ease(t,14.73,15.32)
 }
 }
 wipe.visible=fade>=-.72;
 wipe.scale.setScalar(.96);wipe.position.set(track-21*fade*1.56,5.23,15.3);
 R.render(S,cam);
}
async function run(){
 await document.fonts.load('188px Head');
 const b=document.querySelectorAll('button');for(let el of b)if(el.dataset.t)el.onclick=()=>frame(+el.dataset.t);
 frame(1);status.textContent='미리보기';
 document.querySelector('#record').onclick=async()=>{
 for(let el of b)el.disabled=true;
 const fps=120,total=fps*16;
 for(let i=0;i<total;i++){
 frame(i/fps);
 const blob=await new Promise(ok=>R.domElement.toBlob(ok,'image/jpeg',.977));
 const res=await fetch('/'+String(i).padStart(4,'0'),{method:'POST',body:blob});if(!res.ok)throw Error(res.status);status.textContent=(i+1)+' / '+total;
 }
 for(let el of b)el.disabled=false
 }
}
run()
}
make();

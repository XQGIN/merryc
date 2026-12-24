import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const PI = Math.PI, TAU = 2 * PI, H = 10.6, R = 4.2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
const cubic = x => (x = clamp(x), x < .5 ? 4*x*x*x : 1 - (-2*x+2)**3/2);
const back = x => (x = clamp(x)-1, 1 + 2.70158*x*x*x + 1.70158*x*x);
const surface = y => R*(1-clamp((y-.3)/(H-.3)))*.97+.1;
const wave = t => t < 5.85 ? -1 : t >= 8.4 ? 99 : -.4+cubic((t-5.85)/2.55)*(H+1.4);

function mulberry32(seed) {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function ribbon(u) {
  const y = .4+10.2*u, a = TAU*4.5*u+.4;
  const r = 1.2*surface(y)+.45+.15*(.5+.5*Math.sin(14*PI*u));
  return [Math.cos(a)*r,y,Math.sin(a)*r*.88];
}

const css = `
:host{display:block;min-width:0}
*{box-sizing:border-box}
.stage{position:relative;width:100%;min-width:0;overflow:hidden;isolation:isolate;
 background:#02040b;color:#edf7ff;font:14px/1.5 system-ui,sans-serif}
canvas{display:block;width:100%;height:100%;touch-action:none}
button{font:inherit;color:inherit;cursor:pointer}
button:focus-visible,canvas:focus-visible{outline:2px solid #afe9ff;outline-offset:-3px}
button{background:#17243bc7;border:1px solid #b4d7ff38;border-radius:99px;padding:7px 12px}
button:hover{background:#314661}
.tools{position:absolute;right:0;bottom:0;padding:20px 12px 10px;max-width:100%;
 display:flex;justify-content:flex-end;flex-wrap:wrap;gap:5px;opacity:0;transition:opacity .2s}
.tools:hover,.tools:focus-within{opacity:1}
.tools button,.card{backdrop-filter:blur(16px)}
.card{position:absolute;z-index:3;top:clamp(12px,4%,42px);left:50%;width:min(360px,calc(100% - 28px));
 transform:translateX(-50%);padding:17px 19px;border-radius:18px;
 background:linear-gradient(130deg,#102134ec,#0a1426d9);
 border:1px solid #a3cfdb66;box-shadow:0 12px 44px #0005,0 0 30px #8df9d00c}
.label{color:#e5c899;font:10px/1.4 system-ui;letter-spacing:.25em}
h2{font:500 21px/1.4 Georgia,serif;letter-spacing:.08em;margin:6px 0}
.wish{margin:6px 0 13px;color:#e0ecf4;line-height:1.8}
.actions{display:flex;gap:7px}.actions button{padding:4px 11px;font-size:12px}
.close{position:absolute;right:9px;top:9px;border:0;background:none;font-size:18px}
.status{position:absolute;left:12px;bottom:52px;background:#0a1527eb;
 border-radius:8px;padding:5px 10px;max-width:calc(100% - 24px);pointer-events:none}
.status:empty,[hidden]{display:none!important}
.script{position:absolute;bottom:1.6%;left:50%;transform:translateX(-50%);
 font:italic clamp(19px,3vw,46px)/1.2 Georgia,serif;white-space:nowrap;color:#fff9ec;
 text-shadow:0 0 5px #acdfff,0 0 17px #7ab6ff;pointer-events:none}
pre{position:absolute;top:0;bottom:0;left:0;margin:0;width:50%;padding:18px 9px;
 overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere;color:#9fe6d8;
 background:linear-gradient(90deg,#07101ae8,transparent);font:12px/1.7 monospace;pointer-events:none}
@media(hover:none){.tools{opacity:1;padding-top:6px}.script{bottom:55px}}
@media(max-width:480px){.tools button{font-size:12px;padding:5px 8px}.card{padding:12px 16px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;

function treeGeometry(n) {
  const rand = mulberry32(1225);
  const gauss = () => Math.sqrt(-2*Math.log(Math.max(1e-8,rand())))*Math.cos(TAU*rand());
  const home=new Float32Array(n*3), burst=new Float32Array(n*3),
    cloud=new Float32Array(n*3), color=new Float32Array(n*3), rnd=new Float32Array(n*4);
  const branches=[];
  let sum=0;
  for(let t=0;t<9;t++){
    const f=t/8,m=7+2*t;
    for(let j=0;j<m;j++){
      const a=j*TAU/m+(rand()-.5)*.55+t*.61;
      const y=.7+f*(H-2)+(rand()-.5)*.42;
      const l=R*(1-.92*f)**1.08*(.8+.32*rand());
      const lift=.2+.1*rand(),curl=(rand()-.5)*.35;
      const spine=[];
      for(let k=0;k<=12;k++){
        const s=k/12,b=a+curl*s*s;
        spine.push([s*l*Math.cos(b),y+l*(lift*s-.28*s*s),s*l*Math.sin(b)]);
      }
      sum+=l;branches.push({a,curl,l,spine,end:sum});
    }
  }
  for(let i=0;i<n;i++){
    let x,y,z,s=rand(),p=rand(),a=TAU*rand();
    if(p<.035){
      const r=.16*Math.sqrt(rand()); x=r*Math.cos(a);z=r*Math.sin(a);y=.18+rand()*(H-.38);
    }else if(p<.06){
      y=H-.95*rand();const r=.22*(H-y)*rand();x=r*Math.cos(a);z=r*Math.sin(a);
    }else if(p<.085){
      const r=R*(.55+.5*rand());x=r*Math.cos(a);z=r*Math.sin(a);y=.06+.45*rand();
    }else{
      const v=rand()*sum;
      let lo=0,hi=branches.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(branches[mid].end<v)lo=mid+1;else hi=mid;}
      const b=branches[lo];s=Math.sqrt(rand());
      const u=s*12,k=Math.min(11,Math.floor(u)),q=u-k,A=b.spine[k],B=b.spine[k+1];
      x=A[0]+(B[0]-A[0])*q;y=A[1]+(B[1]-A[1])*q;z=A[2]+(B[2]-A[2])*q;
      a=b.a+b.curl*s*s;
      const w=(.10+.36*Math.sin(PI*Math.min(1,.95*s+.05)))*(.45+.55*b.l/R);
      if(rand()<.62){
        const l=1.5*w*rand()**.75,side=rand()<.5?-1:1;
        x+=l*(.55*Math.cos(a)-side*Math.sin(a));
        z+=l*(.55*Math.sin(a)+side*Math.cos(a));y-=.32*l;
      }else{x+=gauss()*.35*w;z+=gauss()*.35*w;y+=gauss()*.22*w;}
    }
    home.set([x,y,z],3*i);
    const tip=s>.86&&rand()<.03, v=(.32+.68*s**1.2)*(.85+.3*rand())*(tip?1.6:1);
    const A=s<.6?[.10,.20,.48]:[.62,.78,1],B=s<.6?[.62,.78,1]:[.92,.97,1];
    const k=s<.6?s/.6:(s-.6)/.4;
    for(let j=0;j<3;j++)color[3*i+j]=(A[j]+(B[j]-A[j])*k)*v;
    p=rand();let r,bh,group;
    a=TAU*rand();
    if(p<.18){group=2;r=7.6+.14*gauss();bh=9.8+.12*gauss();}
    else if(p<.25){group=1;r=.15+.6*rand();bh=1.4+9.4*rand();}
    else{
      group=0;r=.35+rand()**.85*9.6;
      if(rand()>.18)a=(rand()<.5?0:PI)+Math.log(r/.35)/.33+gauss()*.15;
      bh=.9+gauss()*.18;
    }
    burst.set([r*Math.cos(a),bh,r*Math.sin(a)],3*i);
    r=5.6*rand()**.9;a=rand()*TAU+r*.6;
    cloud.set([r*Math.cos(a),1.6+gauss()*.22,.55*r*Math.sin(a)],3*i);
    rnd.set([(.6+.8*rand())*(tip?2.2:1),rand()*TAU,.8+2.6*rand(),group],4*i);
  }
  const g=new THREE.BufferGeometry();
  for(const [name,data,size] of [["position",home,3],["aBurst",burst,3],["aCloud",cloud,3],
    ["aColor",color,3],["aRnd",rnd,4]])g.setAttribute(name,new THREE.BufferAttribute(data,size));
  return g;
}

const common=`
float sat(float x){return clamp(x,0.,1.);}
float ease(float x){x=sat(x);return x<.5?4.*x*x*x:1.-pow(-2.*x+2.,3.)*.5;}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float front(float t){return t>=8.4?99.:-.4+ease((t-5.85)/2.55)*12.;}
`;
const pointVertex=`
uniform float uT,uPx,uGain;
attribute vec3 aColor;
attribute vec4 aRnd;
#ifdef TREE
attribute vec3 aBurst,aCloud;
#endif
varying vec3 col;varying float alpha;
${common}
void main(){
 float t=uT,sz=.04*aRnd.x;vec3 p=position;alpha=1.;col=aColor;
 #ifdef TREE
 float r=length(aBurst.xz),grp=aRnd.w;
 vec3 apex=vec3(0,10.6,0),b=aBurst,c=aCloud;
 b.xz=turn((t-3.2)*(grp<.5?1.9/(.7+r*.22):grp<1.5?.8:.35))*b.xz;
 c.xz=turn((t-4.3)*.46)*c.xz;
 float delay=(grp<.5?sat(r/9.6)*.18:grp<1.5?.07:.03)+aRnd.y*.00955;
 float k=sat((t-3.2-delay)/.8),e=(1.-exp2(-9.*k))/(1.-exp2(-9.));
 float fade=smoothstep(3.85,4.65,t);
 if(grp>1.5){b.xz*=1.+.35*fade;b.y+=1.2*fade;}
 p=mix(apex+normalize(b-apex)*.12,b,e);
 p.xz=turn((1.-e)*(grp<.5?1.5:.6))*p.xz;
 alpha=smoothstep(0.,.12,k);float light=mix(1.8,.75,e);
 float collapse=ease((t-4.3)/.65);
 p=mix(p,c,collapse);light=mix(light,.3,collapse);
 float h=sat(position.y/10.6),rise=ease((t-4.95-h*.42)/.63);
 if(t>=4.95){
 float a=atan(c.z+1e-5,c.x+1e-5),bAng=atan(position.z+1e-5,position.x+1e-5);
 float angle=a+(mod(bAng-a+3.141593,6.283185)-3.141593+6.283185)*rise;
 float radius=mix(length(c.xz),length(position.xz),rise)+.6*sin(3.141593*rise);
 p=vec3(cos(angle)*radius,mix(c.y,position.y,rise),sin(angle)*radius);
 }
 if(grp>1.5)alpha*=1.-fade*(1.-rise);
 if(grp>.5)sz*=mix(2.3,1.,smoothstep(4.4,5.5,t));
 float w=front(t),d=(position.y-w)/.45;
 light=mix(light,.5+.5*sat((w-position.y)/.9)+.9*exp(-d*d),rise);
 p.x+=rise*.012*h*sin(t*.85+position.y);
 col*=light*(.78+.22*sin(t*aRnd.z+aRnd.y))+
 rise*.65*step(1.4,aRnd.x)*pow(max(0.,sin(t+aRnd.y)),30.);
 alpha*=uGain;
 #endif
 #ifdef RIBBON
 float k=sat((t-.6)/2.25),head=k<.5?2.*k*k:1.-2.*(1.-k)*(1.-k);
 float u=aRnd.w;
 alpha=(1.-smoothstep(0.,.012,u-head))*(1.-smoothstep(3.2,3.95,t))*smoothstep(.59,.64,t);
 alpha=max(alpha,smoothstep(0.,.5,front(t)-p.y));
 col*=.8+1.7*exp(-100.*abs(u-head));sz=.032;
 #endif
 #ifdef LAMP
 alpha=smoothstep(0.,.55,front(t)-p.y);
 col*=1.65+.48*sin(t*aRnd.z+aRnd.y);sz=.085;
 #endif
 #ifdef SNOW
 p.y=mod(position.y-t*(.42+.18*aRnd.z),32.);
 p.x=mod(p.x+45.+t*.15,90.)-45.+.18*sin(t*.45+aRnd.y);
 p.z=mod(p.z+50.+t*.05,80.)-50.;
 alpha=.46*(aRnd.w<.5?1.:smoothstep(8.4,9.3,t));
 sz=.022+.029*aRnd.x;
 #endif
 vec4 world=modelMatrix*vec4(p,1.);
 #ifdef MIRROR
 world.y=-world.y;world.x+=sin(world.y*2.3+t*1.3)*.03;
 alpha*=.55*exp(min(0.,world.y)*.10);
 #endif
 vec4 mv=viewMatrix*world;float px=sz*uPx/max(.05,-mv.z);
 gl_PointSize=max(1.8,px);alpha*=min(1.,px*px/3.24);
 #ifdef SNOW
 float blur=min(56.,4.5*max(0.,length(cameraPosition-vec3(0,5.6,0))/max(.4,-mv.z)-1.));
 gl_PointSize=min(56.,gl_PointSize+blur);alpha/=1.+.15*blur;
 #endif
 gl_Position=projectionMatrix*mv;
}`;
const pointFragment=`
varying vec3 col;varying float alpha;
void main(){
 vec2 q=2.*gl_PointCoord-1.;float d=dot(q,q);
 if(d>1.||alpha<.0001)discard;
 float g=exp(-d*6.)*.6+exp(-d*22.)*.85;
 gl_FragColor=vec4(col,alpha*g*(1.-smoothstep(.75,1.,d)));
}`;

const skyFunctions=`
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec3 aurora(vec3 d,float t,int layers){
 float phi=atan(d.x+1e-6,-d.z+1e-6),hz=length(d.xz)/max(.06,d.y+.35);
 vec2 ring=vec2(cos(phi),sin(phi));
 float r=1.72+.30*sin(2.*phi+.045*t)+.16*sin(5.*phi-.032*t+1.3)
 +.07*sin(11.*phi+.08*t)+(noise2(ring*4.)-.5)*.45;
 vec2 v=vec2(cos(phi+.012*t),sin(phi+.012*t));
 float pillar=.52*noise2(v*36.)+.32*noise2(v*92.)+.16*noise2(v*210.);
 float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 col=vec3(0);
 for(int i=0;i<22;i++){
 if(i>=layers)break;
 float k=(float(i)+jitter)/float(layers),L=hz*(1.+k),s=L-r;
 float s2=L-(2.5+.25*sin(3.*phi-.04*t));
 float band=(exp(-s*s/.009)+.5*exp(-s2*s2/.009)*smoothstep(-.7,.5,sin(2.*phi)))*(.42+.8*pillar);
 vec3 c=mix(vec3(.10,.85,.62),vec3(.45,.35,.95),k);
 c+=vec3(.45,.015,.21)*exp(-k*44.);
 col+=c*(smoothstep(.55,.95,band)+.2*band)*pow(1.-k,1.5);
 }
 return col*(3.4/float(layers))*(.62+.38*sin(5.*phi-.5*t)*sin(2.*phi+.21*t))
 *(.28+.72*smoothstep(4.,9.5,t));
}
vec3 night(vec3 d){return mix(vec3(.007,.018,.058),vec3(.0016,.0034,.0105),smoothstep(0.,.8,d.y));}
`;
const skyVS=`varying vec3 dir;void main(){dir=position;
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyFS=`uniform float uT;varying vec3 dir;${skyFunctions}
float stars(vec2 uv,float n,float threshold){
 vec2 p=uv*n,i=floor(p),q=fract(p)-vec2(.22+.56*hash(i+3.),.22+.56*hash(i+8.));
 float h=hash(i);float width=max(.04,min(.24,fwidth(p.x)*.8));
 return step(threshold,h)*exp(-dot(q,q)/(width*width))*(.8+.2*sin(uT*.63+h*48.));}
void main(){vec3 d=normalize(dir);vec2 uv=vec2(atan(d.x,-d.z)/6.283185,asin(d.y)/3.14159);
 float mw=exp(-24.*abs(dot(d,normalize(vec3(.55,.32,.77)))));
 float dust=noise2(d.xz*22.)*noise2(d.xy*63.);
 vec3 c=night(d)+aurora(d,uT,22)+mw*dust*vec3(.105,.13,.24);
 c+=stars(uv,230.,.964-.055*mw)*vec3(.7,.85,1.)+stars(uv,120.,.982)*vec3(1.,.86,.72);
 c+=vec3(.008,.024,.025)*exp(-10.*abs(d.y-.04))*noise2(22.*d.xz+uT*.014);
 gl_FragColor=vec4(c,1.);}`;
const waterVS=`varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);
wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const waterFS=`varying vec3 wp;uniform float uT;${skyFunctions}
float heightAt(vec2 p){
 float t=uT,r=length(p);
 return (.041*sin(p.x*1.72+t)+.031*sin(dot(p,vec2(.74,1.32))-t*.8)
 +.021*sin(p.y*3.2+t*.66)+.013*sin(dot(p,vec2(3.3,-1.7))+t*.9)
 +.06*noise2(p*.85+t*.08)+.04*sin(3.*r-t*1.4)*exp(-r*.15))
 *mix(1.,.12,smoothstep(10.,45.,r));}
void main(){
 vec2 p=wp.xz;float dist=length(wp-cameraPosition),e=.08+dist*.01,h=heightAt(p);
 vec3 n=normalize(vec3(h-heightAt(p+vec2(e,0)),e,h-heightAt(p+vec2(0,e))));
 vec3 v=normalize(cameraPosition-wp),d=reflect(-v,n);d.y=abs(d.y);
 float f=.09+.91*pow(1.-max(0.,dot(v,n)),4.);
 vec3 c=mix(vec3(.005,.029,.039),night(d)+2.2*aurora(d,uT,12),.32+.68*f);
 c+=vec3(.034,.095,.087)*pow(max(0.,sin(50.*h+p.x*.5)),12.)*exp(-dist*.06);
 c+=vec3(.065,.11,.18)*exp(-.24*length(p))*smoothstep(5.85,8.4,uT);
 gl_FragColor=vec4(mix(c,vec3(.012,.024,.055),smoothstep(35.,140.,dist)),mix(.55,.95,smoothstep(8.,65.,dist)));
}`;

function paperCanvas(style,rand,doc){
  const canvas=doc.createElement("canvas");canvas.width=canvas.height=256;
  const c=canvas.getContext("2d");
  c.fillStyle=["#8d1c35","#23476e","#b9c9d9","#105445","#cbb38b"][style];
  c.fillRect(0,0,256,256);
  c.strokeStyle=c.fillStyle=["#efc474","#f5f7ed","#466383","#dfbd76","#82684d"][style];
  if(style===0){
    for(let i=-256;i<512;i+=32){c.lineWidth=5;c.beginPath();c.moveTo(i,0);c.lineTo(i+256,256);c.stroke();}
  }else if(style===4){
    for(let i=0;i<256;i+=32){c.fillRect(i,0,2,256);c.fillRect(0,i,256,2);}
  }else for(let y=16;y<256;y+=32)for(let x=16;x<256;x+=32){
    c.beginPath();
    if(style===2){
      for(let j=0;j<10;j++){
        const a=j*PI/5-PI/2,r=j%2?2:5;
        if(!j)c.moveTo(x+r*Math.cos(a),y+r*Math.sin(a));else c.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));
      }
      c.closePath();
    }else c.arc(x,y,2+rand()*1.6,0,TAU);
    c.fill();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function starGeometry(radius){
  const xyz=[],bary=[],kind=[],edge=[],front=[],rear=[],d=.36*radius;
  for(let i=0;i<10;i++){
    const a=PI/2+i*PI/5,r=i%2?.43*radius:radius,b=i%2?.8:.84;
    const x=Math.cos(a)*r,y=Math.sin(a)*r;
    edge.push([x,y,0]);front.push([x*b,y*b,.24*d]);rear.push([x*b,y*b,-.24*d]);
  }
  function tri(a,b,c,k){xyz.push(...a,...b,...c);bary.push(1,0,0,0,1,0,0,0,1);kind.push(k,k,k);}
  for(let i=0;i<10;i++){
    const j=(i+1)%10;
    tri([0,0,d],front[i],front[j],1);tri(front[i],edge[i],edge[j],0);tri(front[i],edge[j],front[j],0);
    tri([0,0,-d],rear[j],rear[i],1);tri(rear[i],edge[j],edge[i],0);tri(rear[i],rear[j],edge[j],0);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute("aBary",new THREE.Float32BufferAttribute(bary,3));
  g.setAttribute("aKind",new THREE.Float32BufferAttribute(kind,1));g.computeVertexNormals();return g;
}
function createCelebrationFX(scene, camera, clock, pixels) {
  const rng = mulberry32(241225);
  const gaussian = () =>
    Math.sqrt(-2 * Math.log(Math.max(1e-8, rng()))) * Math.cos(TAU * rng());

  const SLOT_COUNT = 12;
  const SPARK_COUNT = 600;
  const SAMPLES = 11;
  const ROCKET_POINTS = 30;

  const fxGroup = new THREE.Group();
  fxGroup.name = "Winter celebration";
  scene.add(fxGroup);

  const centers = Array.from({ length: SLOT_COUNT }, () => new THREE.Vector3());
  const colorA = Array.from({ length: SLOT_COUNT }, () => new THREE.Vector3());
  const colorB = Array.from({ length: SLOT_COUNT }, () => new THREE.Vector3());

  // x: 爆炸时间；y: 空间尺度；z: 垂柳类型；w: 槽是否有效。
  const params = Array.from(
    { length: SLOT_COUNT },
    () => new THREE.Vector4(-1000, 1, 0, 0)
  );

  const baseUniforms = {
    uT: clock,
    uPx: pixels,
    uCenter: { value: centers },
    uColorA: { value: colorA },
    uColorB: { value: colorB },
    uParams: { value: params }
  };

  const shaderHeader = `
    uniform float uT;
    uniform float uPx;
    varying vec3 vColor;
    varying float vAlpha;

    float saturate1(float x) {
      return clamp(x, 0.0, 1.0);
    }

    float easeOut3(float x) {
      x = saturate1(x);
      return 1.0 - pow(1.0 - x, 3.0);
    }

    void outputPoint(vec3 p, float worldSize) {
      #ifdef MIRROR
        p.y = -p.y;
        p.x += sin(p.y * 2.3 + uT * 1.3) * 0.03;
        vAlpha *= 0.55 * exp(min(p.y, 0.0) * 0.10);
      #endif

      vec4 mv = viewMatrix * vec4(p, 1.0);
      float rawPx = worldSize * uPx / max(0.05, -mv.z);

      gl_PointSize = clamp(rawPx, 1.8, 64.0);
      vAlpha *= min(1.0, rawPx * rawPx / 3.24);

      gl_Position = projectionMatrix * mv;

      if (vAlpha < 0.0001 || mv.z > -0.05) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 1.0;
      }
    }
  `;

  const fragmentShader = `
    varying vec3 vColor;
    varying float vAlpha;

    void main() {
      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float d2 = dot(p, p);
      if (d2 > 1.0) discard;

      float g = exp(-6.0 * d2) * 0.60
              + exp(-22.0 * d2) * 0.85;

      float edge = 1.0 - smoothstep(0.76, 1.0, d2);
      gl_FragColor = vec4(vColor, vAlpha * g * edge);
    }
  `;

  function attr(geometry, name, array, size) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
  }

  function addPointPair(geometry, vertexShader, name, order) {
    const objects = [];

    for (let mirror = 0; mirror <= 1; mirror++) {
      const material = new THREE.ShaderMaterial({
        uniforms: baseUniforms,
        defines: mirror ? { MIRROR: 1 } : {},
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false
      });

      const points = new THREE.Points(geometry, material);
      points.name = `${name}${mirror ? " · reflection" : ""}`;
      points.renderOrder = mirror ? 1 : order;
      points.frustumCulled = false;
      fxGroup.add(points);
      objects.push(points);
    }

    return objects;
  }

  // ------------------------------------------------------------
  // 1. 彗星的 70 团星尘与细尘：烘焙实际飞行路径和出生时间。
  //    不能直接用丝带参数 u 当作时间，否则开头、结尾会脱离彗星。
  // ------------------------------------------------------------

  const trailGeometry = new THREE.BufferGeometry();
  const trailPos = [];
  const trailData = [];
  const trailDrift = [];

  function cometPathAt(k) {
    const u = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2;
    const [x, y, z] = ribbon(u);

    let s = Math.min(1, Math.max(0, k / 0.12));
    s = s * s * (3 - 2 * s);

    return [x * s, 6 + (y - 6) * s, z * s];
  }

  const clusters = Array.from({ length: 70 }, (_, i) => ({
    k: (i + 0.2 + 0.6 * rng()) / 70,
    spread: 0.22 * (0.80 + 0.40 * rng())
  }));

  for (let i = 0; i < 16000; i++) {
    const clustered = i < 10400;
    const cluster = clusters[Math.floor(rng() * clusters.length)];
    const k = clustered
      ? Math.min(1, Math.max(0, cluster.k + gaussian() * 0.0015))
      : rng();

    const p = cometPathAt(k);
    const spread = clustered ? cluster.spread : 0.055;

    trailPos.push(...p);
    trailDrift.push(
      gaussian() * spread,
      gaussian() * spread * 0.78,
      gaussian() * spread
    );

    trailData.push(
      0.6 + 2.25 * k,
      0.65 + rng() * 0.7,
      rng() < 0.22 ? 1 : 0,
      TAU * rng()
    );
  }

  attr(trailGeometry, "position", trailPos, 3);
  attr(trailGeometry, "aData", trailData, 4);
  attr(trailGeometry, "aDrift", trailDrift, 3);

  const trailPair = addPointPair(
    trailGeometry,
    `${shaderHeader}
    attribute vec4 aData;
    attribute vec3 aDrift;

    void main() {
      float age = max(0.0, uT - aData.x);
      float born = smoothstep(0.0, 0.065, uT - aData.x);
      float spread = 1.0 - exp(-age * 8.0);

      vec3 p = position + aDrift * spread;
      p.x += age * (0.085 + 0.055 * sin(aData.w));
      p.z += age * 0.065 * cos(aData.w);
      p.y -= 0.105 * age + 0.040 * age * age;

      vColor = mix(
        vec3(0.68, 0.84, 1.00),
        vec3(1.00, 0.73, 0.37),
        aData.z
      );

      vAlpha = born * exp(-age * 1.03)
             * (1.0 - smoothstep(3.6, 6.6, uT))
             * (0.66 + 0.16 * sin(2.4 * age + aData.w));

      outputPoint(p, 0.042 * aData.y);
    }`,
    "Comet stardust",
    6
  );

  // ------------------------------------------------------------
  // 2. 8.4 秒发出的双环。位置属性保存方向，而不是每帧改写坐标。
  // ------------------------------------------------------------

  const ringGeometry = new THREE.BufferGeometry();
  const ringPos = [];
  const ringData = [];

  for (let i = 0; i < 6000; i++) {
    const outer = i >= 3000 ? 1 : 0;
    const angle = TAU * ((i % 3000) + rng()) / 3000;

    ringPos.push(Math.cos(angle), 0, Math.sin(angle));
    ringData.push(outer, gaussian(), gaussian(), 0.65 + rng() * 0.75);
  }

  attr(ringGeometry, "position", ringPos, 3);
  attr(ringGeometry, "aRing", ringData, 4);

  const ringPair = addPointPair(
    ringGeometry,
    `${shaderHeader}
    attribute vec4 aRing;

    void main() {
      float age = uT - 8.4;
      float k = saturate1(age / 1.7);
      float e = easeOut3(k);
      float radius = mix(20.0, 32.0, aRing.x) * e;

      radius += aRing.y * (0.015 + 0.32 * e);
      vec3 p = position * radius;
      p.y = ${H + 0.5} + aRing.z * (0.015 + 0.18 * e);

      vColor = mix(
        vec3(1.00, 0.78, 0.42),
        vec3(0.72, 0.86, 1.00),
        aRing.x
      ) * 1.5;

      vAlpha = smoothstep(0.0, 0.065, age)
             * (1.0 - smoothstep(0.08, 1.0, k));

      outputPoint(p, (0.045 + 0.035 * e) * aRing.w);
    }`,
    "Crowning rings",
    7
  );

  // ------------------------------------------------------------
  // 3. 烟花池：每个槽 600 × 11 个火花采样 + 30 个火箭点。
  //    同一根火花的 11 个采样共享方向、速度和色彩种子。
  // ------------------------------------------------------------

  const fireGeometry = new THREE.BufferGeometry();
  const particleCount = SLOT_COUNT * (SPARK_COUNT * SAMPLES + ROCKET_POINTS);
  const firePos = new Float32Array(particleCount * 3);
  const fireMeta = new Float32Array(particleCount * 4);
  const fireSeed = new Float32Array(particleCount * 2);

  let index = 0;

  function writeFire(x, y, z, slot, tail, rocket, speed, phase, tint) {
    const i3 = index * 3;
    const i4 = index * 4;
    const i2 = index * 2;

    firePos[i3] = x;
    firePos[i3 + 1] = y;
    firePos[i3 + 2] = z;

    fireMeta[i4] = slot;
    fireMeta[i4 + 1] = tail;
    fireMeta[i4 + 2] = rocket;
    fireMeta[i4 + 3] = speed;

    fireSeed[i2] = phase;
    fireSeed[i2 + 1] = tint;
    index++;
  }

  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    for (let j = 0; j < SPARK_COUNT; j++) {
      const azimuth = TAU * rng();
      const y = 2 * rng() - 1;
      const horizontal = Math.sqrt(Math.max(0, 1 - y * y));
      const x = Math.cos(azimuth) * horizontal;
      const z = Math.sin(azimuth) * horizontal;
      const speed = 0.60 + 0.68 * rng() ** 0.52;
      const phase = TAU * rng();
      const tint = rng();

      for (let sample = 0; sample < SAMPLES; sample++) {
        writeFire(
          x, y, z, slot, sample / (SAMPLES - 1),
          0, speed, phase, tint
        );
      }
    }

    for (let j = 0; j < ROCKET_POINTS; j++) {
      writeFire(
        0, 1, 0, slot, j / (ROCKET_POINTS - 1),
        1, 1, TAU * rng(), rng()
      );
    }
  }

  fireGeometry.setAttribute("position", new THREE.BufferAttribute(firePos, 3));
  fireGeometry.setAttribute("aMeta", new THREE.BufferAttribute(fireMeta, 4));
  fireGeometry.setAttribute("aSeed", new THREE.BufferAttribute(fireSeed, 2));

  const firePair = addPointPair(
    fireGeometry,
    `${shaderHeader}
    uniform vec3 uCenter[12];
    uniform vec3 uColorA[12];
    uniform vec3 uColorB[12];
    uniform vec4 uParams[12];

    attribute vec4 aMeta;
    attribute vec2 aSeed;

    void main() {
      int slot = int(aMeta.x + 0.5);
      vec4 info = uParams[slot];
      vec3 center = uCenter[slot];

      float age = uT - info.x;
      float scale = info.y;
      float willow = info.z;
      float tail = aMeta.y;

      vColor = vec3(0.0);
      vAlpha = 0.0;

      if (info.w < 0.5 || age < -1.1 || age > 3.2) {
        outputPoint(vec3(0.0), 0.01);
        return;
      }

      if (aMeta.z > 0.5) {
        float raw = (age + 1.1) / 1.1 - tail * 0.115;
        float u = saturate1(raw);
        vec3 start = vec3(center.x * 0.96, 0.18, center.z);
        vec3 p = mix(start, center, 1.0 - pow(1.0 - u, 1.45));
        p.x += sin(u * 6.283185) * 0.085;

        vColor = mix(vec3(1.0, 0.88, 0.65), uColorA[slot], tail);
        vAlpha = smoothstep(0.0, 0.045, raw)
               * (1.0 - smoothstep(-0.015, 0.11, age))
               * pow(1.0 - tail * 0.87, 1.25);

        outputPoint(p, 0.060 + 0.075 * (1.0 - tail));
        return;
      }

      float trailSeconds = mix(0.17, 0.39, willow);
      float t = age - tail * trailSeconds;

      if (t < 0.0) {
        outputPoint(center, 0.01);
        return;
      }

      float drag = mix(1.10, 0.55, willow);
      float gravity = mix(1.26, 2.14, willow);
      float travel = (1.0 - exp(-drag * t)) / drag;

      vec3 velocity = position * aMeta.w * scale;
      vec3 p = center + velocity * travel;
      p.y -= 0.5 * gravity * t * t;
      p.x += 0.09 * t * t;

      float blend = smoothstep(0.12, 2.4, t) * (0.70 + 0.30 * aSeed.y);
      vColor = mix(uColorA[slot], uColorB[slot], blend);
      vColor *= 1.25 + 0.85 * exp(-2.8 * t);

      // 最高约 6.4Hz，低于 14Hz。
      float pulse = 0.84 + 0.16 * sin(t * (20.0 + 20.0 * aSeed.y) + aSeed.x);
      float life = 1.0 - smoothstep(2.3, 3.2, age);

      vAlpha = smoothstep(0.0, 0.065, t)
             * life * pulse
             * exp(-0.37 * t)
             * pow(1.0 - 0.88 * tail, 1.45);

      outputPoint(p, mix(0.035, 0.084, 1.0 - tail));
    }`,
    "Firework pool",
    7
  );

  // ------------------------------------------------------------
  // 4. 屏幕空间横向光晕。投影中心后偏移裁剪坐标，不随相机倾斜。
  // ------------------------------------------------------------

  const haloGeometry = new THREE.PlaneGeometry(1, 1);
  const haloVS = `
    uniform vec3 uOrigin;
    uniform vec2 uExtent;
    varying vec2 vUv;

    void main() {
      vUv = uv;
      vec4 clip = projectionMatrix * viewMatrix * vec4(uOrigin, 1.0);
      clip.xy += position.xy * uExtent * clip.w;
      gl_Position = clip;
    }
  `;

  const haloFS = `
    uniform float uStrength;
    uniform float uCore;
    varying vec2 vUv;

    void main() {
      vec2 q = vUv * 2.0 - 1.0;
      float core = exp(-dot(q * vec2(5.0, 1.7), q * vec2(5.0, 1.7))
                       / max(0.0001, uCore));
      float glow = exp(-q.x*q.x*42.0 - q.y*q.y*8.0);
      float streak = exp(-abs(q.y)*110.0 - abs(q.x)*5.0);
      float edge = 1.0 - smoothstep(0.76, 1.0, max(abs(q.x), abs(q.y)));

      vec3 c = vec3(1.0, 0.95, 0.82) * core * 0.48
             + vec3(0.45, 0.70, 1.00) * (0.13 * glow + 0.52 * streak);

      gl_FragColor = vec4(c, edge * uStrength);
    }
  `;

  function makeHalo(name, width = 1.6, height = 0.5) {
    const pair = [];

    for (let mirror = 0; mirror <= 1; mirror++) {
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uOrigin: { value: new THREE.Vector3() },
          uExtent: { value: new THREE.Vector2(width, height) },
          uStrength: { value: 0 },
          uCore: { value: 0.012 }
        },
        vertexShader: haloVS,
        fragmentShader: haloFS,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false
      });

      const mesh = new THREE.Mesh(haloGeometry, material);
      mesh.name = name;
      mesh.renderOrder = mirror ? 1 : 8;
      mesh.frustumCulled = false;
      mesh.visible = false;
      fxGroup.add(mesh);
      pair.push(mesh);
    }

    return pair;
  }

  const cometHalo = makeHalo("Comet halo");
  const burstHalo = makeHalo("Burst halo");
  const crownHalo = makeHalo("Crown halo");
  const fireHalos = Array.from(
    { length: SLOT_COUNT },
    () => makeHalo("Firework halo", 0.78, 0.23)
  );

  const cameraSpace = new THREE.Vector3();

  function setHalo(pair, origin, intensity) {
    for (let i = 0; i < pair.length; i++) {
      const mesh = pair[i];
      if (intensity < 0.001) {
        mesh.visible = false;
        continue;
      }

      const u = mesh.material.uniforms;
      u.uOrigin.value.copy(origin);

      if (i === 1) {
        u.uOrigin.value.y *= -1;
        u.uOrigin.value.x += Math.sin(
          u.uOrigin.value.y * 2.3 + clock.value * 1.3
        ) * 0.03;
      }

      cameraSpace.copy(u.uOrigin.value).applyMatrix4(camera.matrixWorldInverse);
      mesh.visible = cameraSpace.z < -camera.near;
      u.uStrength.value = intensity * (i === 1 ? 0.3 : 1);
    }
  }

  // ------------------------------------------------------------
  // 5. 发射调度。位置在火箭起飞时确定，之后不再跟随相机旋转。
  // ------------------------------------------------------------

  const palettes = [
    [[1.00, 0.74, 0.34], [1.00, 0.43, 0.16]],
    [[0.86, 0.95, 1.00], [0.65, 0.78, 1.00]],
    [[0.16, 0.96, 0.64], [0.68, 0.28, 1.00]],
    [[0.58, 0.80, 1.00], [0.82, 0.56, 1.00]]
  ];

  const yAxis = new THREE.Vector3(0, 1, 0);
  const apexPoint = new THREE.Vector3(0, H, 0);
  const crownPoint = new THREE.Vector3(0, H + 0.5, 0);

  let launchRng;
  let nextLaunch;
  let slotCursor;
  let launchCount;
  let quickRemaining;
  let previousTime;

  function reset() {
    launchRng = mulberry32(851225);
    nextLaunch = 8.85 - 1.1;
    slotCursor = 0;
    launchCount = 0;
    quickRemaining = 0;
    previousTime = -1;

    for (let i = 0; i < SLOT_COUNT; i++) {
      params[i].set(-1000, 1, 0, 0);
      for (const h of fireHalos[i]) h.visible = false;
    }
  }

  function launch(at) {
    const i = slotCursor;
    slotCursor = (slotCursor + 1) % SLOT_COUNT;

    const palette = launchCount % palettes.length;
    const side = launchCount % 2 === 0 ? -1 : 1;
    const azimuth = Math.atan2(camera.position.x, camera.position.z);

    centers[i].set(
      side * (7 + 11 * launchRng()),
      12.5 + 7.5 * launchRng(),
      -10 - 16 * launchRng()
    ).applyAxisAngle(yAxis, azimuth);

    colorA[i].fromArray(palettes[palette][0]);
    colorB[i].fromArray(palettes[palette][1]);

    const willow = palette === 0 && launchRng() < 0.60;
    params[i].set(at + 1.1, 4.4 + 3.0 * launchRng(), willow ? 1 : 0, 1);

    launchCount++;

    if (launchCount % 7 === 0) quickRemaining = 2;

    if (quickRemaining > 0) {
      nextLaunch = at + 0.19 + 0.09 * launchRng();
      quickRemaining--;
    } else {
      nextLaunch = at + 0.55 + 0.85 * launchRng();
    }
  }

  reset();

  function update(t, cometPosition, reducedMotion) {
    if (t < previousTime) reset();
    previousTime = t;

    for (const p of trailPair) p.visible = t >= 0.6 && t < 6.6;
    for (const p of ringPair) p.visible = !reducedMotion && t >= 8.4 && t < 10.1;
    for (const p of firePair) p.visible = !reducedMotion && t >= 7.75;

    const pre = THREE.MathUtils.smoothstep(t, 2.85, 3.2);
    const tb = Math.max(0, t - 3.2);
    const arrival = THREE.MathUtils.smoothstep(t, 0, 0.55);
    const dissolve = 1 - THREE.MathUtils.smoothstep(t, 3.2, 3.48);

    setHalo(
      cometHalo,
      cometPosition,
      (0.42 + 0.4 * pre * pre) * arrival * dissolve
    );

    const burst = t < 3.2
      ? 0.45 * pre * pre
      : (0.45 + 3 * THREE.MathUtils.smoothstep(tb, 0, 0.12)) * Math.exp(-2.1 * tb);

    setHalo(burstHalo, apexPoint, reducedMotion ? 0 : burst);

    const crownAge = Math.max(0, t - 8.4);
    const crownStrength = reducedMotion
      ? 0.38
      : (0.55 + 3.0 * Math.exp(-3.5 * crownAge))
        * THREE.MathUtils.smoothstep(crownAge, 0, 0.065);

    setHalo(crownHalo, crownPoint, t < 8.4 ? 0 : crownStrength);

    if (!reducedMotion) {
      while (nextLaunch <= t) launch(nextLaunch);
    }

    for (let i = 0; i < SLOT_COUNT; i++) {
      const age = t - params[i].x;
      const intensity =
        !reducedMotion && params[i].w > 0 && age >= 0 && age < 0.95
          ? 1.35 * THREE.MathUtils.smoothstep(age, 0, 0.055) * Math.exp(-5.8 * age)
          : 0;

      setHalo(fireHalos[i], centers[i], intensity);
    }
  }

  return { update, reset };
}


export function createAuroraChristmasTree(host,options={}){
  const doc=host.ownerDocument,win=doc.defaultView;
  const root=host.attachShadow({mode:"open"});
  root.innerHTML=`<style>${css}</style><section class="stage" aria-label="冬夜极光圣诞树">
  <div class="script" aria-hidden="true">Merry Christmas</div><pre hidden></pre>
  <section class="card" role="dialog" aria-label="圣诞祝福" hidden>
  <span class="label">NORTH POLE · WINTER POST</span><h2>一封冬夜来信</h2>
  <button class="close" data-a="close" aria-label="关闭祝福">×</button>
  <p class="wish" aria-live="polite"></p><div class="actions">
  <button data-a="new">换一句</button><button data-a="copy">复制祝福</button></div></section>
  <nav class="tools" aria-label="场景控制"><button data-a="wish">✉ 祝福</button>
  <button data-a="replay">↻ 重播</button><button data-a="pause">暂停</button>
  <button data-a="quality">标准 · 15 万</button><button data-a="code" aria-pressed="false">代码层</button></nav>
  <div role="status" class="status"></div></section>`;
  const $=s=>root.querySelector(s),stage=$(".stage"),card=$(".card"),status=$(".status");
  let settings={...options},dead=false,T=0,paused=false,quality="standard",code=false;
  let raf=0,previous=0,timer=0,copySeq=0,frameD=0,px=1,lastCode=-1;
  const media=win.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced=()=>settings.reducedMotion??media.matches;
  const abort=new AbortController();
  const listen=(target,event,fn)=>target.addEventListener(event,fn,{signal:abort.signal});
  const seed=new Uint32Array(1);win.crypto.getRandomValues(seed);
  const wishRand=mulberry32(seed[0]),rand=mulberry32(1225);
  const words=[
    ["愿今夜的第一片雪","愿树梢上那颗银星","愿窗边这一盏暖灯","愿绕过松林的晚风"],
    ["替你收好这一年的好消息","陪你等到想见的人","照亮你回家的最后一段路","给平凡的日子添一点甜"],
    ["新岁里，愿你有热汤可喝，有心事可说。","愿每一次认真许下的愿望，都慢慢长出枝叶。",
     "愿你拆开的不只是礼物，还有久违的惊喜。","愿你走过的每一个冬夜，尽头都有一扇亮着的窗。"]
  ];
  let wishId=-1;
  function newWish(){
    copySeq++;
    // 传入 onWish 时由外部接管语录（App.tsx 把内容渲染进 .wish），不再生成内置祝福
    if(settings.onWish){settings.onWish($(".wish"));return;}
    let id=Math.floor(wishRand()*64);if(id===wishId)id=(id+1)%64;wishId=id;
    $(".wish").textContent=`${words[0][id>>4]}，${words[1][(id>>2)&3]}。${words[2][id&3]}`;
  }
  function note(text){
    if(dead)return;win.clearTimeout(timer);status.textContent=text;
    timer=win.setTimeout(()=>{status.textContent="";},3200);
  }
  function closeCard(){
    copySeq++;card.hidden=true;$('[data-a="wish"]').focus({preventScroll:true});
  }
  async function copy(){
    const seq=++copySeq,text=$(".wish").textContent;
    try{
      if(!win.navigator.clipboard?.writeText)throw Error();
      await win.navigator.clipboard.writeText(text);
      if(!dead&&seq===copySeq)note("祝福已复制，可以送给朋友了。");
    }catch{
      if(dead||seq!==copySeq)return;
      const range=doc.createRange();range.selectNodeContents($(".wish"));
      const selection=win.getSelection();selection?.removeAllRanges();selection?.addRange(range);
      note("未获得剪贴板权限，请长按祝福或按 Ctrl/Cmd+C 复制。");
    }
  }
  function setHeight(){
    const h=settings.height;
    stage.style.height=typeof h==="number"?`${Math.max(1,h)}px`:h||"100svh";
  }
  setHeight();newWish();card.hidden=false;

  let renderer;
  try{
    renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:"high-performance"});
  }catch{
    status.textContent="无法启动 WebGL2。请开启硬件加速；祝福卡仍可使用。";
    $(".tools").hidden=true;
    listen(card,"click",e=>{
      const a=e.target.closest("button")?.dataset.a;
      if(a==="new")newWish();if(a==="copy")copy();if(a==="close")card.hidden=true;
    });
    return {update(o={}){settings={...o};setHeight();},destroy(){
      dead=true;abort.abort();win.clearTimeout(timer);root.replaceChildren();
    }};
  }
  stage.prepend(renderer.domElement);
  const canvas=renderer.domElement;canvas.tabIndex=0;
  canvas.setAttribute("aria-label","圣诞树。拖动旋转，滚轮或双指缩放，空格暂停，R 重播，B 打开祝福。");
  renderer.setPixelRatio(Math.min(win.devicePixelRatio||1,2));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0x02040b);
  const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x142446,.021);
  const camera=new THREE.PerspectiveCamera(38,1,.05,1200);
  const controls=new OrbitControls(camera,canvas);
  controls.target.set(0,5.6,0);controls.enableDamping=true;controls.dampingFactor=.05;
  controls.enablePan=false;controls.minDistance=7;controls.maxDistance=48;
  controls.minPolarAngle=.18*PI;controls.maxPolarAngle=.56*PI;
  const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
  const env=pmrem.fromScene(room);scene.environment=env.texture;room.dispose();pmrem.dispose();
  const clock={value:0},pixels={value:1},gain={value:.2};
  const tree=new THREE.Group();scene.add(tree);
  const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
  const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.62,.5,.42);composer.addPass(bloom);
  const grade=new ShaderPass({
    uniforms:{tDiffuse:{value:null},uFlash:{value:0},uY:{value:.5},intro:{value:1}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uFlash,uY,intro;varying vec2 v;
    void main(){vec3 c=texture2D(tDiffuse,v).rgb;float dy=abs(v.y-uY);
    c+=uFlash*vec3(.42,.66,1.)*(1.+exp(-40.*dy)+exp(-500.*dy));
    vec2 q=(v-.5)*vec2(1.1,.9);gl_FragColor=vec4(c*max(.35,1.-.95*dot(q,q))*intro,1.);}`
  });
  composer.addPass(grade);const output=new OutputPass();composer.addPass(output);
  const sky=new THREE.Mesh(new THREE.SphereGeometry(500,48,24),new THREE.ShaderMaterial({
    uniforms:{uT:clock},vertexShader:skyVS,fragmentShader:skyFS,side:THREE.BackSide,depthWrite:false
  }));sky.renderOrder=-5;scene.add(sky);
  const water=new THREE.Mesh(new THREE.PlaneGeometry(800,800),new THREE.ShaderMaterial({
    uniforms:{uT:clock},vertexShader:waterVS,fragmentShader:waterFS,transparent:true,depthWrite:false
  }));water.rotation.x=-PI/2;water.renderOrder=2;scene.add(water);

  function pts(g,mode,parent,mirror=true){
    const list=[];
    for(let m=0;m<(mirror?2:1);m++){
      const material=new THREE.ShaderMaterial({
        defines:{[mode]:1,...(m?{MIRROR:1}:{})},uniforms:{uT:clock,uPx:pixels,uGain:gain},
        vertexShader:pointVertex,fragmentShader:pointFragment,transparent:true,
        depthWrite:false,blending:THREE.AdditiveBlending
      });
      const o=new THREE.Points(g,material);o.frustumCulled=false;o.renderOrder=m?1:5;
      parent.add(o);list.push(o);
    }return list;
  }
  const needles=pts(treeGeometry(150000),"TREE",tree);
  function field(count,mode,parent,generate,mirror=true){
    const pos=[],col=[],rnd=[];
    for(let i=0;i<count;i++){const [p,c,r]=generate(i);pos.push(...p);col.push(...c);rnd.push(...r);}
    const g=new THREE.BufferGeometry();
    for(const [key,data,n] of [["position",pos,3],["aColor",col,3],["aRnd",rnd,4]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
    return pts(g,mode,parent,mirror);
  }
  field(14000,"RIBBON",tree,i=>{
    const u=i/13999,p=ribbon(u);p[1]+=(rand()-.5)*.032;
    return [p,[.86,.93,1],[1,0,1,u]];
  });
  field(1540,"LAMP",tree,i=>{
    const s=Math.floor(i/220),u=(i%220)/219,y=.55+9.45*u-.18*Math.sin(9*PI*u)**2;
    const a=TAU*(s/7+u*[2.7,2.95,3.2][s%3]),r=surface(y)*.99+.06;
    return [[r*Math.cos(a),y,r*Math.sin(a)],[1,.74,.38],[1,rand()*TAU,1.2+rand()*2.8,u]];
  });
  field(11000,"SNOW",scene,()=>[
    [rand()*90-45,rand()*32,rand()*80-50],[.7,.86,1],[rand(),rand()*TAU,rand()*3,rand()]
  ],false);

  const hemi=new THREE.HemisphereLight(0x9cc0ff,0x0b1530,.35);
  const key=new THREE.DirectionalLight(0xdcecff,1.1);key.position.set(4,9,12);
  const warm=new THREE.PointLight(0xffcc88,10);warm.position.set(0,2.4,0);
  const rim=new THREE.PointLight(0x6699ff,18);rim.position.set(-3,6.5,-6);
  scene.add(hemi,key,warm,rim);
  const cone=new THREE.ConeGeometry(1,1,8),pineMat=new THREE.MeshBasicMaterial({color:0x060c1c});
  const pine=new THREE.InstancedMesh(cone,pineMat,92*3);
  const dummy=new THREE.Object3D();
  for(let i=0;i<92;i++){
    const a=(62+rand()*236)*PI/180,r=31+rand()*32,h=5+10*rand()+(r>48?3:0);
    const x=i<16?(rand()-.5)*120:i<22?(i%2?1:-1)*(20+18*rand()):Math.sin(a)*r;
    const z=i<16?-30-rand()*30:i<22?-20-rand()*10:-Math.cos(a)*r;
    for(let j=0;j<3;j++){
      dummy.position.set(x,h*(.28+j*.22),z);dummy.scale.set(h*(.22-.045*j),h*(.58-.05*j),h*(.22-.045*j));
      dummy.updateMatrix();pine.setMatrixAt(i*3+j,dummy.matrix);
    }
  }
  scene.add(pine);const pineMirror=pine.clone();pineMirror.scale.y=-1;scene.add(pineMirror);

  // 共用几何体、包装纸和缎面材质；镜像不重新绘制纹理。
  const box=new THREE.BoxGeometry(1,1,1),loop=new THREE.TorusGeometry(1,.12,8,32),
    knot=new THREE.SphereGeometry(1,12,8);
  const papers=[],satins=[],mirrors=new Map();
  for(let i=0;i<5;i++){
    papers.push(new THREE.MeshPhysicalMaterial({map:paperCanvas(i,rand,doc),roughness:.39,
      metalness:.12,clearcoat:.8,clearcoatRoughness:.25}));
    satins.push(new THREE.MeshPhysicalMaterial({color:[0xffce74,0xf7f6ed,0xa42543,0xead695,0xacc9df][i],
      metalness:.52,roughness:.23,sheen:1,sheenColor:0xffffff,clearcoat:.5}));
  }
  const decor=[];
  function piece(parent,geo,mat,x,y,z,sx,sy,sz){
    const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.renderOrder=6;
    parent.add(o);return o;
  }
  function gift(style){
    const g=new THREE.Group(),paper=papers[style],silk=satins[style];
    piece(g,box,paper,0,.36,0,1,.72,.91);
    piece(g,box,paper,0,.74,0,1.045,.15,.955);
    piece(g,box,silk,0,.408,0,.135,.822,.966);
    piece(g,box,silk,0,.412,0,1.056,.826,.135);
    for(const sign of [-1,1]){
      const l=piece(g,loop,silk,sign*.16,.907,0,.185,.086,.092);l.rotation.z=sign*.43;
      const tail=piece(g,box,silk,sign*.15,.83,sign*.135,.12,.019,.29);tail.rotation.y=sign*.68;
    }
    piece(g,knot,silk,0,.877,0,.085,.074,.074);return g;
  }
  function putGift(g,x,y,z,s,angle){
    const pivot=new THREE.Group();pivot.position.set(x,y,z);pivot.rotation.y=angle;tree.add(pivot);pivot.add(g);
    const ref=pivot.clone(true);ref.position.y=-y;tree.add(ref);
    ref.traverse(o=>{
      if(!o.isMesh)return;
      if(!mirrors.has(o.material)){
        const m=o.material.clone();m.transparent=true;m.opacity=.42;m.depthWrite=false;m.color.multiplyScalar(.6);
        mirrors.set(o.material,m);
      }
      o.material=mirrors.get(o.material);o.renderOrder=1;
    });
    decor.push({pivot,ref,s,y});
  }
  for(let i=0;i<9;i++){
    const a=TAU*i/9+.14,r=3.6+.8*rand(),s=.55+.45*rand(),rot=-a+.4*rand();
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    putGift(gift(i%5),x,.025,z,s,rot);
    if(i%2===0)putGift(gift((i+2)%5),x+.045,.025+.83*s,z-.045,s*.56,rot+.32);
  }
  for(let i=0;i<9;i++){
    const y=1.35+i*.79,a=i*2.39996,r=surface(y)*.88;
    putGift(gift((i+1)%5),r*Math.sin(a),y,r*Math.cos(a),.20+.09*rand(),a);
  }

  const starVS=`attribute vec3 aBary;attribute float aKind;varying vec3 b,n,v,p;
  varying float kind;void main(){b=aBary;kind=aKind;p=position;n=normalMatrix*normal;
  vec4 mv=modelViewMatrix*vec4(position,1.);v=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
  const starFS=`uniform float uT,light,ro,opacity;varying vec3 b,n,v,p;varying float kind;
  void main(){vec3 N=normalize(n),V=normalize(v),L=normalize(vec3(.45,.75,.55)),L2=normalize(vec3(-.7,-.1,.4));
  float nv=max(0.,dot(N,V));vec3 film=.5+.5*cos(6.283185*(vec3(0,.33,.67)+nv*1.7+(p.x-p.y)/ro*.35+uT*.06+kind*.18));
  vec3 c=mix(vec3(1,.9,.72),film,.55)*(.45+.55*max(0.,dot(N,L)));
  c+=vec3(1,.86,.6)*mix(.45,1.,kind)*.48;
  c+=pow(max(0.,dot(N,normalize(V+L))),70.)*2.+vec3(.55,.78,1.)*pow(max(0.,dot(N,normalize(V+L2))),40.);
  c+=pow(1.-nv,3.)*mix(vec3(.06,.16,.4),vec3(.38,.94,.76),N.y*.5+.5);
  c+=vec3(1,.91,.75)*(1.-smoothstep(0.,.045,min(b.x,min(b.y,b.z))))*.8;
  gl_FragColor=vec4(c*light,opacity);}`;
  function makeStar(ro){
    const m=new THREE.ShaderMaterial({uniforms:{uT:clock,ro:{value:ro},light:{value:1},opacity:{value:1}},
      vertexShader:starVS,fragmentShader:starFS,transparent:true});
    const o=new THREE.Mesh(starGeometry(ro),m);o.renderOrder=9;scene.add(o);
    const mirror=new THREE.Mesh(o.geometry,m.clone());mirror.renderOrder=1;scene.add(mirror);
    return {o,mirror};
  }
  const comet=makeStar(.58),top=makeStar(.7);
  const celebration = createCelebrationFX(scene, camera, clock, pixels);

  function starState(pair,pos,size,roll,sway,light,alpha){
    const {o,mirror}=pair;
    o.visible=mirror.visible=size>.001&&alpha>.001;if(!o.visible)return;
    o.position.copy(pos);o.scale.setScalar(size);o.lookAt(camera.position);o.rotateY(sway);o.rotateZ(roll);
    o.material.uniforms.light.value=light;o.material.uniforms.opacity.value=alpha;
    mirror.position.copy(pos);mirror.position.y*=-1;mirror.quaternion.copy(o.quaternion);
    mirror.scale.set(size,-size,size);
    mirror.material.uniforms.uT.value=T;mirror.material.uniforms.light.value=light;
    mirror.material.uniforms.opacity.value=.35*alpha;
  }
  const tmp=new THREE.Vector3(),base=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3();
  const apex=new THREE.Vector3(0,H,0),topPos=new THREE.Vector3(0,H+.5,0);
  function resize(){
    const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
    camera.aspect=w/h;
    const d=Math.max(15,12.8/camera.aspect)/(2*Math.tan(19*PI/180));
    if(!frameD)camera.position.set(0,-.062,1).normalize().multiplyScalar(Math.min(48,d)).add(controls.target);
    else camera.position.sub(controls.target).multiplyScalar(d/frameD).add(controls.target);
    frameD=d;camera.updateProjectionMatrix();controls.update();
    const ratio=Math.min(win.devicePixelRatio||1,2);
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);composer.setPixelRatio(ratio);composer.setSize(w,h);
    px=canvas.height*.5/Math.tan(19*PI/180);pixels.value=px;
  }
  const observer=new ResizeObserver(resize);observer.observe(stage);resize();
  celebration.reset();

  function replay(){
    T=reduced()?9.2:0;tree.rotation.y=0;paused=false;previous=0;
    $('[data-a="pause"]').textContent="暂停";newWish();card.hidden=false;
    note(reduced()?"已重置为静态庆典场景。":"已重播，新的冬夜来信已送达。");
  }
  function changeQuality(next){
    if(next===quality)return;
    const n=next==="ultra"?300000:150000;
    try{
      const g=treeGeometry(n),old=needles[0].geometry;
      needles.forEach(o=>o.geometry=g);old.dispose();quality=next;gain.value=.2*(150000/n)**.8;
      $('[data-a="quality"]').textContent=n===300000?"极致 · 30 万":"标准 · 15 万";
      note(`已切换至 ${n/10000} 万粒子，保留当前进度。`);
    }catch{note("切换画质失败，已保留原场景。");}
  }
  function act(a){
    if(a==="new"){newWish();note("已换一封冬夜来信。");}
    if(a==="close")closeCard();
    if(a==="wish"){card.hidden=false;if(settings.onWish)newWish();$(".close").focus({preventScroll:true});}
    if(a==="copy")void copy();
    if(a==="replay")replay();
    if(a==="pause"){paused=!paused;$('[data-a="pause"]').textContent=paused?"继续":"暂停";note(paused?"时间轴已暂停，仍可旋转查看。":"时间轴已继续。");}
    if(a==="quality")changeQuality(quality==="standard"?"ultra":"standard");
    if(a==="code"){code=!code;$("pre").hidden=!code;$('[data-a="code"]').setAttribute("aria-pressed",String(code));}
  }
  listen(root,"click",e=>{const btn=e.target.closest("button");if(btn)act(btn.dataset.a);});
  listen(root,"keydown",e=>{
    if(e.key==="Escape"&&!card.hidden){closeCard();return;}
    if(e.target!==canvas)return;
    if(e.key===" "){e.preventDefault();act("pause");}
    if(e.key.toLowerCase()==="r")act("replay");
    if(e.key.toLowerCase()==="b")act("wish");
    if(e.key.startsWith("Arrow")){
      e.preventDefault();tmp.copy(camera.position).sub(controls.target);
      if(e.key==="ArrowLeft"||e.key==="ArrowRight")tmp.applyAxisAngle(up.set(0,1,0),e.key==="ArrowLeft"?-.12:.12);
      else tmp.multiplyScalar(e.key==="ArrowUp"?.9:1.1);
      camera.position.copy(tmp.add(controls.target));controls.update();
    }
  });
  let isReduced=reduced();
  if(isReduced)T=9.2;
  function motionChanged(){
    const next=reduced();if(next&&!isReduced)T=Math.max(9.2,T);
    isReduced=next;controls.enableDamping=!next;
  }
  listen(media,"change",motionChanged);motionChanged();
  listen(canvas,"webglcontextlost",e=>{
    e.preventDefault();win.cancelAnimationFrame(raf);note("图形上下文中断，等待 GPU 恢复。");
  });
  listen(canvas,"webglcontextrestored",()=>{
    if(dead)return;previous=0;win.cancelAnimationFrame(raf);raf=win.requestAnimationFrame(frame);note("图形上下文已恢复。");
  });
  const pseudo=`// NORTH POLE / tree.vertex\nconst seed = 1225;\nfor each tier in 0..8:\n  grow twelve-segment spines\n  scatter needles along each spine\n\n// GPU timeline\nburst = spiral(apex, galaxy, ease(T));\ncloud = collapse(burst);\nhome = lift(cloud, branch.height);\n\n// Winter post\nwhen wave passes gift:\n  unwrap with easeOutBack\n\nrender reflection → ice → tree\nbloom → winter grade → output`;
  const tags=[...pseudo.matchAll(/\/\/[^\n]*|\b(?:const|for|when|render)\b|\b\d+\b/g)];
  function updateCode(){
    const count=isReduced?pseudo.length:Math.min(pseudo.length,Math.floor((T%(pseudo.length/85+3.5))*85));
    if(lastCode===count)return;lastCode=count;
    const pre=$("pre");pre.replaceChildren();let cursor=0;
    for(const match of tags){
      const i=match.index;if(i>=count)break;
      pre.append(pseudo.slice(cursor,i));
      const span=doc.createElement("span");span.style.color=match[0].startsWith("//")?"#839aab":"#e9b5eb";
      span.textContent=pseudo.slice(i,Math.min(count,i+match[0].length));pre.append(span);cursor=i+match[0].length;
    }
    pre.append(pseudo.slice(cursor,count)+" ▍");
  }
  function frame(now){
    if(dead)return;
    const dt=previous?Math.min(.05,(now-previous)/1000):0;previous=now;
    if(!paused&&!isReduced)T+=dt;
    clock.value=T;
    if(!paused&&!isReduced)tree.rotation.y+=dt*.13*smooth((T-5.85)/3.15);
    controls.update();camera.position.y=Math.max(.45,camera.position.y);camera.lookAt(controls.target);
    base.copy(camera.position);
    if(!isReduced){
      right.set(1,0,0).applyQuaternion(camera.quaternion);up.set(0,1,0).applyQuaternion(camera.quaternion);
      camera.position.sub(controls.target).multiplyScalar(1+.10*(1-smooth(T/11))).add(controls.target)
        .addScaledVector(right,.18*Math.sin(T*.23)).addScaledVector(up,.10*Math.sin(T*.31+1));
    }
    camera.position.y=Math.max(.45,camera.position.y);camera.updateMatrixWorld();sky.position.copy(camera.position);
    const w=wave(T),on=smooth((T-5.85)/2.55);
    hemi.intensity=.35*on;key.intensity=1.1*on;warm.intensity=10*on*(1+.04*Math.sin(T));rim.intensity=18*on;
    for(const d of decor){
      const k=back((w-d.y)/.85),s=d.s*Math.max(.0001,k);
      d.pivot.visible=d.ref.visible=w>d.y;d.pivot.scale.setScalar(s);d.ref.scale.set(s,-s,s);
    }
    const k=clamp((T-.6)/2.25),u=k<.5?2*k*k:1-2*(1-k)**2,pre=cubic((T-2.85)/.35);
    const p=ribbon(u);tmp.set(0,6,0).lerp(new THREE.Vector3(...p),smooth(k/.12)).lerp(apex,pre);
    const tb=Math.max(0,T-3.2),fade=smooth(tb/.28);
    starState(comet,tmp,back(T/.55)*(1-.18*pre+.88*fade),2.2*(1-smooth(T/.55))+T*.72+5*pre*pre,
      .55*Math.sin(T*1.5),1+1.6*pre,1-fade);
    const age=Math.max(0,T-8.4);
    starState(top,topPos,back(age/.75),0,TAU*smooth(age/.75)+.5*Math.sin(age*.65),
      1.1+1.4*Math.exp(-2.5*age),T>=8.4?1:0);
    grade.uniforms.uFlash.value=.34*Math.exp(-3.6*tb)*smooth(tb/.14)
      +.3*Math.exp(-6*age)*smooth(age/.075);
    grade.uniforms.uY.value=.5+.5*tmp.copy(apex).project(camera).y;
    grade.uniforms.intro.value=.14+.86*smooth(T/.6);
    const sign=$(".script"),write=clamp((T-8.95)/2.8);
    sign.style.clipPath=`inset(0 ${(1-write)*100}% 0 0)`;sign.style.opacity=String(.93+.07*Math.sin(T));
    if(code)updateCode();
    composer.render();camera.position.copy(base);camera.updateMatrixWorld();
    raf=win.requestAnimationFrame(frame);
  }
  changeQuality(settings.quality==="ultra"?"ultra":"standard");
  raf=win.requestAnimationFrame(frame);
  return {
    update(next={}){
      if(dead)return;
      const before=settings.quality;settings={...next};setHeight();motionChanged();
      if(settings.quality!==before)changeQuality(settings.quality==="ultra"?"ultra":"standard");
    },
    destroy(){
      if(dead)return;dead=true;copySeq++;win.cancelAnimationFrame(raf);win.clearTimeout(timer);
      observer.disconnect();abort.abort();controls.dispose();
      const gs=new Set(),ms=new Set(),ts=new Set();
      scene.traverse(o=>{
        if(o.geometry)gs.add(o.geometry);
        if(o.material)for(const m of [].concat(o.material)){ms.add(m);if(m.map)ts.add(m.map);}
        if(o.isInstancedMesh)o.dispose();
      });
      gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());
      scene.environment=null;env.dispose();bloom.dispose();grade.dispose();output.dispose();composer.dispose();
      renderer.dispose();renderer.forceContextLoss();scene.clear();root.replaceChildren();
    }
  };
}

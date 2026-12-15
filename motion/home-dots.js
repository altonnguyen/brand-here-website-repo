(() => {
'use strict';
const poster=document.getElementById('poster'), label=document.getElementById('perspective');
const canvas=document.getElementById('sculpture'), space=document.querySelector('.scroll-space');
const guide=document.getElementById('guide-dot'),stopNodes=[...document.querySelectorAll('.dot-stop')];
const spread=document.querySelector('.spread');
const ctx=canvas.getContext('2d',{alpha:true});
const second=document.getElementById('sculpture-other');
const secondCtx=second?.getContext('2d',{alpha:true});
if(!ctx)return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const vi=document.documentElement.lang==='vi';
const clamp=n=>Math.max(0,Math.min(1,n));
let seed=552732;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function ellipse(v,m,r){return Math.sqrt(Math.max(0,1-((v-m)/r)**2))}
function B(y){
 const top=y<.56?.408+.381*ellipse(y,.263,.297):.408;
 const base=y>.425?.408+.452*ellipse(y,.729,.271):.408;
 const edge=Math.max(top,base);
 if(y>.15&&y<.371)return [[.13,.320],[.436+.178*ellipse(y,.2605,.1105),edge]];
 if(y>.623&&y<.844)return [[.13,.320],[.458+.181*ellipse(y,.7335,.1105),edge]];
 return [[.13,edge]];
}
function H(y){
 return y>.418&&y<.586?[[.13,.87]]:[[.13,.348],[.652,.87]];
}
function cut(intervals,row){
 const out=[];
 const offset=(row%2)*.48;
 for(let i=0;i<28;i++){
  const n=(i+.5+offset)/28;
  if(intervals.some(([a,b])=>a<n&&n<b))out.push(n);
 }
 return shuffle(out);
}
const beads=[], bands=26;
for(let row=0;row<bands;row++){
 const v=(row+.5)/bands, hx=cut(H(v),row), bz=cut(B(v),row);
 for(let j=0;j<Math.max(hx.length,bz.length);j++){
  beads.push({
   x:hx[j%hx.length]-.5,z:bz[j%bz.length]-.5,y:.825*(v-.5),
   r:.0127+rnd()*.0028,ink:Math.floor(rnd()*5)
  });
 }
}
const palette=[
 ['#d35040','#c01b19','#8a1618'],
 ['#ec6652','#d12b22','#a42121'],
 ['#c54137','#a8171d','#74151b'],
 ['#ee5a4e','#d2382c','#951b19'],
 ['#c24743','#b12026','#7f161c']
];
const beadExit=beads.reduce((a,b)=>b.y+b.x*.07>a.y+a.x*.07?b:a);
const sprites=palette.map(colors=>{
 const spr=document.createElement('canvas');spr.width=spr.height=48;
 const sc=spr.getContext('2d');
 const light=sc.createRadialGradient(17,13,3,23,23,23);
 light.addColorStop(0,colors[0]);light.addColorStop(.55,colors[1]);light.addColorStop(1,colors[2]);
 sc.beginPath();sc.arc(24,24,22.8,0,Math.PI*2);sc.fillStyle=light;sc.fill();
 return spr;
});
let raf=0,last=-1,lastExit=false,travel=1,route=[];
function draw(t, target=canvas, paint=ctx, exit=false){
 const e=t*t*(3-2*t),theta=(1-e)*Math.PI/2,cross=Math.sin(e*Math.PI);
 const tilt=cross*.31,co=Math.cos(theta),si=Math.sin(theta),cp=Math.cos(tilt),sp=Math.sin(tilt);
 const width=target.width,height=target.height,scale=Math.min(width,height)*.93;
 paint.clearRect(0,0,width,height);
 const g=paint.createRadialGradient(width*.5,height*.916,0,width*.5,height*.916,width*.215);
 g.addColorStop(0,'rgba(31,22,22,.092)');g.addColorStop(1,'rgba(31,22,22,0)');
 paint.save();paint.translate(width*.5,height*.916);paint.scale(1,.16);paint.translate(-width*.5,-height*.916);
 paint.fillStyle=g;paint.fillRect(width*.25,height*.66,width*.50,height*.5);paint.restore();
 const projected=beads.map(b=>{
  const u=b.x*co+b.z*si, d=-b.x*si+b.z*co;
  const z=d*cp-b.y*sp,p=1/(1+z*.49*cross);
  const x=width*.5+u*scale*p, y=height*.463+(b.y*cp+d*sp)*scale*p;
  return {x,y,z, r:b.r*scale*p,ink:b.ink,source:b};
 }).sort((a,b)=>b.z-a.z);
 // Overlapping dots remain a single dot at the two registered angles.
 const occupied=new Set(),registered=t===0||t===1;
 for(let i=projected.length-1;i>=0;i--){
  const b=projected[i];
  if(registered){
   const key=Math.round(b.x*2)+':'+Math.round(b.y*2);
   if(occupied.has(key))b.hidden=true;else occupied.add(key);
  }
 }
 for(const b of projected){
  const leaves=t===1&&exit&&b.source.x===beadExit.x&&b.source.y===beadExit.y;
  if(!b.hidden&&!leaves)paint.drawImage(sprites[b.ink],b.x-b.r,b.y-b.r,b.r*2,b.r*2);
 }
}
function guideRoute(){
 const r=canvas.getBoundingClientRect(),sr=spread.getBoundingClientRect(), vw=innerWidth, vh=innerHeight;
 const focusScale=Math.min(r.width,r.height)*.93;
 const style=getComputedStyle(spread), sticky=style.position==='sticky';
 const inset=parseFloat(style.top)||0;
 const px=r.left+r.width*.5+beadExit.x*focusScale;
 const py=(sticky?travel+inset+r.top-sr.top:r.top+scrollY)+r.height*.463+beadExit.y*focusScale;
 const max=Math.max(travel+1,document.documentElement.scrollHeight-vh);
 let at=travel;
 route=[{x:px,y:py,at,d:beadExit.r*2*focusScale}];
 for(const node of stopNodes){
  const box=node.getBoundingClientRect(), y=box.top+scrollY+box.height*.5;
  const x=vw<=760 && !node.classList.contains('bh-final-dot')?vw-7:Math.min(vw-10,box.left+box.width*.5);
  at=Math.min(max,Math.max(at+36,y-vh*.49));
  route.push({x,y,at,d:box.width});
 }
}
function follow(y){
 if(reduced.matches||route.length<2||y<route[0].at){guide.style.opacity='0';return}
 let a=route[0],b=route[1];
 for(let i=1;i<route.length-1&&y>route[i].at;i++){a=route[i];b=route[i+1]}
 const t=clamp((y-a.at)/Math.max(1,b.at-a.at)), ease=t*t*(3-2*t);
 const x=a.x+(b.x-a.x)*ease, yy=a.y+(b.y-a.y)*t;
 const d=a.d+(b.d-a.d)*ease;
 if(y>=route[route.length-1].at){guide.style.opacity='0';return;}
 guide.style.transform='translate3d('+(x-6).toFixed(2)+'px,'+(yy-6).toFixed(2)+'px,0) scale('+(d/12).toFixed(3)+')';
 guide.style.opacity='1';
}
function render(){
 raf=0;const t=clamp(window.scrollY/travel);
 if(reduced.matches&&secondCtx){
  if(last!==-2){draw(0);draw(1,second,secondCtx);last=-2;poster.classList.add('has-sculpture');poster.dataset.view='both';}
  label.textContent=vi?'Cùng những chấm ấy, hai góc nhìn':'The same dots, seen two ways';
  guide.style.opacity='0';
  return;
 }
 const mode=Math.round(clamp(t/.76)*160)/160, exit=t>=1;
 if(mode!==last||exit!==lastExit){
  draw(mode,canvas,ctx,exit);last=mode;lastExit=exit;poster.classList.add('has-sculpture');
  poster.dataset.view=mode===0?'B':mode===1?'H':'turning';
 }
 poster.style.setProperty('--progress',String(t));
 const caption=mode===1?(vi?'Cùng những chấm ấy, một góc nhìn khác':'The same dots, seen differently'):(vi?'Cuộn để đổi góc nhìn':'Scroll to change the view');
 if(label.textContent!==caption)label.textContent=caption;
 follow(window.scrollY);
}
function schedule(){if(!raf)raf=requestAnimationFrame(render)}
function measure(){
 document.body.classList.toggle('has-scroll',!reduced.matches);
 poster.classList.toggle('bh-still-pair',reduced.matches&&!!secondCtx);
 const dpr=Math.min(2,window.devicePixelRatio||1),rect=canvas.getBoundingClientRect();
 canvas.width=Math.max(1,Math.round(rect.width*dpr));
 canvas.height=Math.max(1,Math.round(rect.height*dpr));
 if(secondCtx&&reduced.matches){
  const other=second.getBoundingClientRect();
  second.width=Math.max(1,Math.round(other.width*dpr));second.height=Math.max(1,Math.round(other.height*dpr));
 }
 travel=Math.max(1,Math.min(document.documentElement.scrollHeight-innerHeight,space.getBoundingClientRect().height||1));
 guideRoute();last=-1;schedule();
}
addEventListener('scroll',schedule,{passive:true});
addEventListener('resize',measure,{passive:true});
addEventListener('pageshow',measure);
reduced.addEventListener('change',measure);
if(document.fonts)document.fonts.ready.then(measure);
measure();
})();

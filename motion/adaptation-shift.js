(() => {
 'use strict';
 const scene=document.querySelector('[data-reframe]');
 if(!scene)return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const clamp=x=>Math.max(0,Math.min(1,x));
 const ease=x=>x*x*(3-2*x);
 let raf=0;
 function draw(){
   raf=0;
   const y=scene.getBoundingClientRect().top;
   const run=Math.max(140,Math.min(0.37*innerHeight,290));
   const p=reduce.matches?1:ease(clamp((innerHeight*.80-y)/run));
   scene.style.setProperty('--stack',(1-p).toFixed(3));
   scene.style.setProperty('--flip',(3.5*(1-p)).toFixed(2)+'deg');
   scene.style.setProperty('--read',clamp((p-.27)/.66).toFixed(3));
   scene.style.setProperty('--landing',p.toFixed(3));
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(draw)}
 for(const name of ['scroll','resize','pageshow','load'])addEventListener(name,schedule,{passive:true});
 reduce.addEventListener('change',schedule);
 schedule();
})();

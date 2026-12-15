(() => {
 'use strict';
 const nodes=[...document.querySelectorAll('[data-case-motion]')].map(el=>({
  el, ruler:el.querySelector('.bh-map')||el.querySelector('.bh-photo-label,.bh-feature-annotation')||el,
  window:el.querySelector('.bh-map-window'), dot:el.querySelector('.bh-map-dot')
 }));
 if(!nodes.length)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>{const u=clamp(x);return u*u*(3-2*u)};
 let raf=0;
 function draw(){
  raf=0;
  const height=innerHeight;
  const frames=nodes.map(n=>[n,reduced.matches?1:clamp((height*.88-n.ruler.getBoundingClientRect().top)/Math.min(height*.43,380))]);
  for(const [n,p] of frames){
   n.el.style.setProperty('--case-t',p.toFixed(3));
   n.el.style.setProperty('--ink',smooth((p-.22)/.65).toFixed(3));
   if(!n.dot)continue;
   const t=smooth((p-.12)/.77);
   const x=(252*t).toFixed(2);
   n.window.setAttribute('width',x);
   n.dot.setAttribute('cx',x);
   n.dot.style.opacity=String(smooth(p*4));
  }
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(draw)}
 for(const evt of ['scroll','resize','pageshow','load','click'])addEventListener(evt,schedule,{passive:true});
 reduced.addEventListener('change',schedule);
 schedule();
})();

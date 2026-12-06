/* Progressive enhancement: four independent routes, one optional autoplay tour. */
(() => {
 'use strict';
 const root=document.querySelector('.sb-show');
 if(!root)return;
 const scenes=[...root.querySelectorAll('[data-show-scene]')], picks=[...root.querySelectorAll('[data-show-go]')];
 const control=root.querySelector('[data-show-play]'), nav=root.querySelector('[data-show-nav]'), status=root.querySelector('[data-show-status]');
 if(scenes.length!==picks.length||scenes.length<2||!control||!nav)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const interval=6800;
 let scene=0,timer,paused=reduced.matches,seen=false,hovered=false,focused=false;
 const view=next=>{
  scene=next;
  for(const [i,item] of scenes.entries())item.hidden=i!==scene;
  picks.forEach((item,i)=>item.setAttribute('aria-pressed',String(scene===i)));
 };
 const update=()=>{
  clearTimeout(timer);
  const running=seen&&!paused&&!reduced.matches&&!document.hidden&&!hovered&&!focused;
  root.dataset.paused=String(paused);
  root.dataset.running=String(running);
  control.setAttribute('aria-label',paused?'Play service animation':'Pause service animation');
  if(running)timer=setTimeout(()=>{view((scene+1)%scenes.length);update()},interval);
 };
 const select=i=>{
  paused=true;
  view(i);
  status.textContent=picks[i].textContent.trim()+' selected.';
  update();
 };
 nav.hidden=false;
 control.hidden=reduced.matches;
 picks.forEach((pick,i)=>{
  pick.addEventListener('click',()=>select(i));
  pick.addEventListener('keydown',e=>{
   let next;
   if(e.key==='ArrowRight')next=(i+1)%picks.length;
   else if(e.key==='ArrowLeft')next=(i+picks.length-1)%picks.length;
   else if(e.key==='Home')next=0;
   else if(e.key==='End')next=picks.length-1;
   else return;
   e.preventDefault();
   picks[next].focus();
   select(next);
  });
 });
 control.addEventListener('click',()=>{
  paused=!paused;
  if(!paused){focused=false;hovered=false}
  update();
 });
 root.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hovered=true;update()}});
 root.addEventListener('pointerleave',()=>{hovered=false;update()});
 root.addEventListener('focusin',e=>{focused=e.target!==control;update()});
 root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focused=false;update()}});
 document.addEventListener('visibilitychange',update);
 reduced.addEventListener?.('change',()=>{
  if(reduced.matches)paused=true;
  control.hidden=reduced.matches;
  update();
 });
 if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(([entry])=>{seen=entry.isIntersecting;update()},{threshold:.25});
  observer.observe(root);
 }else{seen=true;update()}
})();

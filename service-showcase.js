/* Service tabs are shortcuts, never a prerequisite to the automatic tour. */
(() => {
 'use strict';
 const root=document.querySelector('.sb-show');
 if(!root)return;
 const scenes=[...root.querySelectorAll('[data-show-scene]')], picks=[...root.querySelectorAll('[data-show-go]')];
 const nav=root.querySelector('[data-show-nav]'), status=root.querySelector('[data-show-status]');
 if(scenes.length!==picks.length||scenes.length<2||!nav)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const dwell=3600;
 let current=0,timer=0;
 const rect=root.getBoundingClientRect();
 let onscreen=rect.bottom>0&&rect.top<innerHeight;
 const show=next=>{
  current=next;
  scenes.forEach((item,i)=>item.hidden=i!==current);
  picks.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===current)));
 };
 const focusedLink=()=>{
  const target=document.activeElement;
  return !!target?.closest('.sb-show-info a')&&root.contains(target)&&target.matches(':focus-visible');
 };
 const schedule=(delay=scenes[current].dataset.showScene==='experience'?6450:dwell)=>{
  clearTimeout(timer);
  if(reduced.matches||!onscreen||document.hidden||focusedLink())return;
  timer=setTimeout(()=>{
   if(!document.hidden&&onscreen&&!focusedLink()&&!reduced.matches)show((current+1)%scenes.length);
   schedule();
  },delay);
 };
 const select=i=>{
  show(i);
  if(status)status.textContent=picks[i].textContent.trim()+' selected.';
  schedule();
 };
 nav.hidden=false;
 root.dataset.ready='';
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
 root.addEventListener('focusin',()=>{if(focusedLink())clearTimeout(timer)});
 root.addEventListener('focusout',e=>{if(e.target.matches('.sb-show-info a'))queueMicrotask(()=>schedule())});
 document.addEventListener('visibilitychange',()=>schedule());
 window.addEventListener('pageshow',e=>{if(e.persisted)schedule()});
 reduced.addEventListener?.('change',()=>schedule());
 if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(([entry])=>{
   const next=entry.isIntersecting;
   if(onscreen===next)return;
   onscreen=next;
   if(onscreen&&current===0)schedule(2100);else schedule();
  });
  observer.observe(root);
 }else onscreen=true;
 schedule(2100);
})();

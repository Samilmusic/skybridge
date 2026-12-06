/* No external assets or data calls. The first view works without JavaScript. */
(()=>{
'use strict';
const atlas=document.getElementById('sky-atlas');
if(!atlas)return;
const entries=[
  {id:'ae',name:'Dubai',country:'United Arab Emirates',detail:'Skyline lights & desert days.'},
  {id:'om',name:'Oman',country:'Oman',detail:'Sea cliffs & mountain trails.'},
  {id:'tr',name:'Istanbul',country:'Türkiye',detail:'Ferries & old-city rooftops.'},
  {id:'az',name:'Baku',country:'Azerbaijan',detail:'Caspian waterfront by night.'},
];
const buttons=[...atlas.querySelectorAll('[data-atlas-go]')];
const play=atlas.querySelector('[data-atlas-play]'),name=atlas.querySelector('[data-atlas-name]'),
  tag=atlas.querySelector('[data-atlas-tag]'),detail=atlas.querySelector('[data-atlas-detail]'),
  link=atlas.querySelector('[data-atlas-link]'),status=atlas.querySelector('[data-atlas-announcement]');
if(buttons.length!==entries.length||!play||!name||!tag||!detail||!link||!status)return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let index=0,paused=reduced.matches,visible=false,focused=false,hovered=false,timer=0,frame=0;
function updateControl(){
  play.setAttribute('aria-label',paused?'Play destination animation':'Pause destination animation');
  play.title=paused?'Play destination animation':'Pause destination animation';
}
function motion(){
  cancelAnimationFrame(frame);
  atlas.classList.remove('is-motion');
  if(!reduced.matches&&visible&&!document.hidden){
    frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>atlas.classList.add('is-motion'));});
  }
}
function select(i,manual){
  index=i;
  const item=entries[index];
  atlas.dataset.place=item.id;
  name.textContent=item.name;
  tag.textContent=item.country.toUpperCase()+' · VISA ASSISTANCE';
  detail.textContent=item.detail;
  link.href='visa-'+item.id+'.html';
  link.setAttribute('aria-label','View visa options for '+item.name);
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===index)));
  if(manual)status.textContent=item.name+' selected.';
  motion();
}
function schedule(){
  clearTimeout(timer);
  if(!paused&&visible&&!focused&&!hovered&&!document.hidden){
    timer=setTimeout(()=>{select((index+1)%entries.length,false);schedule();},5600);
  }
}
buttons.forEach((b,i)=>b.addEventListener('click',()=>{paused=true;select(i,true);updateControl();schedule();}));
play.addEventListener('click',()=>{
  paused=!paused;
  if(paused){cancelAnimationFrame(frame);atlas.classList.remove('is-motion');}else{motion();}
  updateControl();schedule();
});
atlas.addEventListener('focusin',e=>{focused=e.target!==play;schedule();});
atlas.addEventListener('focusout',e=>{if(!atlas.contains(e.relatedTarget)){focused=false;schedule();}});
atlas.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hovered=true;schedule();}});
atlas.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hovered=false;schedule();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);atlas.classList.remove('is-motion');}schedule();});
reduced.addEventListener('change',()=>{if(reduced.matches){paused=true;atlas.classList.remove('is-motion');}updateControl();schedule();});
if('IntersectionObserver' in window){
 new IntersectionObserver(([result])=>{if(!result)return;visible=result.isIntersecting;
  document.documentElement.classList.toggle('sb-atlas-in-view',visible);
  if(!visible){cancelAnimationFrame(frame);atlas.classList.remove('is-motion');}else if(!paused){motion();}
  schedule();
 },{threshold:.25}).observe(atlas);
}else{visible=true;if(!paused)motion();schedule();}
atlas.querySelector('.sb-atlas-select').hidden=false;
play.hidden=false;
updateControl();
})();

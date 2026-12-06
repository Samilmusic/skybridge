(()=>{
'use strict';
const panel=document.getElementById('vldSearchPanel'),box=document.getElementById('vldSearch'),
 clear=document.getElementById('vldClear'),count=document.getElementById('vldCount'),empty=document.getElementById('vldEmpty');
const cards=[...document.querySelectorAll('[data-vld-card]')];
if(!panel||!box||!clear||!count||!empty||!cards.length)return;
const fold=s=>String(s||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').trim();
const terms=cards.map(el=>[el,fold(el.dataset.query+' '+el.querySelector('h3').textContent)]);
function filter(){
 const q=fold(box.value).split(/\s+/).filter(Boolean);let n=0;
 for(const [el,t] of terms){el.hidden=!q.every(word=>t.includes(word));if(!el.hidden)n++}
 count.textContent=n===1?'1 destination':n+' destinations';
 empty.hidden=n>0;clear.hidden=!box.value;
}
box.addEventListener('input',filter);
clear.addEventListener('click',()=>{box.value='';filter();box.focus();});
box.addEventListener('keydown',e=>{if(e.key==='Escape'&&box.value){box.value='';filter();}});
panel.hidden=false;
})();

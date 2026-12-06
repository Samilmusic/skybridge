(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const panel=byId('vldSearchPanel'),box=byId('vldSearch'),clear=byId('vldClear'),count=byId('vldCount'),empty=byId('vldEmpty');
const featured=byId('vldFeatured'),more=byId('vldMore');
const cards=[...document.querySelectorAll('[data-vld-card]')];
if(!panel||!box||!clear||!count||!empty||!featured||!more||!cards.length)return;
const fold=s=>String(s||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').trim();
const terms=cards.map(el=>[el,fold(el.dataset.query+' '+el.textContent)]);
let visible=cards;
function filter(){
 const q=fold(box.value).split(/\s+/).filter(Boolean);
 visible=[];
 for(const [el,t] of terms){
  el.hidden=!q.every(word=>t.includes(word));
  if(!el.hidden)visible.push(el);
 }
 const n=visible.length;
 featured.hidden=!visible.some(el=>featured.contains(el));
 more.hidden=!visible.some(el=>more.contains(el));
 count.textContent=n===1?'1 destination':n+' destinations';
 empty.hidden=n>0;clear.hidden=!box.value;
}
function reset(){box.value='';filter();box.focus()}
box.addEventListener('input',filter);
clear.addEventListener('click',reset);
box.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 if(e.key==='Escape'&&box.value){e.preventDefault();reset()}
 if(e.key==='Enter'&&box.value&&visible.length===1){e.preventDefault();location.assign(visible[0].href)}
});
panel.hidden=false;

async function dubaiPrice(){
 const el=byId('vldDubaiPrice'),cfg=window.SKYBRIDGE_CONFIG;
 if(!el||!cfg?.supabaseUrl||!cfg.supabaseAnonKey)return;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
 try{
  const url=new URL('/rest/v1/visa_products',cfg.supabaseUrl);
  if(url.protocol!=='https:')return;
  url.search=new URLSearchParams({select:'destination_code,price_usd',is_active:'eq.true',destination_code:'eq.ae',order:'price_usd.asc',limit:'1'});
  const result=await fetch(url,{headers:{apikey:cfg.supabaseAnonKey},credentials:'omit',signal:controller.signal});
  if(!result.ok)return;
  const rows=await result.json(),row=Array.isArray(rows)?rows[0]:null;
  const price=Number(row?.price_usd);
  if(row?.destination_code!=='ae'||!Number.isFinite(price)||price<=0)return;
  const formatted=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2,minimumFractionDigits:0}).format(price);
  const strong=document.createElement('strong');strong.textContent=formatted+' USD';
  const estimate=document.createElement('small');estimate.hidden=true;estimate.dataset.localUsd=String(price);
  el.replaceChildren('From ',strong,' / traveler',estimate);
  window.SkyBridgeCurrency?.render(featured);
 }catch{/* Keep the link to the authoritative selection and price. */}
 finally{clearTimeout(timeout)}
}
void dubaiPrice();
})();

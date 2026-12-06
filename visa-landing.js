/* The catalogue stays usable when pricing and currency services are unavailable. */
(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const panel=byId('vldSearchPanel'),box=byId('vldSearch'),clear=byId('vldClear'),count=byId('vldCount'),empty=byId('vldEmpty'),reset=byId('vldReset');
const cards=[...document.querySelectorAll('[data-vld-card]')];
if(!panel||!box||!clear||!count||!empty||!reset||!cards.length)return;
const buttons=[...panel.querySelectorAll('[data-vld-region]')], catalogue=window.SKYBRIDGE_VISA_DATA;
const header=document.querySelector('.sb-header-inner');
const margin=()=>{if(header)document.documentElement.style.setProperty('--vld-anchor-offset', Math.ceil(header.getBoundingClientRect().height+24)+'px')};
margin();
if(header&&'ResizeObserver'in window)new ResizeObserver(margin).observe(header);
const fold=s=>String(s||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[أإآ]/g,'ا').trim();
const t=(key,fallback)=>{
 const lang=document.documentElement.lang;
 return window.SkyUI?.t(key,fallback)??window.SkyPageMessages?.[lang]?.[key]??fallback;
};
let visible=cards,region='all';
function filter(){
 const q=fold(box.value).split(/\s+/).filter(Boolean);
 visible=[];
 for(const card of cards){
  const terms=fold(card.dataset.query+' '+card.querySelector('h3')?.textContent);
  card.hidden=!(region==='all'||card.dataset.vldRegions.split(' ').includes(region))||!q.every(word=>terms.includes(word));
  if(!card.hidden)visible.push(card);
 }
 const result=new Intl.NumberFormat(document.documentElement.lang||'en').format(visible.length);
 count.textContent=(visible.length===1?t('visa.result.one','1 destination'):visible.length?t('visa.result.many','{n} destinations'):t('visa.result.zero','No destinations')).replace('{n}',result);
 empty.hidden=visible.length>0;clear.hidden=!box.value;
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vldRegion===region)));
}
box.addEventListener('input',filter);
clear.addEventListener('click',()=>{box.value='';filter();box.focus()});
reset.addEventListener('click',()=>{box.value='';region='all';filter();box.focus()});
buttons.forEach(button=>button.addEventListener('click',()=>{region=button.dataset.vldRegion;filter()}));
box.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 if(e.key==='Escape'&&box.value){e.preventDefault();box.value='';filter()}
 if(e.key==='Enter'&&box.value&&visible.length===1){e.preventDefault();location.assign(visible[0].querySelector('.vld-card-cta').href)}
});
panel.hidden=false;count.hidden=false;filter();

let prices=new Map();
function renderPrice(){
 for(const card of cards){
  const key=card.dataset.vldCard,value=prices.get(key),price=card.querySelector('[data-vld-price]');
  if(!price||value===undefined)continue;
  const locale=document.documentElement.lang||'en';
  const num=new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(value);
  const formatted=key==='eu'?t('visa.fee.consult.from','Est. {price}'):t('visa.fee.from','From {price}');
  const text=document.createElement('span');text.textContent=formatted.replace('{price}',num+' USD');
  price.replaceChildren(text);
  if(key!=='eu'){
   const estimate=document.createElement('small');estimate.hidden=true;estimate.dataset.localUsd=String(value);
   price.append(estimate);
  }
 }
 window.SkyBridgeCurrency?.render(document.querySelector('.vld-desk'));
}
async function loadPrices(){
 const cfg=window.SKYBRIDGE_CONFIG;
 if(!cfg?.supabaseUrl||!cfg.supabaseAnonKey)return;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
 try{
  const url=new URL('/rest/v1/visa_products',cfg.supabaseUrl);
  if(url.protocol!=='https:')return;
  url.search=new URLSearchParams({select:'destination_code,price_usd',is_active:'eq.true'});
  const res=await fetch(url,{headers:{apikey:cfg.supabaseAnonKey},credentials:'omit',signal:controller.signal});
  if(!res.ok)return;
  const rows=await res.json(),codes=new Set(cards.map(card=>card.dataset.vldCard));
  for(const row of Array.isArray(rows)?rows:[]){
   const code=row.destination_code,fee=Number(row.price_usd);
   const isConsult=catalogue?.destinations.some(d=>d.code===code&&d.enquiryOnly);
   // Schengen consultation isn't checkout: no unverified visa fee on its card.
   if(!codes.has(code)||isConsult||code==='eu'||!Number.isFinite(fee)||fee<=0)continue;
   if(!prices.has(code)||fee<prices.get(code))prices.set(code,fee);
  }
  renderPrice();
 }catch{/* Direct links to the options are available without catalogue pricing. */}
 finally{clearTimeout(timeout)}
}
document.addEventListener('sky-language',()=>{filter();renderPrice()});
void loadPrices();
})();

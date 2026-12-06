(()=>{
'use strict';
const config=window.SKYBRIDGE_CONFIG||{};
let fx=null;
function valid(value){
 return value&&/^[A-Z]{3}$/.test(value.currency)&&value.currency!=='USD'&&typeof value.rate==='number'&&Number.isFinite(value.rate)&&value.rate>0&&
   typeof value.date==='string'&&Date.now()-Date.parse(value.date+'T00:00:00Z')<=7*86400000;
}
function text(usd){
 const amount=Number(usd);
 if(!fx||!Number.isFinite(amount)||amount<0)return '';
 try{return '≈ '+new Intl.NumberFormat(document.documentElement.lang||'en',{style:'currency',currency:fx.currency,currencyDisplay:'code'}).format(amount*fx.rate)}
 catch{return ''}
}
function render(scope=document){
 scope.querySelectorAll('[data-local-usd]').forEach(el=>{
  const estimate=text(el.dataset.localUsd);el.hidden=!estimate;el.style.display=estimate?'block':'none';el.textContent=estimate;
  if(estimate)el.title='Reference rate as of '+fx.date+' · charged in USD';
 });
}
async function load(){
 try{
  const url=new URL('/functions/v1/skybridge-currency',config.supabaseUrl);
  if(url.protocol!=='https:')return;
  const options={credentials:'omit',cache:'no-store',redirect:'error'};
  const read=async()=>{const r=await fetch(url,{...options,signal:AbortSignal.timeout(3000)});return r.ok?await r.json():null;};
  let found=await read();
  if(!found){
   const trace=new URL('/cdn-cgi/trace',url);
   const r=await fetch(trace,{...options,signal:AbortSignal.timeout(1800)});
   const country=r.ok?(await r.text()).match(/^loc=([A-Z]{2})$/m)?.[1]:null;
   if(country){url.searchParams.set('country',country);found=await read();}
  }
  if(valid(found)){fx=found;render()}
 }catch{/* USD remains visible whenever location or exchange rate is unavailable. */}
}
window.SkyBridgeCurrency={render};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();

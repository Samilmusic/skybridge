/* Home page: preserve static destination cards and progressively enhance search, fees and enquiries. */
(()=>{
'use strict';
const get=id=>document.getElementById(id);
const config=window.SKYBRIDGE_CONFIG||{};
const translate=(key,fallback)=>window.SkyUI?.t('home.dynamic.'+key,fallback)||fallback;
const interpolate=(str,data)=>str.replace(/\{(\w+)\}/g,(_,name)=>data[name]??'');
const latin=value=>String(value||'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<='٩'?0x660:0x6f0)));
const fold=s=>String(s||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').trim();
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',minimumFractionDigits:0,maximumFractionDigits:2});
function destinations(){
 const holder=get('destinationCards'),search=get('homeDestinationSearch'),status=get('destinationCount'),empty=get('destinationEmpty');
 const cards=[...document.querySelectorAll('[data-home-code]')];
 if(!holder||!search||!status||!empty||!cards.length)return;
 function filter(){
  const q=fold(search.value).split(/\s+/).filter(Boolean);let count=0;
  for(const card of cards){card.hidden=!q.every(part=>fold(card.dataset.alias).includes(part));if(!card.hidden)count++}
  status.textContent=q.length?interpolate(translate('count','{count} matching destinations'),{count}):'';
  empty.hidden=count>0;
 }
 search.closest('.home-dest-search').hidden=false;
 search.addEventListener('input',filter);
 search.addEventListener('keydown',e=>{if(e.key==='Escape'&&search.value){e.preventDefault();search.value='';filter()}});
 let prices=null;
 const fill=()=>{
  for(const card of cards){
   const slot=card.querySelector('[data-home-fee]'),price=prices?.get(card.dataset.homeCode);
   slot.classList.remove('is-loading');
   slot.removeAttribute('aria-hidden');
   if(!Number.isFinite(price)){slot.hidden=true;continue}
   // Schengen remains a consultation, not a visa sold online. The live visa page handles its fee.
   if(card.dataset.homeCode==='eu'){slot.hidden=true;continue}
   const estimate=slot.querySelector('[data-local-usd]');
   slot.replaceChildren(interpolate(translate('price','From {price} USD'),{price:usd.format(price)}));
   if(estimate)slot.append(estimate);else{
    const fx=document.createElement('span');
    fx.dataset.localUsd=String(price);fx.hidden=true;
    slot.append(fx);
   }
   slot.hidden=false;
  }
  window.SkyBridgeCurrency?.render(holder);
 };
 document.addEventListener('sky-language',()=>{filter();if(prices)fill()});
 async function fees(){
  if(!config.supabaseUrl||!config.supabaseAnonKey)return;
  for(const card of cards){if(card.dataset.homeCode==='eu')continue;const slot=card.querySelector('[data-home-fee]');slot.hidden=false;slot.setAttribute('aria-hidden','true');slot.classList.add('is-loading')}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
  try{
   const url=new URL('/rest/v1/visa_products',config.supabaseUrl);
   if(url.protocol!=='https:')return;
   url.search=new URLSearchParams({select:'destination_code,price_usd',is_active:'eq.true'});
   const response=await fetch(url,{headers:{apikey:config.supabaseAnonKey},credentials:'omit',signal:controller.signal});
   if(!response.ok)return;
   const rows=await response.json();
   if(!Array.isArray(rows))return;
   prices=new Map();
   const codes=new Set(cards.map(card=>card.dataset.homeCode));
   for(const row of rows){
    if(!codes.has(row.destination_code)||row.price_usd===null||row.price_usd==='')continue;
    const n=Number(row.price_usd);
    if(Number.isFinite(n)&&n>0&&(!prices.has(row.destination_code)||n<prices.get(row.destination_code)))prices.set(row.destination_code,n);
   }
   const asset=get('homeAssets')?.content.querySelector('[data-home-asset="currency"]')?.getAttribute('src');
   if(asset&&prices.size){const script=document.createElement('script');script.src=asset;script.onload=()=>window.SkyBridgeCurrency?.render(holder);document.head.append(script)}
  }catch{/* Without live prices, the static prices are not invented; the destination links remain. */}
  finally{clearTimeout(timeout);fill()}
 }
 let requested=false;
 const request=()=>{if(!requested){requested=true;void fees()}};
 if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){observer.disconnect();request()}},{rootMargin:'220px'});observer.observe(holder)}else request();
 search.addEventListener('focus',request,{once:true});
}
function contact(){
 const form=get('homeContactForm');
 if(!form)return;
 const name=get('name'),email=get('email'),code=get('phoneCountry'),phone=get('phone'),interest=get('interest'),message=get('message'),consent=form.elements.consent;
 const status=get('contactResult'),button=form.querySelector('[type=submit]'),buttonLabel=button.querySelector('[data-home-submit-label]');
 const groups={name:[name],email:[email],phone:[code,phone],interest:[interest],message:[message],consent:[consent]};
 const notes={
  name:'Enter your name (at least 2 characters).',email:'Enter a valid email address.',phone:'Enter a valid country code and phone number (6 to 15 digits in total).',
  interest:'Choose a service.',message:'Enter at least 10 characters about your request.',consent:'Agree to be contacted about this request to continue.'
 };
 const validation=new Set();
 let requestId='',pending=false,lastStatus=null;
 const uuid=()=>{if(crypto.randomUUID)return crypto.randomUUID();const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const hex=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')};
 const phoneData=()=>{
  const raw=latin(phone.value).trim();if(!raw)return {valid:true,text:''};
  const prefix='+'+latin(code.value).trim().replace(/^(?:00|\+)/,'');
  let national=raw.replace(/[\s().\-]/g,'').replace(/^00(?=[1-9])/,'+');
  // Remove a common domestic trunk prefix only for the listed calling plans.
  if(!national.startsWith('+')&&/^\+(?:971|966|98|90|44|91|92|63|49|33|61)$/.test(prefix))national=national.replace(/^0/,'');
  const text=national.startsWith('+')?national:prefix+national;
  return {text,valid:/^\+[1-9][0-9]{0,2}$/.test(prefix)&&(!national.startsWith('+')||national.startsWith(prefix))&&/^\+[1-9][0-9]{5,14}$/.test(text)};
 };
 function fail(key){
  if(key==='name')return name.value.trim().length<2;
  if(key==='email')return !email.value.trim()||!email.validity.valid;
  if(key==='phone')return !phoneData().valid;
  if(key==='interest')return !interest.value;
  if(key==='message')return message.value.trim().length<10;
  return !consent.checked;
 }
 function flag(key,error){
  const node=get('home-error-'+key);
  const peers=groups[key];for(const el of peers){if(error)el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid')}
  node.hidden=!error;node.textContent=error?translate(key,notes[key]):'';
  if(error)validation.add(key);else validation.delete(key);
 }
 function announce(state,key,fallback,data={},focus=false){
  lastStatus={state,key,fallback,data};
  status.hidden=false;status.dataset.state=state;status.textContent=interpolate(translate(key,fallback),data);
  if(focus)status.focus();
 }
 function refreshButton(){
  buttonLabel.textContent=pending?translate('loading','Sending…'):(window.SkyUI?.t('home.form.send','Send my request')||'Send my request');
 }
 function setBusy(active){
  pending=active;button.disabled=active;button.setAttribute('aria-busy',String(active));refreshButton();
 }
 for(const [key,fields] of Object.entries(groups))for(const field of fields)for(const event of ['input','change'])field.addEventListener(event,()=>{if(validation.has(key))flag(key,fail(key));});
 document.addEventListener('sky-language',()=>{for(const key of [...validation])flag(key,true);if(lastStatus)announce(lastStatus.state,lastStatus.key,lastStatus.fallback,lastStatus.data);refreshButton()});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending)return;
  const invalid=Object.keys(groups).filter(fail);
  for(const key of Object.keys(groups))flag(key,invalid.includes(key));
  if(invalid.length){
   announce('error','validation','Check the highlighted fields.');groups[invalid[0]][0].focus();return;
  }
  if(!requestId)requestId=uuid();
  setBusy(true);announce('loading','loading','Sending your request…');
  try{
   const number=phoneData();
   const service=interest.value;
   const category=service==='Technology & software'?'technology':'general';
   const result=await window.SkyBridge.enquiry({request_id:requestId,category,name:name.value.trim(),email:email.value.trim(),
     phone:number.text&&!number.text.startsWith('+')?'+'+number.text:number.text,service,message:message.value.trim(),website:form.elements.website.value,consent:consent.checked});
   if(typeof result?.reference!=='string'||!result.reference)throw Error('Response did not include a reference');
   form.reset();requestId='';
   announce('success','success','Request received. Your reference: {ref}.',{ref:result.reference},true);
  }catch(error){
   if(['TimeoutError','AbortError'].includes(error?.name))announce('error','timeout','The connection timed out. Retry this form; your request will not be duplicated.',{},true);
   else announce('error','error','We couldn’t send your request. Try again or reach us on WhatsApp.',{},true);
  }finally{setBusy(false)}
 });
}
if(new URLSearchParams(location.search).get('portal')==='open'){location.replace('account.html');return}
destinations();contact();
})();

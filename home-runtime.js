/* Public home: browse destinations without loading the authenticated account or checkout code. */
(()=>{
'use strict';
const $=id=>document.getElementById(id), cfg=window.SKYBRIDGE_CONFIG||{};
const data=window.SKYBRIDGE_VISA_DATA?.destinations||[];
const scripts=new Map();
function script(id){
 if(scripts.has(id))return scripts.get(id);
 const src=$('homeAssets')?.content.querySelector('[data-home-asset="'+id+'"]')?.getAttribute('src');
 if(!src)return Promise.reject(Error('Component unavailable'));
 const pending=new Promise((resolve,reject)=>{
  const node=document.createElement('script');node.src=src;
  node.onload=resolve;node.onerror=()=>{node.remove();reject(Error('Component could not load'));};
  document.head.append(node);
 }).catch(error=>{scripts.delete(id);throw error;});
 scripts.set(id,pending);return pending;
}
function near(nodes,work,margin='200px'){
 if(!('IntersectionObserver' in window)){nodes.forEach(work);return;}
 const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);work(entry.target);}}, {rootMargin:margin});
 nodes.forEach(node=>observer.observe(node));
}
function node(tag,value='',className=''){
 const el=document.createElement(tag);if(className)el.className=className;if(value)el.textContent=value;return el;
}
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',minimumFractionDigits:0,maximumFractionDigits:2});
function destinations(){
 const host=$('destinationCards');if(!host||!data.length)return;
 const cards=[];const amounts=new Map();const fragment=document.createDocumentFragment();
 for(const d of data){
  const article=node('article','','destination-card');
  const image=node('div','','destination-shade');
  const a=node('a','↗','destination-arrow');a.href='visa-'+encodeURIComponent(d.code)+'.html';a.setAttribute('aria-label','Explore '+d.name+' visa services');
  const content=node('div','','destination-content'),details=node('div','','destination-details');
  function fact(label,value){const out=node('span');out.append(node('small',label),node('strong',value));return out;}
  const price=fact('FEES FROM','Request a quote');
  amounts.set(d.code,price.querySelector('strong'));
  details.append(fact('SERVICE',d.enquiryOnly?'Consultation':'Visa services'),fact('STAY',d.days),price);
  content.append(node('span',d.flag,'flag'),node('h3',d.name.toUpperCase()),details);
  article.append(image,a,content);fragment.append(article);cards.push([article,d.image]);
 }
 host.replaceChildren(fragment);host.setAttribute('aria-busy','false');
 const assets=new Map(cards);
 near(cards.map(c=>c[0]),entry=>entry.style.setProperty('--dest-image','url('+JSON.stringify(assets.get(entry))+')'),'240px');
 // Cards and links remain useful even if the catalogue connection is slow.
 let priceRequest;
 const prices=()=>priceRequest??=loadPrices(host,amounts);
 near([host],prices,'240px');
 $('destinationSearch')?.addEventListener('focus',prices,{once:true});
}
async function loadPrices(host,amounts){
 try{
  if(!cfg.supabaseUrl||!cfg.supabaseAnonKey)return;
  const url=new URL('/rest/v1/visa_products',cfg.supabaseUrl);
  url.searchParams.set('select','destination_code,price_usd');
  url.searchParams.set('is_active','eq.true');
  const response=await fetch(url,{headers:{apikey:cfg.supabaseAnonKey},credentials:'omit',signal:AbortSignal.timeout(7500)});
  if(!response.ok)return;
  const best=new Map();
  for(const row of await response.json()){
   if(row.price_usd===null||row.price_usd==='')continue;
   const price=Number(row.price_usd);
   if(Number.isFinite(price)&&price>=0&&(!best.has(row.destination_code)||price<best.get(row.destination_code)))best.set(row.destination_code,price);
  }
  for(const [code,price] of best){
   const amount=amounts.get(code);if(!amount)continue;
   const estimate=node('small','','sb-currency');estimate.hidden=true;estimate.dataset.localUsd=String(price);
   amount.replaceChildren(document.createTextNode(usd.format(price).replace(/\.00$/,'')+' USD'),estimate);
  }
  if(best.size)await script('currency');
  window.SkyBridgeCurrency?.render(host);
 }catch{/* The destination details page can still be opened for the live quote. */}
}
function account(){
 const open=$('portalOpen'),close=$('portalClose'),dialog=$('portalDialog'),content=$('portalContent');
 if(!open||!dialog||!content)return;
 let active;
 const launch=()=>{
  if(active)return;
  open.setAttribute('aria-busy','true');
  const original=open.innerHTML;
  open.textContent='Opening…';
  active=Promise.resolve().then(async()=>{
   try{
    if(!cfg.supabaseUrl||!cfg.supabaseAnonKey)throw Error('Account unavailable');
    if(!window.SkyBridgeDB){
     if(!window.supabase)await script('sdk');
     window.SkyBridgeDB=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
    }
    await script('account');
    if(open.onclick===launch)throw Error('Account unavailable');
    if(!dialog.open)open.click();
   }catch{
    const heading=node('h2','Account service unavailable');
    const message=node('p','Could not open your account. Try again or contact Sky Bridge.');
    const a=node('a','Contact Sky Bridge','cp-btn');a.href='index.html#contact';
    content.replaceChildren(heading,message,a);
    if(close)close.onclick=()=>dialog.close();
    if(!dialog.open)dialog.showModal();
   }finally{
    active=null;open.removeAttribute('aria-busy');open.innerHTML=original;
   }
  });
 };
 open.onclick=launch;
 if(new URLSearchParams(location.search).get('portal')==='open')launch();
}
destinations();account();
})();

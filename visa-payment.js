(()=>{
'use strict';
async function invoke(body){
 const db=window.SkyBridgeDB;
 if(!db)throw new Error('Checkout is unavailable.');
 const {data,error}=await db.functions.invoke('skybridge-checkout',{body});
 if(error){
  let message;try{message=(await error.context.json())?.error}catch{}
  throw new Error(typeof message==='string'?message:'Unable to confirm checkout. Please try again.');
 }
 if(!data||data.reference!==body.reference||data.currency!=='usd')throw new Error('Unable to verify checkout.');
 return data;
}
function start(reference,amount,agreed){
 const cents=Math.round(Number(amount)*100);
 return invoke({action:'visa_start',reference,displayed_cents:cents,terms_version:agreed===true?'visa-2026-12-06-v1':null});
}
function checkout(url){
 const u=new URL(url);
 if(u.origin!=='https://checkout.stripe.com'||u.username||u.password||!u.pathname.startsWith('/c/pay/'))throw new Error('Invalid checkout link.');
 window.location.assign(u.href);
}
const state={
  paid:'Payment confirmed by Stripe. This is not visa approval.',
  awaiting_payment:'Payment hasn’t been completed.',
  pending:'Payment confirmation is pending.',
  expired:'This checkout expired. Contact Sky Bridge before paying again.',
  not_started:'Payment hasn’t been started.',
  refunded:'The application is marked refunded.',
};
const message=s=>state[s]||'Payment could not be confirmed.';
window.SkyBridgeVisaPayment={start,checkout,message};
document.addEventListener('DOMContentLoaded',async()=>{
 const area=document.querySelector('#vpPaymentReturn');
 const ref=new URLSearchParams(location.search).get('application');
 if(!area||!/^SB-[A-F0-9]{12}$/.test(ref||''))return;
 area.hidden=false;
 const caseUrl='visa-detail.html?application='+encodeURIComponent(ref);
 const trackerUrl='track-visa.html?reference='+encodeURIComponent(ref);
 const loginLink=area.querySelector('#vpSignIn');loginLink.href=trackerUrl;
 const status=area.querySelector('[role=status]'),resume=area.querySelector('#vpResume');
 status.textContent='Checking your payment…';
 const db=window.SkyBridgeDB;
 if(!db){status.textContent='Checkout is unavailable.';return}
 try{
 const {data:{session}}=await db.auth.getSession();
 if(!session){
  status.textContent='Sign in to your Sky Bridge account to check this payment.';
  loginLink.hidden=false;
  return;
 }
  const result=await invoke({action:'visa_status',reference:ref});
  status.textContent=message(result.status);
  const appLink=area.querySelector('#vpOpenApp');appLink.href=caseUrl;appLink.hidden=false;
  if(result.status==='paid'){
   area.querySelector('#vpTrackingNumber').textContent=ref;
   area.querySelector('#vpTrackApplication').href=trackerUrl;
   area.querySelector('#vpTracking').hidden=false;
  }
  if(result.status==='awaiting_payment'&&result.url){resume.hidden=false;resume.onclick=()=>checkout(result.url)}
 }catch(e){status.textContent=e.message}
});
})();

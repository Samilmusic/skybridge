(() => {
  'use strict';
  const db=window.SkyBridgeDB, form=document.querySelector('#stripeQuote');
  if(!db||!form)return;
  const panel=document.querySelector('#stripePayments'), status=document.querySelector('#stripeStatus');
  const result=document.querySelector('#stripeResult'), link=document.querySelector('#stripeCheckoutLink'), copy=document.querySelector('#stripeCopy');
  let generation=0;
  async function show(){
    const token=++generation;
    const {data:{user}}=await db.auth.getUser();
    const {data:staff}=user?await db.from('skybridge_staff').select('role').eq('user_id',user.id).maybeSingle():{data:null};
    if(token===generation){panel.hidden=staff?.role!=='admin'; if(panel.hidden)result.hidden=true;}
  }
  db.auth.onAuthStateChange(()=>setTimeout(show,0));show();
  function clear(){result.hidden=true;link.hidden=true;link.removeAttribute('href');copy.hidden=true;}
  const readiness=document.querySelector('#stripeReadiness'), readinessResult=document.querySelector('#stripeReadinessResult');
  readiness?.addEventListener('click',async()=>{
    readiness.disabled=true;readinessResult.textContent='Checking the live Stripe account…';
    try{
      const {data,error}=await db.functions.invoke('skybridge-checkout',{body:{action:'readiness'}});
      if(error){
        let reason;try{reason=(await error.context.json())?.error}catch{}
        readinessResult.textContent=typeof reason==='string'?reason:'Could not verify the account.';
        return;
      }
      const names={business:'Business services',visa:'Visa assistance',experience:'UAE experiences & reservations'};
      if(data?.live!==true||data?.charges_enabled!==true||!Array.isArray(data?.services))throw new Error('unexpected readiness');
      const selected=data.services.filter(s=>Object.hasOwn(names,s)).map(s=>names[s]);
      readinessResult.textContent=selected.length?'Stripe connection verified. Enabled in Sky Bridge: '+selected.join(', ')+'. No payment was made.':'Stripe account verified. No services have been enabled in Sky Bridge.';
    }catch{readinessResult.textContent='Could not verify the Stripe connection.'}
    finally{readiness.disabled=false;}
  });
  const enableVisa=document.querySelector('#enableVisaCheckout'), visaResult=document.querySelector('#enableVisaResult');
  enableVisa?.addEventListener('click',async()=>{
    enableVisa.disabled=true;visaResult.textContent='Setting up automatic payment confirmation…';
    try{
      const {data,error}=await db.functions.invoke('skybridge-checkout',{body:{action:'enable_visa_checkout',confirm:true}});
      if(error){let reason;try{reason=(await error.context.json())?.error}catch{};throw new Error(reason||'Visa checkout could not be enabled.')}
      if(data?.enabled!==true||data.currency!=='usd')throw new Error('Visa checkout could not be enabled.');
      visaResult.textContent='Direct visa checkout is live in USD. Customers can pay on the site. No payment was made.';
    }catch(e){visaResult.textContent=e.message}
    finally{enableVisa.disabled=false;}
  });
  form.addEventListener('input',clear);
  copy.addEventListener('click',async()=>{
    try {await navigator.clipboard.writeText(link.href);status.textContent='Checkout link copied.'}
    catch {status.textContent='Could not copy automatically. Copy the address from the link.'}
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();clear();
    const f=new FormData(form), action=e.submitter?.value==='check'?'check':'create';
    const reference=String(f.get('reference')||'').trim().toUpperCase();
    const amount=String(f.get('amount')||'').trim();
    if(!/^SB-(E-)?[A-F0-9]{12}$/.test(reference)){status.textContent='Enter a valid Sky Bridge request reference.';return}
    if(action==='create'&&(!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<2||Number(amount)>1000000)){
      status.textContent='Enter the agreed amount in AED, with up to two decimal places.';return;
    }
    if(action==='create'&&!f.get('quoted')){status.textContent='Confirm the agreed amount and service before creating a live link.';return}
    const payload={action,reference,kind:String(f.get('kind')||'')};
    if(action==='create'){
      const [whole,cents='']=amount.split('.');payload.amount_fils=Number(whole)*100+Number(cents.padEnd(2,'0'));
    }
    const buttons=[...form.querySelectorAll('button[type=submit]')];buttons.forEach(b=>b.disabled=true);
    const currentGeneration=generation;status.textContent='Checking Stripe…';
    try{
      const {data,error}=await db.functions.invoke('skybridge-checkout',{body:payload});
      if(currentGeneration!==generation)return;
      if(error){
        let reason;try{reason=(await error.context.json())?.error}catch{}
        status.textContent=typeof reason==='string'?reason:'Could not reach checkout. No payment was confirmed.';return;
      }
      const labels={paid:'Paid · confirmed by Stripe',expired:'Expired · reconcile before issuing another link',awaiting_payment:'Awaiting payment',pending:'Payment pending'};
      if(!Object.hasOwn(labels,data?.status))throw new Error('unexpected status');
      status.textContent=labels[data.status]+' · '+(data.currency==='usd'?'USD':'AED')+' '+(data.amount_fils/100).toFixed(2)+' · '+data.reference;
      if(data.url){
        const url=new URL(data.url);
        if(url.origin!=='https://checkout.stripe.com'||url.username||url.password||!url.pathname.startsWith('/c/pay/'))throw new Error('bad URL');
        link.href=url.href;link.hidden=false;copy.hidden=false;result.hidden=false;
      }
    }catch{clear();status.textContent='Could not confirm checkout. Check the request status before trying again.'}
    finally{buttons.forEach(b=>b.disabled=false)}
  });
})();

import { createClient } from '@supabase/supabase-js';
import { kinds, validInput, canQuote, checkoutParams, validateSession, sessionView, priceCents, canBuyVisa } from './core.mjs';
const allowedOrigins = new Set(['https://skybridgefze.com','https://www.skybridgefze.com']);
const env = (name:string) => Deno.env.get(name)?.trim() || '';
class StripeFailure extends Error { constructor(readonly http:number){super('Stripe request failed');} }
async function stripe(key:string, path:string, form?:URLSearchParams, idempotency?:string) {
  if (!/^\/(account|checkout\/sessions(?:\/cs_live_[A-Za-z0-9]+)?|webhook_endpoints(?:\/we_[A-Za-z0-9]+)?)$/.test(path)) throw new Error('bad route');
  const headers = new Headers({'Authorization':'Bearer '+key,'Accept':'application/json'});
  if(form)headers.set('Content-Type','application/x-www-form-urlencoded');
  if(idempotency)headers.set('Idempotency-Key',idempotency);
  const response=await fetch('https://api.stripe.com/v1'+path,{method:form?'POST':'GET',headers,body:form,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new StripeFailure(response.status);
  return await response.json();
}
Deno.serve(async req=>{
  const from=req.headers.get('origin')||'';
  const headers = new Headers({'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'});
  if(allowedOrigins.has(from))headers.set('Access-Control-Allow-Origin',from);
  const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
  if(from&&!allowedOrigins.has(from))return reply({error:'Origin not allowed'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'Use POST'},405);
  const authHeader=req.headers.get('Authorization')||'';
  if(!/^Bearer [^.\s]+\.[^.\s]+\.[^.\s]+$/.test(authHeader)) return reply({error:'Administrator sign-in required'},401);
  try {
    const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError}=await db.auth.getUser(authHeader.slice(7));
    if(authError||!user)return reply({error:'Administrator sign-in required'},401);
    const raw=await req.text();
    if(raw.length>1024)return reply({error:'Request too large'},413);
    let x;try{x=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
    const health=x?.action==='readiness';
    const setup=x?.action==='enable_visa_checkout';
    const customer=x?.action==='visa_start'||x?.action==='visa_status';
    const customerStart=x?.action==='visa_start';
    if(customer){
      if(!user.email_confirmed_at) return reply({error:'Verify your email before payment.'},403);
      if(typeof x.reference!=='string'||!/^SB-[A-F0-9]{12}$/.test(x.reference)||
        (customerStart&&(!Number.isSafeInteger(x.displayed_cents)||x.terms_version!=='visa-2026-12-06-v1')))return reply({error:'Check the request and confirm the payment terms.'},400);
    }else{
      const {data:staff,error:staffError}=await db.from('skybridge_staff').select('role').eq('user_id',user.id).maybeSingle();
      if(staffError||staff?.role!=='admin')return reply({error:'Administrator access required'},403);
      if(!health&&!setup&&!validInput(x))return reply({error:'Check reference, service and AED amount'},400);
    }
    const key=env('STRIPE_SECRET_KEY'), account=env('STRIPE_ACCOUNT_ID');
    const configIssues = [];
    const enabled = env('STRIPE_LIVE_ENABLED');
    if (enabled !== 'true') configIssues.push(enabled ? 'STRIPE_LIVE_ENABLED must be true' : 'STRIPE_LIVE_ENABLED is missing');
    if (!/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key)) configIssues.push(key ? 'STRIPE_SECRET_KEY must be a Live secret key (sk_live_ or rk_live_)' : 'STRIPE_SECRET_KEY is missing');
    if (!/^acct_[A-Za-z0-9]+$/.test(account)) configIssues.push(account ? 'STRIPE_ACCOUNT_ID must start with acct_' : 'STRIPE_ACCOUNT_ID is missing');
    if (configIssues.length) return reply({error:health ? configIssues.join('; ') : 'Live Stripe is not configured or enabled'},503);
    const services=[...new Set(env('STRIPE_APPROVED_SERVICES').split(',').map(v=>v.trim()).filter(v=>Object.hasOwn(kinds,v)))];
    const settings=()=>db.from('skybridge_visa_checkout_config').select('created_at,webhook_id').eq('stripe_account',account).maybeSingle();
    if((customerStart||setup)&&!services.includes('visa'))
      return reply({error:'Online visa checkout is not available.'},503);
    if(customerStart){
      const {data,error}=await settings();
      if(error||!data?.webhook_id)return reply({error:'Online visa checkout is not available yet. Your application was saved.'},503);
    }
    if(x.action==='create'&&!services.includes(x.kind))
      return reply({error:'This service is not enabled for live Stripe payments'},409);
    let application;
    if(customer){
      const {data,error}=await db.from('visa_applications').select('reference,visa_product_id,destination_country,applicant_count,price_usd,currency,status,payment_status').eq('reference',x.reference).eq('user_id',user.id).maybeSingle();
      if(error)throw error;
      if(!data)return reply({error:'Application not found in this account.'},404);
      application=data;
      if(application.payment_status==='refunded')return reply({reference:x.reference,status:'refunded',currency:'usd',url:null});
    }
    const merchant=await stripe(key,'/account');
    if(merchant?.id!==account) return reply({error:'Stripe key belongs to a different account than STRIPE_ACCOUNT_ID'},409);
    if(merchant?.charges_enabled!==true) return reply({error:'Stripe reports charges are not enabled for this account'},409);
    if(setup){
      if(x.confirm!==true)return reply({error:'Confirm that customers can buy visa assistance directly in USD.'},400);
      // This is a fixed Stripe endpoint and one fixed event, never an admin-provided URL.
      const endpoint=env('SUPABASE_URL').replace(/\/$/,'')+'/functions/v1/skybridge-visa-webhook';
      if(endpoint!=='https://fmgyezxxxvzhwmqlkabt.supabase.co/functions/v1/skybridge-visa-webhook')
        return reply({error:'Webhook destination did not match the Sky Bridge project.'},409);
      const cfg=db.from('skybridge_visa_checkout_config');
      const seed=await cfg.upsert({stripe_account:account},{onConflict:'stripe_account',ignoreDuplicates:true});
      if(seed.error)throw seed.error;
      const found=await settings();
      if(found.error||!found.data)throw new Error('settings missing');
      const row=found.data;
      if(row.webhook_id){
        const existing=await stripe(key,'/webhook_endpoints/'+row.webhook_id);
        if(existing.url!==endpoint||existing.status!=='enabled'||existing.livemode!==true||!existing.enabled_events?.includes('checkout.session.completed'))
          return reply({error:'The registered Stripe webhook is disabled or changed. Check Stripe before accepting payments.'},409);
      }else{
        const age=Date.now()-Date.parse(row.created_at);
        if(!Number.isFinite(age)||age< -60000||age>23*60*60*1000)
          return reply({error:'Setup is no longer safe to retry automatically. Reconcile the webhook in Stripe.'},409);
        const params=new URLSearchParams({url:endpoint,'enabled_events[0]':'checkout.session.completed',description:'Sky Bridge visa payment confirmation'});
        const hook=await stripe(key,'/webhook_endpoints',params,'skybridge-visa-webhook-v1/'+account);
        if(hook.url!==endpoint||hook.status!=='enabled'||hook.livemode!==true||!/^we_[A-Za-z0-9]+$/.test(hook.id)||!/^whsec_[A-Za-z0-9]+$/.test(hook.secret))
          throw new Error('unexpected webhook');
        const saved=await cfg.update({webhook_id:hook.id,webhook_secret:hook.secret}).eq('stripe_account',account).is('webhook_id',null);
        if(saved.error)throw saved.error;
        const check=await settings();
        if(check.error||check.data?.webhook_id!==hook.id)throw new Error('webhook not saved');
      }
      return reply({enabled:true,currency:'usd'});
    }
    if(health) return reply({ready:services.length>0, services, live:true, charges_enabled:true});
    const table=db.from('skybridge_checkout_quotes');
    const lookup=()=>db.from('skybridge_checkout_quotes').select('*').eq('reference',x.reference).maybeSingle();
    let {data:q,error:readError}=await lookup();
    if(readError)throw new Error('payment store unavailable');
    if(customer){
      if(q?.currency==='aed')return reply({error:'A separate quote already exists. Contact Sky Bridge to avoid double payment.'},409);
      if(!q&&!customerStart)return reply({reference:x.reference,status:'not_started',currency:'usd',url:null});
      if(!q&&customerStart){
        const p=await db.from('visa_products').select('price_usd,destination_code,is_active').eq('id',application.visa_product_id).maybeSingle();
        if(p.error)throw p.error;
        if(!canBuyVisa(application,p.data)||priceCents(application.price_usd)!==x.displayed_cents)
          return reply({error:'The price or availability changed. Review the current visa options before paying.'},409);
        const {error}=await table.upsert({reference:x.reference,kind:'visa',currency:'usd',terms_version:'visa-2026-12-06-v1',amount_fils:priceCents(application.price_usd),stripe_account:account,created_by:user.id},{onConflict:'reference',ignoreDuplicates:true});
        if(error)throw error;
        const row=await lookup();if(row.error||!row.data)throw new Error('checkout reservation failed');q=row.data;
      }
      if(!q||q.kind!=='visa'||q.currency!=='usd'||q.created_by!==user.id||
         (customerStart&&q.amount_fils!==x.displayed_cents))return reply({error:'Checkout details no longer match. Contact Sky Bridge.'},409);
      if(customerStart&&!q.session_id&&!['received','reviewing','documents_required'].includes(application.status))
        return reply({error:'This application is no longer open for online payment.'},409);
      if(!customerStart&&!q.session_id)return reply({reference:x.reference,status:'not_started',currency:'usd',url:null});
    }
    if(!q && x.action==='check')return reply({error:'No checkout exists for this reference'},404);
    if(!q){
      const visa=x.kind==='visa';
      const query=db.from(visa?'visa_applications':'website_enquiries').select(visa?'reference,status':'reference,status,category,service');
      const {data:order,error:requestError}=await query.eq('reference',x.reference).maybeSingle();
      if(requestError)throw new Error('request lookup failed');
      if(!canQuote(x.kind,order))return reply({error:'No matching reviewed request for this service'},409);
      const {error:insertError}=await table.upsert({reference:x.reference,kind:x.kind,amount_fils:x.amount_fils,stripe_account:account,created_by:user.id},{onConflict:'reference',ignoreDuplicates:true});
      if(insertError)throw new Error('quote reservation failed');
      const row=await lookup();if(row.error||!row.data)throw new Error('quote not found');q=row.data;
    }
    if(q.kind!==(customer?'visa':x.kind)||q.stripe_account!==account)return reply({error:'Existing checkout does not match this service/account'},409);
    if(x.action==='create'&&(q.currency==='usd'||q.amount_fils!==x.amount_fils))return reply({error:'This request already has a different quote. Check it before any change.'},409);
    let s;
    if(q.session_id){
      s=await stripe(key,'/checkout/sessions/'+q.session_id);
    }else{
      if(x.action==='check'||(customer&&!customerStart))return reply({error:'Checkout creation has not finished; do not make a second request reference'},409);
      const age=Date.now()-Date.parse(q.created_at);
      if(!Number.isFinite(age)||age< -60000||age>22*60*60*1000) return reply({error:'Quote is no longer safe to retry. Reconcile it in Stripe first.'},409);
      s=await stripe(key,'/checkout/sessions',checkoutParams(q),'skybridge-live-quote/'+q.reference);
      if(!validateSession(s,q))throw new Error('session mismatch');
      const {error:saveError}=await db.from('skybridge_checkout_quotes').update({session_id:s.id}).eq('reference',q.reference).is('session_id',null);
      if(saveError)throw new Error('session save failed');
    }
    const view=sessionView(s,q);
    if(q.currency==='usd'&&(view.status==='paid'||view.status==='awaiting_payment')){
      const {error}=await db.from('visa_applications').update({payment_status:view.status==='paid'?'paid':'pending'}).eq('reference',q.reference).in('payment_status',view.status==='paid'?['not_available','pending']:['not_available']);
      if(error)throw error;
    }
    if(customer&&!['received','reviewing','documents_required'].includes(application.status))view.url=null;
    return reply(view);
  }catch(e){
    return reply({error:e instanceof StripeFailure?'Stripe did not accept the request. Verify the account and key permissions (including Webhook Endpoints for setup).':'Unable to confirm checkout. No payment status was inferred.'},502);
  }
});

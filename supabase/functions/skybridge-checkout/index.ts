import { createClient } from '@supabase/supabase-js';
import { kinds, validInput, canQuote, checkoutParams, validateSession, sessionView } from './core.mjs';
const allowedOrigins = new Set(['https://skybridgefze.com','https://www.skybridgefze.com']);
const env = (name:string) => Deno.env.get(name)?.trim() || '';
class StripeFailure extends Error { constructor(readonly http:number){super('Stripe request failed');} }
async function stripe(key:string, path:string, form?:URLSearchParams, idempotency?:string) {
  if (!/^\/(account|checkout\/sessions(?:\/cs_live_[A-Za-z0-9]+)?)$/.test(path)) throw new Error('bad route');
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
    const {data:staff,error:staffError}=await db.from('skybridge_staff').select('role').eq('user_id',user.id).maybeSingle();
    if(staffError||staff?.role!=='admin')return reply({error:'Administrator access required'},403);
    const raw=await req.text();
    if(raw.length>1024)return reply({error:'Request too large'},413);
    let x;try{x=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
    const health = x?.action==='readiness';
    if(!health&&!validInput(x))return reply({error:'Check reference, service and AED amount'},400);
    const key=env('STRIPE_SECRET_KEY'), account=env('STRIPE_ACCOUNT_ID');
    if(env('STRIPE_LIVE_ENABLED')!=='true'||!(/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key))||!/^acct_[A-Za-z0-9]+$/.test(account))
      return reply({error:'Live Stripe is not configured or enabled'},503);
    const services = [...new Set(env('STRIPE_APPROVED_SERVICES').split(',').map(v=>v.trim()).filter(v=>Object.hasOwn(kinds,v)))];
    if(x.action==='create'&&!services.includes(x.kind))
      return reply({error:'This service is not enabled for live Stripe payments'},409);
    const merchant=await stripe(key,'/account');
    if(merchant?.id!==account) return reply({error:'Stripe key belongs to a different account than STRIPE_ACCOUNT_ID'},409);
    if(merchant?.charges_enabled!==true) return reply({error:'Stripe reports charges are not enabled for this account'},409);
    if(health) return reply({ready:services.length>0, services, live:true, charges_enabled:true});
    const table=db.from('skybridge_checkout_quotes');
    const lookup=()=>db.from('skybridge_checkout_quotes').select('*').eq('reference',x.reference).maybeSingle();
    let {data:q,error:readError}=await lookup();
    if(readError)throw new Error('payment store unavailable');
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
    if(q.kind!==x.kind||q.stripe_account!==account)return reply({error:'Existing checkout does not match this service/account'},409);
    if(x.action==='create'&&q.amount_fils!==x.amount_fils)return reply({error:'This request already has a different quote. Check it before any change.'},409);
    let s;
    if(q.session_id){
      s=await stripe(key,'/checkout/sessions/'+q.session_id);
    }else{
      if(x.action==='check')return reply({error:'Checkout creation has not finished; do not make a second request reference'},409);
      const age=Date.now()-Date.parse(q.created_at);
      if(!Number.isFinite(age)||age< -60000||age>22*60*60*1000) return reply({error:'Quote is no longer safe to retry. Reconcile it in Stripe first.'},409);
      s=await stripe(key,'/checkout/sessions',checkoutParams(q),'skybridge-live-quote/'+q.reference);
      if(!validateSession(s,q))throw new Error('session mismatch');
      const {error:saveError}=await db.from('skybridge_checkout_quotes').update({session_id:s.id}).eq('reference',q.reference).is('session_id',null);
      if(saveError)throw new Error('session save failed');
    }
    return reply(sessionView(s,q));
  }catch(e){
    return reply({error:e instanceof StripeFailure?'Stripe did not accept the request. Verify the account and key permissions.':'Unable to confirm checkout. No payment status was inferred.'},502);
  }
});

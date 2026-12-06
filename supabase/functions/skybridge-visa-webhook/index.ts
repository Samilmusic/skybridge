import { createClient } from '@supabase/supabase-js';
import { validateSession } from '../skybridge-checkout/core.mjs';
import { signedStripePayload } from './signature.mjs';
import { visaReceipt } from './receipt.mjs';
const value=(name:string)=>Deno.env.get(name)?.trim()||'';
function reply(status:number){return new Response(null,{status,headers:{'Cache-Control':'no-store'}});}
Deno.serve(async req=>{
  if(req.method!=='POST')return reply(405);

  try{
    const signature=req.headers.get('Stripe-Signature');
    if(!signature||signature.length>2048)return reply(400);
    const raw=await req.text();
    if(raw.length>256000)return reply(400);
    const db=createClient(value('SUPABASE_URL'),value('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
    const config=await db.from('skybridge_visa_checkout_config').select('webhook_secret').eq('stripe_account',value('STRIPE_ACCOUNT_ID')).maybeSingle();
    if(config.error||!config.data?.webhook_secret)return reply(503);
    if(!await signedStripePayload(raw,signature,config.data.webhook_secret))return reply(400);
    let event;try{event=JSON.parse(raw)}catch{return reply(400)}
    if(event.livemode!==true||event.type!=='checkout.session.completed')return reply(204);
    const s=event.data?.object;
    const ref=s?.client_reference_id;
    if(s?.payment_status!=='paid'||s.currency!=='usd'||s.metadata?.skybridge_kind!=='visa'||typeof ref!=='string'||!/^SB-[A-F0-9]{12}$/.test(ref))return reply(204);
    const {data:q,error}=await db.from('skybridge_checkout_quotes').select('reference,kind,amount_fils,currency,stripe_account,session_id').eq('reference',ref).maybeSingle();
    if(error)return reply(503);
    if(!q||q.currency!=='usd')return reply(204);
    if(!q.session_id)return reply(503);
    if(q.stripe_account!==value('STRIPE_ACCOUNT_ID')||(event.account&&event.account!==q.stripe_account)||!validateSession(s,q))return reply(400);
    const update=await db.from('visa_applications').update({payment_status:'paid'}).eq('reference',ref).in('payment_status',['not_available','pending']);
    if(update.error)return reply(503);

    // Stripe can retry this webhook. The ledger is written before emailing, the Resend key
    // deduplicates concurrent deliveries, and ambiguous sends are never retried past that window.
    const ledger=db.from('skybridge_visa_receipt_email');
    const lookup=()=>db.from('skybridge_visa_receipt_email').select('recipient,created_at,sent_at').eq('reference',ref).maybeSingle();
    let email=await lookup();
    if(email.error)return reply(503);
    if(email.data?.sent_at)return reply(204);
    const app=await db.from('visa_applications').select('user_id,payment_status').eq('reference',ref).maybeSingle();
    if(app.error)return reply(503);
    if(app.data?.payment_status!=='paid')return reply(204);
    if(!email.data){
      const owner=await db.auth.admin.getUserById(app.data.user_id);
      if(owner.error)return reply(503);
      const recipient=owner.data.user?.email;
      if(!recipient||!owner.data.user?.email_confirmed_at)return reply(204);
      const queued=await ledger.upsert({reference:ref,recipient},{onConflict:'reference',ignoreDuplicates:true});
      if(queued.error)return reply(503);
      email=await lookup();
      if(email.error||!email.data)return reply(503);
      if(email.data.sent_at)return reply(204);
    }
    const age=Date.now()-Date.parse(email.data.created_at);
    if(!Number.isFinite(age)||age< -60000||age>23*60*60*1000)return reply(503);
    const key=value('RESEND_API_KEY'),from=value('RESEND_FROM_EMAIL');
    if(!key||!from)return reply(503);
    // Only the verified customer account receives a receipt. No passport or contact details are emailed.
    const result=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',
      signal:AbortSignal.timeout(7500),
      headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'skybridge-visa-receipt-v1/'+ref},
      body:JSON.stringify({from,to:[email.data.recipient],...visaReceipt(ref,q.amount_fils)})});
    if(!result.ok)return reply(503);
    const data=await result.json();
    if(typeof data.id!=='string'||!/^[a-f0-9-]{36}$/i.test(data.id))return reply(503);
    const sent=await ledger.update({recipient:null,message_id:data.id,sent_at:new Date().toISOString()}).eq('reference',ref).is('sent_at',null);
    return reply(sent.error?503:204);
  }catch{return reply(503)}
});

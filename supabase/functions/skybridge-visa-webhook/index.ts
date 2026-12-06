import { createClient } from '@supabase/supabase-js';
import { validateSession } from '../skybridge-checkout/core.mjs';
import { signedStripePayload } from './signature.mjs';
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
    return reply(update.error?503:204);
  }catch{return reply(503)}
});

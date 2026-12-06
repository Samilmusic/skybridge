import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHmac} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=process.cwd()+'/supabase/functions/';
const {validateSession}=await import(pathToFileURL(root+'skybridge-checkout/core.mjs'));
const {signedStripePayload}=await import(pathToFileURL(root+'skybridge-visa-webhook/signature.mjs'));
const {visaReceipt}=await import(pathToFileURL(root+'skybridge-visa-webhook/receipt.mjs'));
const text=fs.readFileSync(root+'skybridge-visa-webhook/index.ts','utf8').replace(/^import .*\n/gm,'').replace(':string)',')').replace(':number)',')');
const reference='SB-111AAA222BBB', amount=13900, account='acct_A', secret='whsec_mock', sid='cs_live_mock1';
const mockEnv={STRIPE_ACCOUNT_ID:account,RESEND_API_KEY:'mock',RESEND_FROM_EMAIL:'test@example.invalid'};
let server, ledger=null, status='pending', sends=[], failNext=true;
function createClient(){return {
 auth:{admin:{getUserById:async()=>({data:{user:{email:'verified@example.invalid',email_confirmed_at:'2026-12-01'}}})}},
 from(table){
  const q={select:()=>q,eq:()=>q,in:async()=>{status='paid';return {}},
  maybeSingle:async()=>({data:({
  skybridge_visa_checkout_config:{webhook_secret:secret},
  skybridge_checkout_quotes:{reference,kind:'visa',amount_fils:amount,currency:'usd',stripe_account:account,session_id:sid},
  visa_applications:{user_id:'owner',payment_status:status},
  skybridge_visa_receipt_email:ledger,
  })[table]}),
  upsert:async(data)=>{ledger={...data,created_at:new Date().toISOString(),sent_at:null};return {}},
  update:data=>{const eq=()=>({in:q.in,is:async()=>{ledger={...ledger,...data};return {}}});return {eq}}
  };return q;
 }
}}
const fakeDeno={env:{get:name=>mockEnv[name]},serve(fn){server=fn}};
async function fakeFetch(url,o){
 assert.equal(url,'https://api.resend.com/emails');
 sends.push([o.headers['Idempotency-Key'],JSON.parse(o.body)]);
 if(failNext){failNext=false;return new Response(null,{status:503})}
 return Response.json({id:'b94d78e0-5095-4e9f-9007-be97a4479a09'});
}
new Function('Deno','createClient','validateSession','signedStripePayload','visaReceipt','fetch',text)(fakeDeno,createClient,validateSession,signedStripePayload,visaReceipt,fakeFetch);
function req(paid=true,bad=false){
 const raw=JSON.stringify({livemode:true,type:'checkout.session.completed',data:{object:{id:sid,livemode:true,mode:'payment',payment_status:paid?'paid':'unpaid',client_reference_id:reference,amount_total:amount,currency:'usd',metadata:{skybridge_kind:'visa',skybridge_reference:reference}}}});
 const t=Math.floor(Date.now()/1000),h=createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
 return new Request('https://example.invalid',{method:'POST',body:raw,headers:{'Stripe-Signature':bad?'bad':'t='+t+',v1='+h}});
}
assert.equal((await server(req(true,true))).status,400);
assert.equal((await server(req(false))).status,204);assert.equal(status,'pending');assert.equal(sends.length,0);
assert.equal((await server(req())).status,503);assert.equal(status,'paid');
assert.equal((await server(req())).status,204);assert.equal((await server(req())).status,204);
assert.deepEqual(sends.map(s=>s[0]),Array(2).fill('skybridge-visa-receipt-v1/'+reference));
assert.deepEqual(sends[1][1].to,['verified@example.invalid']);assert.equal(ledger.recipient,null);
assert.match(sends[1][1].text,/139.00 USD/);
console.log('PASS: signed paid event, retry with one idempotency key, verified recipient, no second delivery');

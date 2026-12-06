(()=>{
'use strict';
const validRef=value=>/^SB-[A-F0-9]{12}$/.test(value);
const stages={
 received:{label:'Application received',help:'Sky Bridge has received your application and will review it.',step:0},
 reviewing:{label:'Under review',help:'Sky Bridge is checking your application and supporting documents.',step:1},
 documents_required:{label:'Documents needed',help:'Open your application to upload documents or contact Sky Bridge for the exact items needed.',step:1},
 processing:{label:'In processing',help:'Your case is being processed. Sky Bridge will update this page when the status changes.',step:2},
 approved:{label:'Approved',help:'Sky Bridge has marked your application approved. Check with Sky Bridge for your official documents and travel instructions.',step:3,outcome:true},
 rejected:{label:'Not approved',help:'Sky Bridge has marked this case not approved. Contact Sky Bridge for details and any next steps.',step:3,outcome:true},
 cancelled:{label:'Cancelled',help:'This application is closed. Contact Sky Bridge if you need to reopen the case or discuss a payment.',step:3,outcome:true},
};
const payments={
 paid:'Payment confirmed',
 pending:'Payment not yet confirmed',
 refunded:'Refund recorded',
 not_available:'No payment confirmed in this portal',
};
document.addEventListener('DOMContentLoaded',async()=>{
 const el=id=>document.getElementById(id);
 const db=window.SkyBridgeDB, form=el('trackForm'), auth=el('trackSignIn'), result=el('caseDetails'), message=el('trackMessage'), input=el('trackReference');
 const initial=(new URLSearchParams(location.search).get('reference')||'').trim().toUpperCase();
 if(validRef(initial))input.value=initial;
 let seq=0, owner=null;
 const inform=text=>message.textContent=text;
 function signInState(){
  ++seq;owner=null;result.hidden=true;form.hidden=true;auth.hidden=false;
  el('trackPassword').value='';inform('Sign in to see the status of an application in your account.');
 }
 function render(data){
  const state=Object.hasOwn(stages,data.status)?stages[data.status]:{label:'Update unavailable',help:'Contact Sky Bridge for help checking your status.',step:-1};
  el('caseReference').textContent='Tracking number: '+data.reference;
  el('caseStatus').textContent=state.label;
  el('caseExplanation').textContent=state.help;
  el('casePayment').textContent=Object.hasOwn(payments,data.payment_status)?payments[data.payment_status]:'Payment status unavailable';
  el('caseOpen').href='visa-detail.html?application='+encodeURIComponent(data.reference);
  const steps=el('caseSteps');steps.replaceChildren();
  if(state.step>=0) ['Received','Review','Processing',state.outcome?state.label:'Outcome'].forEach((label,i)=>{
   const row=document.createElement('li');row.textContent=label;if(i===state.step)row.setAttribute('aria-current','step');steps.append(row);
  });
  // A terminal decision can occur before earlier stages; this is not a completed-stage history.
  result.hidden=false;inform('');el('caseStatus').focus();
 }
 async function lookup(){
  const request=++seq, ref=input.value.trim().toUpperCase();
  input.value=ref;result.hidden=true;
  if(!validRef(ref)){inform('Enter the full tracking number beginning with SB-.');return;}
  if(!owner){signInState();return;}
  inform('Checking your application…');
  const button=form.querySelector('button[type=submit]');button.disabled=true;
  try{
   const {data,error}=await db.from('visa_applications').select('reference,status,payment_status').eq('reference',ref).eq('user_id',owner).maybeSingle();
   if(request!==seq)return;
   if(error){inform('Status could not be loaded. Please try again.');return;}
   if(!data||data.reference!==ref){inform('No matching application was found in this account.');return;}
   render(data);
  }catch{if(request===seq)inform('Status could not be loaded. Please try again.');}
  finally{button.disabled=false;}
 }
 async function signedIn(user){
  if(!user?.id){signInState();return;}
  owner=user.id;auth.hidden=true;form.hidden=false;el('trackPassword').value='';
  inform('');
  if(validRef(input.value.trim().toUpperCase()))await lookup();
 }
 if(!db){inform('The tracking service is unavailable. Please try again later.');return;}
 form.onsubmit=e=>{e.preventDefault();void lookup();};
 auth.onsubmit=async e=>{
  e.preventDefault();const button=auth.querySelector('button');button.disabled=true;inform('Signing in…');
  try{
   const {data,error}=await db.auth.signInWithPassword({email:el('trackEmail').value.trim(),password:el('trackPassword').value});
   if(error||!data.user){inform('Sign-in failed. Check your email and password, then try again.');return;}
   await signedIn(data.user);
  }catch{inform('Sign-in is temporarily unavailable. Please try again.');}
  finally{button.disabled=false;el('trackPassword').value='';}
 };
 el('trackSignOut').onclick=async()=>{
  signInState();
  try{const {error}=await db.auth.signOut();if(error)inform('Sign-out could not complete. Close this page on a shared device.');}
  catch{inform('Sign-out could not complete. Close this page on a shared device.');}
 };
 db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')signInState();});
 try{const {data}=await db.auth.getUser();await signedIn(data?.user);}
 catch{signInState();}
});
})();

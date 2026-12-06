/* Customer portal. Never put private Supabase credentials in client code. */
(()=>{
'use strict';
const $=(selector,root=document)=>root.querySelector(selector);
const api=window.SkyBridgeDB;
const state={user:null,cases:[],view:'overview',generation:0};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
 home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-6h6v6"/>',
 visa:'<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3.4"/><path d="M8.6 10h6.8M12 6.6c-1 2.3-1 4.5 0 6.8M9 17h6"/>',
 spark:'<path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9zM20 3v4m-2-2h4"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 track:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
};
const ico=name=>'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
const status={
 received:'Received',reviewing:'In review',documents_required:'Documents needed',processing:'In processing',
 approved:'Approved',rejected:'Not approved',cancelled:'Cancelled',
};
const payment={paid:'Payment confirmed',pending:'Payment pending',refunded:'Refund recorded'};
const terminal=new Set(['approved','rejected','cancelled']);
const visaRef=/^SB-[A-F0-9]{12}$/;
const names=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});
function country(value){
 const v=String(value||'');
 if(v.toLowerCase()==='eu')return 'Europe / Schengen';
 return /^[a-z]{2}$/i.test(v)?names.of(v.toUpperCase())||v:v||'Visa application';
}
function notify(text,err=false){
 const e=$('#appNotice');
 if(e){e.textContent=text;e.dataset.error=err?'true':'false';}
}
function valid(request){return request===state.generation&&!!$('#portalDialog')?.open;}
function nav(view){
 return '<nav class="cp-nav" aria-label="Customer portal navigation">'+
 '<button type="button" class="cp-nav-item" data-cp-view="overview" '+(view==='overview'?'aria-current="page"':'')+'>'+ico('home')+'<span>Overview</span></button>'+
 '<button type="button" class="cp-nav-item" data-cp-view="visas" '+(view==='visas'?'aria-current="page"':'')+'>'+ico('visa')+'<span>My visas</span></button>'+
 '<a href="fun.html" class="cp-nav-item">'+ico('spark')+'<span>Explore</span></a></nav>';
}
function renderSignIn(){
 const host=$('#portalContent');
 if(!host)return;
 host.innerHTML='<div class="cp-auth"><div class="cp-auth-intro"><span class="cp-kicker">YOUR TRAVEL ACCOUNT</span><h1>Welcome to <br>Sky Bridge</h1><p>Apply for a visa, follow your progress and manage your travel documents.</p><span class="cp-auth-icon">'+ico('visa')+'</span></div>'+
 '<form id="loginForm" aria-label="Sign in to your account"><h2>Sign in</h2><label for="cpEmail">Email address</label><input id="cpEmail" name="email" type="email" placeholder="you@example.com" required autocomplete="username" maxlength="254">'+
 '<div class="cp-input-label"><label for="cpPassword">Password</label><a href="reset-password.html">Forgot password?</a></div><input id="cpPassword" name="password" type="password" required autocomplete="current-password">'+
 '<button class="cp-btn cp-primary" type="submit">Sign in '+ico('arrow')+'</button><p id="appNotice" role="status"></p>'+
 '<div class="cp-signup"><span>New to Sky Bridge?</span><button class="cp-text-button" type="button" id="signupBtn">Create an account</button></div></form></div>';
 const form=$('#loginForm');
 form.onsubmit=e=>{e.preventDefault();void authenticate(form,false);};
 $('#signupBtn').onclick=()=>renderSignUp(form.elements.email.value);
}
function renderSignUp(email){
 const host=$('#portalContent');
 if(!host)return;
 host.innerHTML='<div class="cp-auth cp-auth-single"><form id="loginForm" aria-label="Create a Sky Bridge account"><span class="cp-kicker">YOUR TRAVEL ACCOUNT</span><h2>Create an account</h2>'+
 '<p>Use the email you want to use for your visa applications.</p>'+
 '<label for="cpEmail">Email address</label><input id="cpEmail" name="email" type="email" value="'+esc(email)+'" required autocomplete="username" maxlength="254">'+
 '<label for="cpPassword">Password <small>(8 characters minimum)</small></label><input id="cpPassword" name="password" type="password" required minlength="8" autocomplete="new-password">'+
 '<button class="cp-btn cp-primary" type="submit">Create account '+ico('arrow')+'</button><p id="appNotice" role="status"></p>'+
 '<div class="cp-signup"><button class="cp-text-button" type="button" id="backToLogin">Back to sign in</button></div></form></div>';
 const form=$('#loginForm');
 form.onsubmit=e=>{e.preventDefault();void authenticate(form,true);};
 $('#backToLogin').onclick=()=>{const value=form.elements.email.value;renderSignIn();$('#cpEmail').value=value;$('#cpEmail').focus();};
 $('#cpEmail').focus();
}
async function authenticate(form,signup){
 if(!api||!form.reportValidity())return;
 const generation=state.generation;
 const button=$('button[type=submit]',form);button.disabled=true;
 try{
  const fields=new FormData(form), email=String(fields.get('email')).trim(), password=fields.get('password');
  notify(signup?'Creating your account…':'Signing in…');
  const {data,error}=signup?await api.auth.signUp({email,password}):await api.auth.signInWithPassword({email,password});
  if(!valid(generation))return;
  if(error){notify(error.message||'Unable to sign in. Try again.',true);return;}
  if(signup&&!data?.session){notify('Check your email to confirm your account, then sign in here.');return;}
  void loadPortal();
 }catch{if(valid(generation))notify('We could not connect. Try again.',true);}
 finally{button.disabled=false;}
}
function appCard(a){
 const reference=String(a.reference||'');
 if(!visaRef.test(reference))return '';
 const code=encodeURIComponent(reference), st=Object.hasOwn(status,a.status)?status[a.status]:'Status unavailable';
 const pay=Object.hasOwn(payment,a.payment_status)?payment[a.payment_status]:'';
 const tone=a.status==='documents_required'?'hold':a.status==='approved'?'success':'neutral';
 return '<article class="cp-case"><div class="cp-case-top"><div><span class="cp-icon cp-case-icon">'+ico('visa')+'</span><div><h3>'+esc(country(a.destination_country))+'</h3><p>'+esc(reference)+'</p></div></div>'+
 '<span class="cp-tag cp-'+tone+'">'+st+'</span></div>'+
 '<div class="cp-case-actions"><a class="cp-btn cp-case-track" href="track-visa.html?reference='+code+'">Track status '+ico('arrow')+'</a>'+
 '<a href="visa-detail.html?application='+code+'">'+(a.status==='documents_required'?'Upload documents':'Application &amp; documents')+'</a>'+
 (pay?'<a class="cp-pay-link" href="payment-return.html?application='+code+'">'+pay+'</a>':'')+'</div></article>';
}
function viewDashboard(view=state.view,focus=false){
 const host=$('#portalContent');
 if(!host||!state.user)return;
 state.view=view;
 const active=state.cases.filter(a=>!terminal.has(a.status)).sort((a,b)=>Number(b.status==='documents_required')-Number(a.status==='documents_required'));
 const priority=active.length?active:state.cases;
 const all=view==='visas';
 const items=(all?state.cases:priority.slice(0,2)).map(appCard).join('');
 host.innerHTML='<div class="cp-app"><div class="cp-body"><div class="cp-hero">'+
 '<div><span class="cp-kicker">SKY BRIDGE ACCOUNT</span><h1 id="cpPageTitle" tabindex="-1">'+(all?'My visas':'Your travel dashboard')+'</h1>'+
 '<p>'+esc(state.user.email||'Manage your applications in one place.')+'</p></div><button class="cp-signout" type="button" id="logoutBtn">Sign out</button></div>'+
 (all?'':'<section class="cp-quick" aria-label="Quick actions">'+
 '<button type="button" class="cp-tile cp-tile-primary" data-cp-apply><span class="cp-icon">'+ico('visa')+'</span><span><strong>Apply for a visa</strong><small>Choose your destination</small></span>'+ico('arrow')+'</button>'+
 '<a class="cp-tile" href="track-visa.html"><span class="cp-icon">'+ico('track')+'</span><span><strong>Track a visa</strong><small>Use a tracking number</small></span>'+ico('arrow')+'</a>'+
 '<a class="cp-tile" href="fun.html"><span class="cp-icon">'+ico('spark')+'</span><span><strong>Browse experiences</strong><small>Things to do in the UAE</small></span>'+ico('arrow')+'</a></section>')+
 '<section class="cp-cases" aria-labelledby="cpCaseSection"><header><h2 id="cpCaseSection">'+(all?'Your applications':'Recent applications')+'</h2>'+
 (!all&&state.cases.length?'<button type="button" class="cp-text-button" data-cp-view="visas">See all</button>':'')+
 '</header>'+(items||'<div class="cp-empty"><span class="cp-icon">'+ico('visa')+'</span><h3>No applications yet</h3><p>Your visa applications and updates will appear here.</p><button type="button" class="cp-btn cp-primary" data-cp-apply>Choose a destination '+ico('arrow')+'</button></div>')+
 (all&&items?'<button type="button" class="cp-btn cp-primary cp-new" data-cp-apply>Start another application '+ico('arrow')+'</button>':'')+
 '</section><p id="appNotice" role="status"></p></div>'+nav(view)+'</div>';
 host.querySelectorAll('[data-cp-view]').forEach(b=>b.onclick=()=>viewDashboard(b.dataset.cpView,true));
 host.querySelectorAll('[data-cp-apply]').forEach(b=>b.onclick=()=>{
  $('#portalDialog')?.close();const section=$('#destinations');if(!section)return;
  section.tabIndex=-1;section.focus({preventScroll:true});
  section.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
 });
 $('#logoutBtn').onclick=async()=>{
  const generation=++state.generation;
  state.user=null;state.cases=[];
  host.innerHTML='<p class="cp-loading" role="status">Signing out…</p>';
  try{const {error}=await api.auth.signOut();if(error)throw error;}
  catch{if(valid(generation)){renderSignIn();notify('Sign-out could not complete. Close this browser on a shared device.',true);}return;}
  if(valid(generation))renderSignIn();
 };
 if(focus){const title=$('#cpPageTitle');title?.focus({preventScroll:true});host.scrollTop=0;}
}
async function loadPortal(){
 const host=$('#portalContent');
 if(!host)return;
 const request=++state.generation;
 host.innerHTML='<p class="cp-loading" role="status">Opening your Sky Bridge account…</p>';
 if(!api){host.innerHTML='<div class="cp-empty"><h2>Account service unavailable</h2><p>Try again later or <a href="index.html#contact">contact Sky Bridge</a>.</p></div>';return;}
 try{
  const {data:{user}}=await api.auth.getUser();
  if(!valid(request))return;
  if(!user){renderSignIn();return;}
  state.user=user;
  const {data,error}=await api.from('visa_applications').select('reference,status,payment_status,destination_country').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50);
  if(!valid(request))return;
  if(error)throw error;
  state.cases=Array.isArray(data)?data:[];viewDashboard();
 }catch{
  if(!valid(request))return;
  host.innerHTML='<div class="cp-empty"><h2>Could not load your account</h2><p role="status">Your application is still saved. Try refreshing this view.</p><button id="cpRetry" class="cp-btn cp-primary" type="button">Try again</button></div>';
  $('#cpRetry').onclick=loadPortal;
 }
}
function startCustomerPortal(){
 const open=$('#portalOpen'),close=$('#portalClose'),dialog=$('#portalDialog'),host=$('#portalContent');
 if(!open||!dialog||!host)return;
 const shellHeader=dialog.firstElementChild;
 if(shellHeader){
  shellHeader.classList.add('cp-top');
  const title=$('strong',shellHeader);if(title)title.innerHTML='<img src="assets/skybridge-crest.webp?v=0bd7353fe3" width="144" height="144" alt="" class="cp-wordmark"><span class="sb-brand-type"><b>Sky Bridge</b><small>FZE LLC</small></span>';
 }
 if(close){close.classList.add('cp-close');close.innerHTML=ico('close');close.setAttribute('aria-label','Close customer portal');close.onclick=()=>dialog.close();}
 host.style.removeProperty('margin-top');
 const show=()=>{
  if(dialog.open)return;
  state.view='overview';dialog.showModal();document.body.classList.add('cp-portal-open');void loadPortal();
 };
 open.onclick=show;
 if(new URLSearchParams(location.search).get('portal')==='open')show();
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
 dialog.addEventListener('close',()=>{
  ++state.generation;state.user=null;state.cases=[];
  document.body.classList.remove('cp-portal-open');host.replaceChildren();
 });
 api?.auth.onAuthStateChange(event=>{
  if(event==='SIGNED_OUT'&&dialog.open){++state.generation;state.user=null;state.cases=[];renderSignIn();}
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startCustomerPortal,{once:true});else startCustomerPortal();
})();

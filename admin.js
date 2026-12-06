(() => {
'use strict';
const cfg=window.SKYBRIDGE_CONFIG||{};
const api=cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase?window.SkyBridgeDB:null;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
let role=null,apps=[],products=[],selected=null,caseTrigger=null,hashObserver=null;
const note=(id,message,err=false)=>{const el=$(id);if(el){el.textContent=message;el.dataset.error=String(err)}};
async function check(){
 if(!api){note('#loginMessage','Supabase is not configured.',true);return}
 const {data:{user},error}=await api.auth.getUser();
 if(error||!user)return showLogin();
 const result=await api.from('skybridge_staff').select('role').eq('user_id',user.id).maybeSingle();
 if(result.error||!result.data){await api.auth.signOut();showLogin();note('#loginMessage','This account does not have Sky Bridge staff access.',true);return}
 role=result.data.role;document.querySelectorAll('[data-admin-only]').forEach(el=>{el.hidden=role!=='admin'});$('#authSection').classList.add('hidden');$('#adminDashboard').classList.remove('hidden');$('#logout').classList.remove('hidden');
 $('#staffRole').textContent=user.email+' · '+role.replace('_',' ');
 openRequestedFold();
 await refreshAll();
}
function showLogin(){
 hashObserver?.disconnect();hashObserver=null;
 role=null;apps=[];products=[];selected=null;caseTrigger=null;$('#applicationRows').replaceChildren();$('#stats').replaceChildren();$('#productList').replaceChildren();$('#search').value='';$('#statusFilter').value='';$('#caseOrder').value='recent';$('#caseCount').textContent='Loading cases…';closeDetail(false);$('#authSection').classList.remove('hidden');$('#adminDashboard').classList.add('hidden');$('#logout').classList.add('hidden');
}
const allowedFolds=new Map([['#visaCatalogue',false],['#experiences',true],['#stripePayments',true]]);
function openRequestedFold(){
 hashObserver?.disconnect();hashObserver=null;
 const hash=location.hash;
 if(!role||!allowedFolds.has(hash)||(allowedFolds.get(hash)&&role!=='admin'))return;
 const panel=document.getElementById(hash.slice(1)), fold=panel?.querySelector('details');
 if(!fold)return;
 fold.open=true;
 const move=()=>requestAnimationFrame(()=>{if(role&&location.hash===hash&&!panel.hidden)panel.scrollIntoView({block:'start'})});
 if(panel.hidden){
  hashObserver=new MutationObserver(()=>{if(!panel.hidden){hashObserver?.disconnect();hashObserver=null;move()}});
  hashObserver.observe(panel,{attributes:true,attributeFilter:['hidden']});
 }else move();
}
window.addEventListener('hashchange',openRequestedFold);
async function refreshAll(){await Promise.all([loadApps(),loadProducts()]);}
async function loadApps(){
 const {data,error}=await api.from('visa_applications').select('id,reference,contact_email,contact_phone,destination_country,applicant_count,price_usd,status,payment_status,notes,visa_product_id,created_at').order('created_at',{ascending:false}).limit(500);
 if(error){note('#applicationsMessage',error.message,true);return}
 apps=data||[];note('#applicationsMessage',apps.length>=500?'Showing the newest 500 applications. Search and filters apply to these cases.':'');
 const counts=['received','reviewing','documents_required','processing'].map(s=>apps.filter(a=>a.status===s).length);
 const stats=[['Applications',apps.length],['New',counts[0]],['In progress',counts[1]+counts[3]],['Documents needed',counts[2]]];
 $('#stats').innerHTML=stats.map(([label,val])=>'<div class="stat">'+esc(label)+'<strong>'+val+'</strong></div>').join('');
 renderApps();
}
function renderApps(){
 const q=$('#search').value.trim().toLowerCase(),status=$('#statusFilter').value,sort=$('#caseOrder').value;
 const filtered=apps.filter(a=>(!status||a.status===status)&&(!q||[a.reference,a.contact_email,a.destination_country,a.visa_product_id].some(x=>String(x||'').toLowerCase().includes(q))));
 if(sort==='oldest')filtered.reverse();
 if(sort==='attention'){
  const rank={documents_required:0,received:1,reviewing:2,processing:3,approved:4,rejected:5,cancelled:6};
  filtered.sort((a,b)=>(rank[a.status]??7)-(rank[b.status]??7));
 }
 $('#caseCount').textContent=filtered.length+' of '+apps.length+' '+(apps.length===1?'case':'cases');
 const statusText=s=>String(s||'Unknown').replaceAll('_',' ');
 const label=s=>'<span class="cell-label" aria-hidden="true">'+s+'</span>';
 $('#applicationRows').innerHTML=filtered.length?filtered.map(a=>
  '<tr><td>'+label('Reference')+'<strong>'+esc(a.reference)+'</strong></td>'+
  '<td>'+label('Contact')+esc(a.contact_email)+'</td>'+
  '<td>'+label('Destination')+esc(String(a.destination_country||'').toUpperCase())+'</td>'+
  '<td>'+label('Amount')+money(a.price_usd)+(a.payment_status&&a.payment_status!=='not_available'?'<small>Payment: '+esc(statusText(a.payment_status))+'</small>':'')+'</td>'+
  '<td><span class="status" data-state="'+esc(a.status)+'">'+esc(statusText(a.status))+'</span></td>'+
  '<td><button type="button" class="subtle action-open" aria-expanded="'+String(a.id===selected)+'" aria-controls="applicationDetail" data-id="'+esc(a.id)+'" aria-label="Open case '+esc(a.reference)+'">Open case</button></td></tr>'
 ).join(''):'<tr><td colspan="6">No matching applications.</td></tr>';
 $('#applicationRows').querySelectorAll('[data-id]').forEach(button=>button.onclick=()=>openDetail(button.dataset.id,button));
}
function closeDetail(restoreFocus=true){
 const previous=selected;
 selected=null;$('#applicationDetail').classList.add('hidden');
 $('#detailTravelers').replaceChildren();$('#detailDocuments').replaceChildren();$('#editNote').value='';note('#detailMessage','');
 $('#applicationRows').querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded','false'));
 if(restoreFocus&&previous){
  const target=caseTrigger?.isConnected?caseTrigger:[...$('#applicationRows').querySelectorAll('[data-id]')].find(b=>b.dataset.id===previous);
  (target||$('#search')).focus();
 }
 caseTrigger=null;
}
async function openDetail(id,trigger){
 const a=apps.find(v=>v.id===id);if(!a)return;
 selected=id;caseTrigger=trigger;$('#applicationDetail').classList.remove('hidden');
 $('#applicationRows').querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.id===selected)));
 $('#detailTitle').textContent=a.reference+' · '+String(a.destination_country||'').toUpperCase();
 $('#editStatus').value=a.status;$('#editNote').value=a.notes||'';note('#detailMessage','');
 $('#detailTravelers').textContent='Loading travellers…';$('#detailDocuments').textContent='Loading documents…';
 $('#detailTitle').focus({preventScroll:true});$('#applicationDetail').scrollIntoView({block:'start'});
 const [{data:travelers,error:travelErr},{data:documents,error:docErr}]=await Promise.all([
 api.from('visa_travelers').select('first_name,last_name,nationality,date_of_birth').eq('application_id',id),
 api.from('visa_documents').select('document_type,storage_path,traveler_index').eq('application_id',id)
 ]);
 if(selected!==id||!role)return;
 const people=$('#detailTravelers'), files=$('#detailDocuments');
 people.replaceChildren();files.replaceChildren();
 if(travelErr)people.textContent='Travellers unavailable: '+travelErr.message;
 else if(!travelers?.length)people.textContent='No traveller details on file.';
 else {
  const list=document.createElement('ul');list.className='detail-list';
  travelers.forEach(t=>{const li=document.createElement('li');li.textContent=[t.first_name+' '+t.last_name,t.nationality,t.date_of_birth].filter(Boolean).join(' · ');list.append(li)});
  people.append(list);
 }
 if(docErr)files.textContent='Documents unavailable: '+docErr.message;
 else {
  const docs=documents||[];
  if(!docs.length)files.textContent='No documents uploaded.';
  else{
   const list=document.createElement('div');list.className='document-link';
   docs.forEach(d=>{const b=document.createElement('button');b.type='button';b.className='subtle';b.textContent=String(d.document_type).replaceAll('_',' ')+' · traveller '+(d.traveler_index+1);b.onclick=()=>viewDocument(d.storage_path);list.append(b)});
   files.append(list);
  }
 }
}
async function viewDocument(path){
 const {data,error}=await api.storage.from('skybridge-documents').createSignedUrl(path,120);
 if(error){note('#detailMessage','Unable to open document: '+error.message,true);return}
 const w=window.open(data.signedUrl,'_blank','noopener,noreferrer');if(!w)note('#detailMessage','Allow popups to open the secured file.',true);
}
async function saveCase(){
 const a=apps.find(x=>x.id===selected);if(!a)return;
 const status=$('#editStatus').value,notes=$('#editNote').value;
 const valid=['received','reviewing','documents_required','processing','approved','rejected','cancelled'];
 if(!valid.includes(status)||notes.length>2000)return note('#detailMessage','Invalid status or note length.',true);
 $('#saveCase').disabled=true;
 const {error}=await api.from('visa_applications').update({status,notes,updated_at:new Date().toISOString()}).eq('id',selected);
 $('#saveCase').disabled=false;
 if(error)return note('#detailMessage',error.message,true);
 note('#detailMessage','Case saved. Status change recorded in the audit log.');
 await loadApps();
}
async function loadProducts(){
 const {data,error}=await api.from('visa_products').select('id,destination_code,title,stay_label,price_usd,is_active').order('destination_code').order('display_order');
 if(error)return note('#catalogMessage',error.message,true);
 products=data||[];
 const host=$('#productList');host.replaceChildren();
 let current='';
 products.forEach(p=>{
  if(current!==p.destination_code){current=p.destination_code;const h=document.createElement('h3');h.textContent=current.toUpperCase();host.append(h)}
  const row=document.createElement('div');row.className='visa-row';
  const info=document.createElement('div'),b=document.createElement('b'),small=document.createElement('small');
  b.textContent=p.title;small.textContent=p.stay_label;info.append(b,document.createElement('br'),small);row.append(info);
  const input=document.createElement('input');input.type='number';input.min='0';input.max='100000';input.step='0.01';input.value=p.price_usd;input.setAttribute('aria-label','Price in USD for '+p.title);
  if(role!=='admin')input.disabled=true;
  row.append(input);
  if(role==='admin'){
   const btn=document.createElement('button');btn.className='primary';btn.textContent='Save';
   btn.onclick=async()=>{const num=Number(input.value);if(!Number.isFinite(num)||num<0||num>100000)return note('#catalogMessage','Invalid price.',true);btn.disabled=true;const {error}=await api.from('visa_products').update({price_usd:num,updated_at:new Date().toISOString()}).eq('id',p.id);btn.disabled=false;note('#catalogMessage',error?error.message:'Updated '+p.title+' to '+money(num),!!error);};
   row.append(btn);
  }
  host.append(row);
 });
}
document.addEventListener('DOMContentLoaded',()=>{
 $('#adminLogin').onsubmit=async e=>{
  e.preventDefault();
  if(!api)return note('#loginMessage','Could not connect. Reload the page and try again.',true);
  const fd=new FormData(e.currentTarget),button=e.currentTarget.querySelector('button');
  button.disabled=true;note('#loginMessage','Signing in…');
  try{
   const {error}=await api.auth.signInWithPassword({email:fd.get('email'),password:fd.get('password')});
   if(error)note('#loginMessage',error.message,true);else{note('#loginMessage','');await check()}
  }catch{note('#loginMessage','Could not sign in. Check your connection and retry.',true)}
  finally{button.disabled=false;}
 };
 $('#logout').onclick=async()=>{await api.auth.signOut();showLogin()};
 $('#refresh').onclick=loadApps;$('#search').oninput=renderApps;$('#statusFilter').onchange=renderApps;$('#caseOrder').onchange=renderApps;$('#saveCase').onclick=saveCase;$('#closeCase').onclick=()=>closeDetail();
 document.querySelectorAll('[data-open-fold]').forEach(link=>link.addEventListener('click',()=>{const fold=document.querySelector(link.getAttribute('href')+' details');if(fold)fold.open=true}));
 check();
});
})();
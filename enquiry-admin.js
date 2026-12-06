(()=>{
'use strict';
const db=window.SkyBridgeDB, host=document.querySelector('#websiteEnquiries');if(!db||!host)return;
const category=document.querySelector('#enquiryCategory'),search=document.querySelector('#enquirySearch'),count=document.querySelector('#enquiryCount');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words=s=>String(s??'').replaceAll('_',' ');
const names={general:'General enquiry',advertising:'Advertising',experience:'Experience reservation',consultation:'Consultation',technology:'Technology'};
const statusNames={new:'New',contacted:'Contacted',closed:'Closed'};
let generation=0,rows=[];
function setCount(s){if(count)count.textContent=s;}
async function load(){
 const request=++generation;rows=[];setCount('');host.textContent='Loading requests…';
 const{data:{user}}=await db.auth.getUser();
 if(request!==generation)return;
 if(!user){host.textContent='Sign in as an administrator to view enquiries.';return;}
 const{data:role}=await db.from('skybridge_staff').select('role').eq('user_id',user.id).maybeSingle();
 if(request!==generation)return;
 if(role?.role!=='admin'){host.textContent='Administrator access is required.';return;}
 let query=db.from('website_enquiries').select('id,reference,category,name,email,phone,company,service,message,details,created_at,status,email_status');
 if(category?.value)query=query.eq('category',category.value);
 const {data,error}=await query.order('created_at',{ascending:false}).limit(200);
 if(request!==generation)return;
 if(error){host.textContent='Unable to load requests. Please retry.';return;}
 rows=data||[];render();
}
function render(){
 const q=search?.value.trim().toLowerCase()||'';
 const shown=rows.filter(x=>!q||[x.reference,x.name,x.email,x.service].some(v=>String(v||'').toLowerCase().includes(q)));
 setCount(shown.length+' of '+rows.length+' '+(rows.length===1?'request':'requests')+(rows.length>=200?' · Newest 200 loaded':''));
 host.innerHTML=shown.map(e=>{
  const date=new Date(e.created_at).toLocaleString('en-GB',{timeZone:'Asia/Dubai'});
  const contact=[['Email',e.email],['Phone',e.phone],['Company',e.company]].filter(([,v])=>v);
  const details=Object.entries(e.details||{}).filter(([,v])=>v!=null&&v!=='');
  const detailValue=v=>typeof v==='object'?JSON.stringify(v):String(v);
  const dl=pairs=>'<dl class="enquiry-record">'+pairs.map(([k,v])=>'<div><dt>'+esc(words(k))+'</dt><dd>'+esc(detailValue(v))+'</dd></div>').join('')+'</dl>';
  return '<details class="enquiry-row"><summary><span class="enquiry-title"><strong>'+esc(e.service||e.reference)+'</strong><small>'+esc(e.reference)+' · '+esc(e.name)+' · '+esc(names[e.category]||words(e.category))+'</small></span><span class="status" data-state="'+esc(e.status)+'">'+esc(statusNames[e.status]||words(e.status))+'</span></summary>'+
   '<div class="enquiry-body"><p class="muted">'+esc(date)+' UAE time · Email notification: '+esc(words(e.email_status))+'</p>'+
   (contact.length?dl(contact):'')+(e.message?'<p>'+esc(e.message)+'</p>':'')+(details.length?dl(details):'')+
   '<div class="enquiry-actions"><label class="field"><span>Follow-up status</span><select data-id="'+esc(e.id)+'">'+Object.entries(statusNames).map(([x,label])=>'<option value="'+x+'" '+(e.status===x?'selected':'')+'>'+label+'</option>').join('')+'</select></label><button type="button" data-retry="'+esc(e.id)+'" '+(e.email_status==='sent'?'disabled':'')+'>Retry email notification</button></div><p class="msg" role="status"></p></div></details>';
 }).join('')||(rows.length?'No matching requests.':category?.value==='experience'?'No experience reservations yet.':'No website enquiries yet.');
 host.querySelectorAll('[data-retry]').forEach(b=>b.onclick=async()=>{
  b.disabled=true;
  const{data,error}=await db.functions.invoke('retry-enquiry-email',{body:{id:b.dataset.retry}});
  const message=b.closest('details').querySelector('[role=status]');message.dataset.error=String(!!error);
  message.textContent=error?'Unable to send. Check email delivery configuration.':data?.message||'Notification sent.';
  b.disabled=false;
 });
 host.querySelectorAll('select[data-id]').forEach(s=>s.onchange=async()=>{
  const value=s.value, item=rows.find(row=>row.id===s.dataset.id);
  s.disabled=true;const{error}=await db.from('website_enquiries').update({status:value}).eq('id',s.dataset.id);
  s.disabled=false;const d=s.closest('details'),message=d.querySelector('[role=status]');
  message.dataset.error=String(!!error);message.textContent=error?'Status could not be saved.':'Follow-up status saved.';
  if(error&&item)s.value=item.status;
  if(!error&&item){item.status=value;const status=d.querySelector('summary .status');status.textContent=statusNames[value];status.dataset.state=value;}
 });
}
document.querySelector('#refreshEnquiries').onclick=load;
if(category)category.onchange=load;
if(search)search.oninput=render;
document.querySelectorAll('[data-enquiry-jump]').forEach(link=>link.addEventListener('click',()=>{
 if(!category)return;
 const value=link.dataset.enquiryJump==='all'?'':link.dataset.enquiryJump;
 if(category.value!==value){category.value=value;if(search)search.value='';load();}
}));
db.auth.onAuthStateChange(()=>{setTimeout(load,0)});load();
})();

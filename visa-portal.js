/* Sky Bridge Visa Portal — original interface; catalogue, prices and application records use the Sky Bridge Supabase project. */
(()=>{
'use strict';
const D=window.SKYBRIDGE_VISA_DATA;
const C=window.SKYBRIDGE_CONFIG||{};
const db=(C.supabaseUrl&&C.supabaseAnonKey&&window.supabase)?window.SkyBridgeDB:null;
const $=(s,root=document)=>root.querySelector(s);
const X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ui={dest:null,step:0,products:[],product:null,nationality:'',residence:'',gcc:'',purpose:'tourism',travelDate:'',travelers:[{}],files:new Map(),savedFiles:[],notes:'',user:null,app:null,loading:false};
const flag=code=>{try{return code.toUpperCase().split('').map(c=>String.fromCodePoint(127397+c.charCodeAt(0))).join('')}catch{return '🌍'}};
const countries=()=>D.countries.map(c=>'<option value="'+X(c.code)+'">'+flag(c.code)+' '+X(c.name)+'</option>').join('');
function options(selected,placeholder='Select country'){return '<option value="">'+placeholder+'</option>'+countries();}
const destByCode=code=>D.destinations.find(d=>d.code===code);
const countryName=code=>D.countries.find(c=>c.code===code)?.name||code;
const fmt=v=>'$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2})+' USD';
const local=v=>'<small class="sb-currency" data-local-usd="'+X(Number(v))+'" style="display:none;white-space:normal;overflow-wrap:anywhere" hidden></small>';
let catalogPromise;const withTimeout=(query)=>Promise.race([query,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Catalogue connection timed out')),9000))]);
function showError(msg){const e=$('#vpFeedback');if(e){e.textContent=msg;e.style.color='#ab251b';}}
function setLoader(on){
 ui.loading=on;
 const b=$('#vpNext');
 if(b){b.disabled=on;b.textContent=on?'Processing…':b.dataset.label||'Continue →';}
 document.querySelectorAll('#visaPortalBody button[data-while-idle],#vpPaymentConsent,#vpConsent').forEach(x=>x.disabled=on);
}
async function loadCatalog(){
 if(!db)throw new Error('The catalogue is not configured.');
 if(!catalogPromise)catalogPromise=withTimeout(db.from('visa_products').select('id,destination_code,title,stay_label,entry_type,price_usd,display_order').eq('is_active',true).order('display_order')).then(({data,error})=>{if(error)throw error;return data||[]}).catch(e=>{catalogPromise=null;throw e});
 return catalogPromise;
}
function catalogError(target,retry){target.innerHTML='<p role="alert">We could not load current visa options. Please retry or contact our team.</p><button type="button" class="vp-primary" id="catalogRetry">Try again</button> <a href="https://wa.me/971502423340">WhatsApp support</a>';target.querySelector('#catalogRetry').onclick=retry;}

function defaultProduct(d){return ui.products.filter(p=>p.destination_code===d.code).sort((a,b)=>Number(a.price_usd)-Number(b.price_usd))[0]}
function allowedProducts(){
 let products=ui.products.filter(p=>p.destination_code===ui.dest.code);
 if(ui.dest.code==='om'){
   if(ui.gcc==='yes')products=products.filter(p=>['om-12a-truck','om-short-transit','om-gcc-resident'].includes(p.id));
   else if(ui.gcc==='no')products=products.filter(p=>!['om-12a-truck','om-short-transit','om-gcc-resident'].includes(p.id));
   else products=[];
 }
 if(ui.dest.code==='th' && ui.nationality){
   const arr=D.rules.thEligible.includes(ui.nationality);
   products=products.filter(p=>arr?p.id==='th-arrival-card':p.id==='th-tourist-60');
 }
 if(ui.dest.code==='id' && ui.nationality&&!D.rules.idEligible.includes(ui.nationality)){
   products=products.filter(p=>p.id==='id-arrival-card');
 }
 return products;
}
function hint(){
 if(!ui.nationality)return 'Select your passport nationality to receive more relevant options.';
 if(ui.dest.code==='tr'){
  const v=ui.nationality;const r=D.rules;
  if(r.trFree.includes(v))return 'The reference rules indicate possible visa-free entry for this nationality. Confirm current entry conditions with the Turkish authorities.';
  if(r.trConditional.includes(v))return 'Reference rules indicate a supporting Schengen, US, UK or Irish visa/residence permit may be needed. Official verification required.';
  if(!r.trStandard.includes(v))return 'Eligibility for an electronic visa is not established by this catalogue. Sky Bridge must review the documents before processing.';
 }
 if(ui.dest.code==='ru'&&!D.rules.ruEligible.includes(ui.nationality))return 'The reference eVisa nationality list does not include this passport. Ask for individual review before proceeding.';
 if(ui.dest.code==='th'&&D.rules.thEligible.includes(ui.nationality))return 'The reference catalogue offers arrival-card assistance for this nationality. An arrival card is not a visa; check official visa rules.';
 if(ui.dest.code==='id'&&!D.rules.idEligible.includes(ui.nationality))return 'The reference catalogue offers arrival-card assistance only. This does not establish visa eligibility.';
 return 'Visa requirements vary by nationality, residency and travel purpose. Eligibility is subject to official review.';
}
function layout(body){
 const container=$('#visaPortalBody');if(!container)return;
 container.innerHTML=body;
 window.SkyBridgeCurrency?.render(container);
}
function baseHead(title,sub){
 return '<div class="vp-top"><div><span class="vp-kicker">SKY BRIDGE • VISA SERVICES</span><h2>'+title+'</h2><p>'+sub+'</p></div><button type="button" id="vpClose" class="vp-close" aria-label="Close">×</button></div>';
}
function steps(){
 return '<div class="vp-steps" role="list" aria-label="Application progress">'+['Visa','Travelers','Documents','Review'].map((label,i)=>'<div role="listitem" '+(i===ui.step?'aria-current="step" ':'')+'class="'+(i===ui.step?'current':i<ui.step?'done':'')+'"><span aria-hidden="true">'+(i<ui.step?'✓':i+1)+'</span>'+label+'</div>').join('')+'</div>';
}
function field(label,html){return '<label class="vp-field"><span>'+label+'</span>'+html+'</label>'}
function render(){
 if(!ui.dest)return;
 themeDestination(ui.dest.code);
 const host=$('#visaPortalBody');if(host)host.dataset.step=String(ui.step);
 const dest=ui.dest,prod=ui.product;
 if(ui.step===0){
  const filtered=allowedProducts();
  if(!filtered.some(p=>p.id===prod?.id))ui.product=filtered[0]||null;
  const p=ui.product;
  layout(baseHead(X(dest.flag+' '+dest.name),'Choose your visa product and enter basic travel details.')+steps()+
  '<div class="vp-layout"><div class="vp-main">'+
  '<div class="vp-panel-intro"><h3>Travel profile</h3><p>Your passport and residence help us show the relevant options.</p></div><div class="vp-row">'+field('Passport nationality','<select id="vpNationality" required>'+options(ui.nationality)+'</select>')+
  field('Current country of residence','<select id="vpResidence" required>'+options(ui.residence)+'</select>')+'</div>'+
  (dest.code==='om'?field('Are you a GCC resident?','<select id="vpGCC" required><option value="">Choose GCC residency status</option><option value="yes">Yes — GCC resident</option><option value="no">No — non-GCC resident</option></select>'):'')+
  '<div class="vp-hint">'+X(hint())+'</div>'+
  (dest.enquiryOnly?'<p class="vp-warning">Schengen assistance starts with an individual consultation. The indicative consultation fee is not a visa fee. Your consulate, appointment route, documents and final charges will be confirmed before proceeding.</p>':
  '<h3 class="vp-section-title">Visa options</h3><div class="vp-products">'+(filtered.length?filtered.map(v=>'<label class="vp-product '+(v.id===p?.id?'selected':'')+'"><input type="radio" name="vpProduct" value="'+X(v.id)+'" '+(v.id===p?.id?'checked':'')+'><span><b>'+X(v.title)+'</b><small>'+X(v.stay_label)+' · '+X(v.entry_type)+'</small></span><strong>'+fmt(v.price_usd)+local(v.price_usd)+'</strong></label>').join(''):'<div class="vp-hint vp-waiting">'+X(dest.code==='om'&&!ui.gcc?'Choose your GCC residency status above to see the relevant options.':'No matching visa option is shown for the current details.')+'</div>')+'</div>')+
  '<h3 class="vp-section-title vp-trip-title">Trip details</h3><div class="vp-row">'+field('Purpose of travel','<select id="vpPurpose"><option value="tourism">Tourism</option><option value="business">Business</option><option value="family">Family visit</option><option value="other">Other</option></select>')+
  field('Estimated departure date','<input id="vpTravelDate" type="date">')+'</div>'+
  '<div class="vp-actions"><button id="vpNext" data-label="'+(dest.enquiryOnly?'Request consultation →':'Continue to travelers →')+'" class="vp-primary">'+(dest.enquiryOnly?'Request consultation →':'Continue to travelers →')+'</button></div>'+
  '<p id="vpFeedback" role="alert"></p></div><aside class="vp-summary"><div class="vp-summary-photo"><img class="visa-summary-image" src="'+X(dest.applicationPhoto||dest.image)+'" alt="" width="'+X(dest.photoWidth||900)+'" height="'+X(dest.photoHeight||460)+'" loading="lazy" decoding="async"><span>'+dest.flag+'</span><strong>'+X(dest.name)+'</strong></div><h4>Application summary</h4><div class="vp-summary-line"><span>Service</span><b>'+X(p?.title||'Not selected')+'</b></div><div class="vp-summary-line"><span>Reference processing</span><b>'+X(dest.process)+'</b></div><div class="vp-summary-line total"><span>Price per traveler</span>'+(p?'<b>'+fmt(p.price_usd)+local(p.price_usd)+'</b>':'<strong class="vp-price-pending">Select an option to see the price</strong>')+'</div><p class="vp-small">Visa assistance prices are in USD. A local currency estimate, if shown, is for guidance only. Review the full USD total before paying.</p></aside></div>');
  $('#vpNationality').value=ui.nationality;$('#vpResidence').value=ui.residence;
  if(dest.code==='om')$('#vpGCC').value=ui.gcc;
  $('#vpPurpose').value=ui.purpose;$('#vpTravelDate').value=ui.travelDate;$('#vpTravelDate').min=new Date().toISOString().slice(0,10);
  $('#vpNationality').onchange=e=>{ui.nationality=e.target.value;render();};
  $('#vpResidence').onchange=e=>{ui.residence=e.target.value;render();};
  if(dest.code==='om')$('#vpGCC').onchange=e=>{ui.gcc=e.target.value;render();};
  document.querySelectorAll('[name=vpProduct]').forEach(e=>e.onchange=()=>{ui.product=filtered.find(p=>p.id===e.value);render();});
  $('#vpPurpose').onchange=e=>ui.purpose=e.target.value;$('#vpTravelDate').onchange=e=>ui.travelDate=e.target.value;
  $('#vpNext').onclick=()=>{if(!ui.nationality||!ui.residence)return showError('Please select nationality and country of residence.');if(dest.enquiryOnly)return consultation();if(!ui.product)return showError('Please select a visa type.');if(ui.travelDate&&ui.travelDate<new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Dubai'}))return showError('Departure date cannot be in the past.');ui.travelers[0].nationality=ui.nationality;nextView(1)};
 }else if(ui.step===1)renderTravelers();
 else if(ui.step===2)renderDocuments();
 else if(ui.step===3)renderReview();
 window.SkyBridgeCountryPicker?.enhance(host);
 const close=$('#vpClose');if(close)close.onclick=closePortal;
}
function nextView(step){
 ui.step=step;render();
 const heading=$('#visaPortalBody .vp-top h2');
 if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'});}
}
function asciiDigits(s){return String(s||'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16));}
function readBirth(t){
 const d=asciiDigits(t.dob_day),m=asciiDigits(t.dob_month),y=asciiDigits(t.dob_year);
 if(!/^\d{1,2}$/.test(d)||!/^\d{1,2}$/.test(m)||!/^\d{4}$/.test(y)||+y<1900)return '';
 const iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
 const parsed=new Date(iso+'T00:00:00Z');
 return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===iso&&iso<=new Date().toISOString().slice(0,10)?iso:'';
}
function birthInputs(t,i){
 const pieces=[['day','Day','DD','bday-day',2],['month','Month','MM','bday-month',2],['year','Year','YYYY','bday-year',4]];
 return '<fieldset class="vp-dob"><legend>Date of birth <span aria-hidden="true">*</span></legend><div class="vp-dob-inputs">'+pieces.map(([key,label,placeholder,auto,n])=>'<label><span>'+label+'</span><input required name="dob_'+key+'" inputmode="numeric" pattern="[0-9]{1,'+n+'}" maxlength="'+n+'" placeholder="'+placeholder+'" autocomplete="section-traveler'+i+' '+auto+'" value="'+X(t['dob_'+key]||'')+'"></label>').join('')+'</div><p class="vp-field-help">Day, month, year. For example: 07 / 03 / 1990.</p></fieldset>';
}
function travelerForm(t,i){
 return '<section class="vp-traveler" data-i="'+i+'"><div class="vp-traveler-head"><h3>Traveler '+(i+1)+'</h3>'+(i?'<button class="vp-remove" type="button" data-remove="'+i+'">Remove</button>':'')+'</div><div class="vp-row">'+
 field('First name *','<input required maxlength="80" name="first_name" value="'+X(t.first_name||'')+'">')+
 field('Last name *','<input required maxlength="80" name="last_name" value="'+X(t.last_name||'')+'">')+'</div><div class="vp-row">'+
 field('Nationality *','<select required name="nationality">'+options()+'</select>')+
 '</div>'+birthInputs(t,i)+'<details class="vp-traveler-extras"><summary>More traveler details (optional)</summary><div class="vp-row">'+
 field('Gender','<select name="gender"><option value="">Select</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select>')+
 field('City of residence','<input name="city" maxlength="100" value="'+X(t.city||'')+'">')+'</div>'+
 field('Residential address','<input name="address" maxlength="250" value="'+X(t.address||'')+'">')+'</details></section>';
}
function saveTravelerEntries(){
 document.querySelectorAll('.vp-traveler').forEach((form,i)=>{const t=ui.travelers[i]||{};form.querySelectorAll('input[name],select[name]').forEach(el=>{t[el.name]=el.value;});t.date_of_birth=readBirth(t);ui.travelers[i]=t;});
}
function renderTravelers(){
 layout(baseHead('Traveler information','Add every traveler included in this request.')+steps()+
 '<div class="vp-layout"><div class="vp-main"><div class="vp-panel-intro"><h3>Contact details</h3><p>Use the email and phone number where we can reach you about this request.</p></div><div class="vp-row">'+field('Contact email *','<input type="email" required id="vpEmail" maxlength="200" autocomplete="email" inputmode="email" value="'+X(ui.email||'')+'">')+
 field('Contact phone *','<input type="tel" required id="vpPhone" maxlength="35" autocomplete="tel" inputmode="tel" value="'+X(ui.phone||'')+'">')+'</div>'+
 ui.travelers.map(travelerForm).join('')+
 '<button id="vpAddTraveler" class="vp-secondary" type="button">+ Add another traveler</button>'+
 '<div class="vp-actions"><button class="vp-secondary" type="button" id="vpBack">← Back</button><button id="vpNext" data-label="Continue to documents →" class="vp-primary">Continue to documents →</button></div><p id="vpFeedback" role="alert"></p></div><aside class="vp-summary"><h4>Application total</h4><div class="vp-summary-line"><span>Visa</span><b>'+X(ui.product.title)+'</b></div><div class="vp-summary-line"><span>Travelers</span><b>'+ui.travelers.length+'</b></div><div class="vp-summary-line total"><span>Subtotal</span><b>'+fmt(ui.product.price_usd*ui.travelers.length)+local(ui.product.price_usd*ui.travelers.length)+'</b></div><p class="vp-small">You can upload documents and continue to secure payment after saving your application.</p></aside></div>');
 document.querySelectorAll('.vp-traveler').forEach((form,i)=>{form.querySelector('[name=nationality]').value=ui.travelers[i].nationality||ui.nationality;form.querySelector('[name=gender]').value=ui.travelers[i].gender||'';});
 document.querySelectorAll('.vp-dob input').forEach(input=>{
  input.addEventListener('input',()=>{const normalized=asciiDigits(input.value).replace(/[^0-9]/g,'');if(input.value!==normalized)input.value=normalized;});
  input.addEventListener('paste',e=>{
   const v=asciiDigits(e.clipboardData?.getData('text')||'').trim().match(/^(\d{1,2})[ /.-](\d{1,2})[ /.-](\d{4})$/);
   if(!v)return;
   e.preventDefault();
   [...input.closest('.vp-dob').querySelectorAll('input')].forEach((part,j)=>part.value=v[j+1]);
  });
 });
 $('#vpAddTraveler').onclick=()=>{saveTravelerEntries();ui.email=$('#vpEmail').value;ui.phone=$('#vpPhone').value;if(ui.travelers.length>=10)return showError('Maximum 10 travelers per application.');ui.travelers.push({nationality:ui.nationality});render();};
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{saveTravelerEntries();ui.email=$('#vpEmail').value;ui.phone=$('#vpPhone').value;const i=Number(b.dataset.remove);ui.travelers.splice(i,1);ui.files=new Map([...ui.files.values()].filter(f=>f.i!==i).map(f=>{if(f.i>i)f.i--;return [f.i+':'+f.kind,f]}));render()});
 $('#vpBack').onclick=()=>{saveTravelerEntries();ui.email=$('#vpEmail').value;ui.phone=$('#vpPhone').value;ui.step=0;render()};
 $('#vpNext').onclick=()=>{
  saveTravelerEntries();ui.email=$('#vpEmail').value.trim();ui.phone=$('#vpPhone').value.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ui.email)||ui.phone.length<5){showError('Enter a valid contact email and phone number.');return;}
  for(let i=0;i<ui.travelers.length;i++){
   const t=ui.travelers[i], section=$('.vp-traveler[data-i="'+i+'"]');
   const missing=[['first_name',t.first_name],['last_name',t.last_name],['nationality',t.nationality]].find(x=>!String(x[1]||'').trim());
   if(missing){showError('Complete the required details for traveler '+(i+1)+'.');section.querySelector('[name="'+missing[0]+'"]').focus();return;}
   if(!t.date_of_birth){showError('Enter a valid day, month and year for traveler '+(i+1)+'.');section.querySelector('[name=dob_day]').focus();return;}
  }
  nextView(2);
 };
}
const docKinds={passport:'Passport scan',photo:'Passport photo',flight:'Flight reservation',hotel:'Hotel booking',supporting:'Supporting file'};
const fileTypes={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
function uploadedFor(i,kind){return ui.savedFiles.some(f=>f.traveler_index===i&&f.document_type===kind);}
function filesPending(){return [...ui.files.values()].filter(f=>!f.saved);}
function documentField(i,kind){
 const f=ui.files.get(i+':'+kind),saved=f?f.saved:uploadedFor(i,kind);
 return '<div class="vp-doc-field"><label><span><strong>'+docKinds[kind]+'</strong><small>'+(saved?'Uploaded':f?X(f.file.name):'No file selected')+'</small></span><b>'+(saved?'Add another':f?'Replace':'Choose file')+'</b><input type="file" class="vpUpload" data-traveler="'+i+'" data-kind="'+kind+'" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" aria-label="'+docKinds[kind]+' for traveler '+(i+1)+'"></label>'+(f&&!saved?'<button data-remove-file="'+i+':'+kind+'" type="button" class="vp-inline">Remove</button>':'')+'</div>';
}
function renderDocuments(){
 const total=ui.app?.price_usd??Number(ui.product.price_usd)*ui.travelers.length;
 layout(baseHead('Add your documents','Select the files you have. You can add the rest later.')+steps()+
 '<div class="vp-layout"><div class="vp-main vp-document-stack"><div class="vp-panel-intro"><h3>Files for your application</h3><p>Passport scan and photo are recommended. PDF, JPG, PNG or WEBP, up to 10 MB each. Files are uploaded securely when you save on the Review step.</p></div>'+
 ui.travelers.map((t,i)=>'<section class="vp-traveler"><h3>Traveler '+(i+1)+(t.first_name?' · '+X(t.first_name):'')+'</h3><div class="vp-doc-grid">'+documentField(i,'passport')+documentField(i,'photo')+'</div><details class="vp-traveler-extras"><summary>Additional documents (optional)</summary><div class="vp-doc-grid">'+['flight','hotel','supporting'].map(k=>documentField(i,k)).join('')+'</div></details></section>').join('')+
 '<p id="vpFeedback" role="alert"></p><div class="vp-actions">'+(ui.app?'':'<button type="button" id="vpBack" class="vp-secondary">← Travelers</button>')+'<button type="button" id="vpNext" class="vp-primary">'+(filesPending().length?'Review application →':'Continue to review →')+'</button></div></div>'+
 '<aside class="vp-summary"><h4>Application summary</h4><div class="vp-summary-line"><span>Travelers</span><b>'+ui.travelers.length+'</b></div><div class="vp-summary-line"><span>Files ready to upload</span><b>'+filesPending().length+'</b></div><div class="vp-summary-line total"><span>Total in USD</span><b>'+fmt(total)+local(total)+'</b></div></aside></div>');
 document.querySelectorAll('.vpUpload').forEach(input=>input.onchange=()=>{
  const file=input.files?.[0];if(!file)return;
  if(!Object.hasOwn(fileTypes,file.type)||file.size>10485760||file.size<1){input.value='';showError('Select a PDF, JPG, PNG or WEBP file up to 10 MB.');return;}
  const i=Number(input.dataset.traveler),kind=input.dataset.kind; ui.files.set(i+':'+kind,{file,i,kind});
  refreshDocument(input);
 });
 document.querySelectorAll('[data-remove-file]').forEach(b=>b.onclick=()=>{ui.files.delete(b.dataset.removeFile);refreshDocument(b);});
 const back=$('#vpBack');if(back)back.onclick=()=>nextView(1);$('#vpNext').onclick=()=>nextView(3);
}
function refreshDocument(el){
 const traveler=el.closest('.vp-traveler'),i=[...document.querySelectorAll('.vp-document-stack .vp-traveler')].indexOf(traveler),open=traveler.querySelector('details').open;
 const key=el.dataset.kind||el.dataset.removeFile?.split(':')[1];
 render();
 const section=document.querySelectorAll('.vp-document-stack .vp-traveler')[i];
 if(section){section.querySelector('details').open=open;section.querySelector('[data-kind="'+key+'"]')?.focus();}
}
function renderReview(){
 const a=ui.app, total=a?.price_usd??Number(ui.product.price_usd)*ui.travelers.length;
 const paid=['paid','refunded'].includes(a?.payment_status),pending=filesPending();
 const wantPay=!paid;
 layout(baseHead('Review and pay','Check the details below before you continue.')+steps()+
 '<div class="vp-layout vp-final-layout"><div class="vp-main"><section class="vp-review-box vp-review-readable"><div class="vp-card-title"><h3>Application details</h3>'+(!a?'<button type="button" data-edit-step="0" class="vp-inline" data-while-idle>Edit visa</button>':'')+'</div>'+
 '<div class="vp-review-line"><span>Destination</span><strong>'+X(ui.dest.name)+'</strong></div>'+
 (ui.product?'<div class="vp-review-line"><span>Visa service</span><strong>'+X(ui.product.title)+'</strong></div>':'')+
 (ui.nationality?'<div class="vp-review-line"><span>Passport</span><strong>'+X(countryName(ui.nationality))+'</strong></div>':'')+
 (ui.residence?'<div class="vp-review-line"><span>Residence</span><strong>'+X(countryName(ui.residence))+'</strong></div>':'')+
 (ui.email?'<div class="vp-review-line"><span>Contact email</span><strong>'+X(ui.email)+'</strong></div>':'')+
 (a?'<div class="vp-review-line"><span>Reference</span><strong>'+X(a.reference)+'</strong></div>':'')+
 '</section><section class="vp-review-box vp-review-readable"><div class="vp-card-title"><h3>Travelers</h3>'+(!a?'<button type="button" data-edit-step="1" class="vp-inline" data-while-idle>Edit travelers</button>':'')+'</div>'+
 ui.travelers.map((t,i)=>'<div class="vp-review-line"><span>Traveler '+(i+1)+'</span><strong>'+X(t.first_name?[t.first_name,t.last_name].filter(Boolean).join(' '):'Saved with application')+'</strong></div>').join('')+
 '</section><section class="vp-review-box vp-review-readable"><div class="vp-card-title"><h3>Documents</h3><button type="button" data-edit-step="2" class="vp-inline" data-while-idle>Edit documents</button></div>'+
 (pending.length?pending.map(f=>'<div class="vp-review-line"><span>'+docKinds[f.kind]+' · '+(f.i+1)+'</span><strong>'+X(f.file.name)+'</strong></div>').join(''):'<p>'+((ui.savedFiles.length||[...ui.files.values()].some(f=>f.saved))?'Uploaded files are saved with your application.':'No files selected. You can add them later.')+'</p>')+'</section>'+
 '<p id="vpFeedback" role="status" aria-live="polite"></p></div><aside class="vp-summary vp-final-summary"><h4>'+(!wantPay?'Payment status':'Secure payment')+'</h4><div class="vp-summary-line total"><span>Total in USD</span><b>'+fmt(total)+local(total)+'</b></div>'+
 (wantPay?'<p class="vp-small">Payment is for visa assistance, not a guarantee of approval. If Sky Bridge finds you ineligible before submitting your file to the authority, you receive a full refund. After submission, contact us about the applicable refund conditions. Your legal rights are unaffected.</p>'+
 '<label class="vp-check vp-payment-check"><input id="vpConsent" type="checkbox" '+(ui.consent?'checked':'')+'> <span>I have permission to submit the traveler details and have read the <a href="privacy.html" target="_blank" rel="noopener">privacy notice</a> and <a href="terms.html" target="_blank" rel="noopener">service terms</a>.</span></label>'+
 '<label class="vp-check vp-payment-check"><input id="vpPaymentConsent" type="checkbox" '+(ui.paymentConsent?'checked':'')+'> <span>I accept the payment and refund conditions above.</span></label>'+
 '<button type="button" id="vpNext" data-label="Pay '+fmt(total)+' on Stripe →" class="vp-primary">Pay '+fmt(total)+' on Stripe →</button>'+
 '<button type="button" id="vpSave" class="vp-secondary" data-while-idle>Save without paying</button>':
 '<p class="vp-small">'+X(window.SkyBridgeVisaPayment.message(a.payment_status))+'</p><button type="button" id="vpNext" data-label="Save documents" class="vp-primary" '+(!pending.length?'hidden':'')+'>Save documents</button>')+
 '</aside></div>');
 const consent=$('#vpConsent'), payment=$('#vpPaymentConsent');
 if(consent)consent.onchange=()=>{ui.consent=consent.checked;};
 if(payment)payment.onchange=()=>{ui.paymentConsent=payment.checked;};
 document.querySelectorAll('[data-edit-step]').forEach(b=>b.onclick=()=>{if(!ui.loading)nextView(Number(b.dataset.editStep));});
 $('#vpNext').onclick=()=>{if(paid)return submit(false);if(!ui.consent){showError('Confirm the traveler and privacy consent.');consent?.focus();return;}
 if(!ui.paymentConsent){showError('Accept the payment and refund conditions to continue.');payment?.focus();return;}submit(true);};
 const save=$('#vpSave');if(save)save.onclick=()=>{if(!ui.consent){showError('Confirm the traveler and privacy consent.');consent?.focus();return;}submit(false);};
}
function showFeedback(msg){
 const el=$('#vpFeedback');if(el){el.textContent=msg;el.style.color='';}
}
async function saveFiles(){
 for(const f of filesPending()){
  if(!f.path)f.path=ui.user.id+'/'+ui.app.id+'/'+crypto.randomUUID()+'-'+f.kind+'.'+fileTypes[f.file.type];
  if(!f.uploaded){
   const u=await db.storage.from('skybridge-documents').upload(f.path,f.file,{contentType:f.file.type,upsert:false});
   if(u.error)throw new Error('Could not upload '+docKinds[f.kind]+' for traveler '+(f.i+1)+'. Retry before paying, or remove it under Documents.');
   f.uploaded=true;
  }
  const row={application_id:ui.app.id,user_id:ui.user.id,traveler_index:f.i,document_type:f.kind,storage_path:f.path};
  const inserted=await db.from('visa_documents').insert(row);
  if(inserted.error){
   const found=await db.from('visa_documents').select('storage_path').eq('application_id',ui.app.id).eq('storage_path',f.path).maybeSingle();
   if(found.error||!found.data)throw new Error('Could not save the document record. Retry before paying.');
  }
  f.saved=true;
 }
}
async function submit(pay){
 if(ui.loading)return;if(!db)return showError('Secure submissions are not configured yet.');
 setLoader(true);ui.payIntent=pay;
 try{
  let user=ui.user;
  if(!user){const result=await db.auth.getUser();user=result.data?.user;}
  if(!user){renderAuth();return;}
  ui.user=user;
  if(!ui.app){
   const expected=Math.round(Number(ui.product.price_usd)*100)*ui.travelers.length;
   const application={user_id:user.id,visa_product_id:ui.product.id,passport_country:ui.nationality,residence_country:ui.residence,destination_country:ui.dest.code,purpose:ui.purpose,contact_email:ui.email,contact_phone:ui.phone,applicant_count:ui.travelers.length,travel_date:ui.travelDate||null,notes:ui.notes||null};
   const travelers=ui.travelers.map(({dob_day,dob_month,dob_year,...t})=>t);
   const {data:a,error}=await db.rpc('submit_visa_request',{request_id:ui.requestId,application,travelers});
   if(error||!a?.reference)throw new Error('Could not save the application. Please retry.');
   ui.app=a;
   if(Math.round(Number(a.price_usd)*100)!==expected){
    ui.paymentConsent=false;render();showError('The price changed. Review the updated total and accept it before paying.');return;
   }
  }
  if(filesPending().length){showFeedback('Uploading your selected files…');await saveFiles();}
  if(pay){
   showFeedback('Opening the secure Stripe checkout…');
   const result=await window.SkyBridgeVisaPayment.start(ui.app.reference,ui.app.price_usd,true);
   if(result.status==='awaiting_payment'&&result.url){window.SkyBridgeVisaPayment.checkout(result.url);return;}
   if(['paid','refunded'].includes(result.status))ui.app.payment_status=result.status;
   render();showFeedback(window.SkyBridgeVisaPayment.message(result.status));
  }else{render();showFeedback('Saved. Reference: '+ui.app.reference+'. No payment was made.');}
 }catch(e){if(ui.user){render();showError(e.message||'Please try again.');}else showError(e.message||'Please try again.');}
 finally{setLoader(false);}
}
function renderAuth(){
 layout(baseHead('Sign in to continue','Your form and selected files will stay here while you sign in.')+steps()+
 '<div class="vp-auth-card">'+
 field('Email','<input type="email" id="vpLoginEmail" value="'+X(ui.email||'')+'" required autocomplete="email">')+
 field('Password','<input type="password" id="vpLoginPassword" required minlength="8" autocomplete="current-password">')+
 '<div class="vp-actions"><button class="vp-primary" type="button" id="vpLogin">Sign in & continue →</button><button class="vp-secondary" type="button" id="vpSignup">Create account</button></div>'+
 '<p><a href="reset-password.html" target="_blank" rel="noopener">Forgot your password?</a></p><p id="vpFeedback" role="status"></p><button class="vp-backlink" id="vpBack" type="button">← Back to review</button></div>');
 $('#vpClose').onclick=closePortal;$('#vpBack').onclick=()=>nextView(3);
 async function auth(signup){
  const email=$('#vpLoginEmail').value.trim(),password=$('#vpLoginPassword').value;
  if(!email||!password||(signup&&password.length<8))return showError('Enter your email and password. New passwords need at least eight characters.');
  const buttons=[$('#vpLogin'),$('#vpSignup'),$('#vpBack')];buttons.forEach(b=>b.disabled=true);
  try{
   const {data,error}=signup?await db.auth.signUp({email,password}):await db.auth.signInWithPassword({email,password});
   if(error)return showError(error.message);
   if(!data.session)return showFeedback('Check your email to confirm your account, then come back to this tab and sign in.');
   ui.user=data.user;render();await submit(ui.payIntent);
  }catch{showError('Sign-in could not be completed. Try again.');}
  finally{buttons.forEach(b=>b.disabled=false);}
 }
 $('#vpLogin').onclick=()=>auth(false);$('#vpSignup').onclick=()=>auth(true);
}
function consultation(){
 window.location.href='index.html?service='+encodeURIComponent('Visa & global mobility')+'&message='+encodeURIComponent('Schengen consultation. Passport: '+ui.nationality+'. Residence: '+ui.residence+'. Purpose: '+ui.purpose+'.')+'#contact';
}
async function reopenApplication(ref){
 if(!db||!/^SB-[A-F0-9]{12}$/.test(ref))return false;
 const {data:{user}}=await db.auth.getUser();
 if(!user){layout(baseHead('Sign in to view your application','Open your account to check payment and documents.')+'<p><a class="vp-primary" href="account.html">Sign in →</a></p>');return true}
 const {data:a,error}=await db.from('visa_applications').select('id,reference,status,payment_status,destination_country,visa_product_id,passport_country,residence_country,contact_email,price_usd,applicant_count').eq('reference',ref).eq('user_id',user.id).maybeSingle();
 if(error||!a){layout(baseHead('Application unavailable','This application could not be found in your account.')+'<p><a href="account.html">My applications</a></p>');return true}
 const dest=destByCode(a.destination_country);
 if(!dest)return false;
 layout(baseHead('Loading application…','Checking your documents.'));
 ui.user=user;ui.app=a;ui.step=3;ui.dest=dest;themeDestination(dest.code);ui.nationality=a.passport_country;ui.residence=a.residence_country;ui.email=a.contact_email;
 // The upload slots use the original traveler order, represented by the count.
 ui.travelers=Array.from({length:a.applicant_count},()=>({}));
 const [docs,products]=await Promise.all([
   db.from('visa_documents').select('traveler_index,document_type').eq('application_id',a.id),
   loadCatalog().catch(()=>[]),
 ]);
 ui.savedFiles=docs.data||[];ui.product=products.find(p=>p.id===a.visa_product_id)||null;
 render();return true;
}
function themeDestination(code){
 if(!/^[a-z]{2}$/.test(code))return;
 const dest=destByCode(code);if(!dest)return;
 document.body.dataset.visaTheme=code;
 const host=$('#visaPortalBody');if(host)host.dataset.visaTheme=code;
 const figure=$('.visa-intro-image'), image=figure?.querySelector('img');
 if(image&&dest.applicationPhoto&&image.getAttribute('src')!==dest.applicationPhoto){
  image.width=dest.photoWidth;image.height=dest.photoHeight;
  image.src=dest.applicationPhoto;figure.hidden=false;
  const heading=$('.visa-intro-copy h1');
  if(heading&&document.body.dataset.destination!==code)heading.textContent=dest.name+' visa assistance';
  const caption=figure.querySelector('.visa-intro-caption'), credit=figure.querySelector('.visa-intro-credit');
  if(caption)caption.textContent=dest.photoCaption;
  if(credit){credit.href='assets/visa-landing/credits.html#'+dest.photoCredit;credit.textContent=code==='id'?'Photo: Philip Nalangan':'Photo credit';}
 }
}
async function openPortal(code){
 const dest=destByCode(code);if(!dest){layout(baseHead('Choose a visa destination','This destination is unavailable. Please choose an available service.')+'<p><a class="vp-primary" href="visas.html#destinations">View all destinations →</a></p>');return;}
 ui.requestId=crypto.randomUUID();ui.dest=dest;themeDestination(dest.code);document.title=dest.name+' Visa Assistance | Sky Bridge';const desc=document.querySelector('meta[name=description]');if(desc)desc.content='Compare '+dest.name+' visa assistance, prices and required traveler information.';ui.step=0;ui.product=null;ui.nationality='';ui.residence='';ui.gcc='';ui.purpose='tourism';ui.travelDate='';ui.travelers=[{}];ui.files.clear();ui.savedFiles=[];ui.consent=false;ui.paymentConsent=false;ui.app=null;ui.email='';ui.phone='';
 const params=new URLSearchParams(location.search);ui.nationality=D.countries.some(c=>c.code===params.get('passport'))?params.get('passport'):'';ui.residence=D.countries.some(c=>c.code===params.get('residence'))?params.get('residence'):'';
 const dialog=$('#visaPortalDialog');if(!dialog)return;
 if(!document.body.dataset.visaDetail){window.location.href='visa-'+encodeURIComponent(code)+'.html';return;}layout(baseHead('Loading visa services…','Retrieving the catalogue.'));
 try{ui.products=await loadCatalog();}catch{catalogError($('#visaPortalBody'),()=>openPortal(code));return;}
 if(!ui.products.length&&!dest.enquiryOnly){layout(baseHead('Services temporarily unavailable','The visa price catalogue cannot be loaded. Please try again later.'));$('#vpClose').onclick=closePortal;return}
 render();
}
function closePortal(){if(document.body.dataset.visaDetail){window.location.href='visas.html#destinations';return;}const d=$('#visaPortalDialog');if(d?.open)d.close();}
async function cards(){
 const holder=$('#destinationCards');if(!holder)return;let all;try{all=await loadCatalog();}catch{catalogError(holder,cards);return;}
 holder.innerHTML=D.destinations.map(d=>{
 const entries=all.filter(p=>p.destination_code===d.code);
 const price=entries.length?Math.min(...entries.map(p=>Number(p.price_usd))):null;
 return '<article class="destination-card" style="--dest-image:url('+d.image+')"><div class="destination-shade"></div><button type="button" class="destination-arrow" data-destination="'+X(d.code)+'" aria-label="Explore '+X(d.name)+' visa services">↗</button><div class="destination-content"><span class="flag">'+d.flag+'</span><h3>'+X(d.name.toUpperCase())+'</h3><div class="destination-details"><span><small>SERVICE</small><strong>'+X(d.enquiryOnly?'Consultation':'Visa services')+'</strong></span><span><small>STAY</small><strong>'+X(d.days)+'</strong></span><span><small>FEES FROM</small><strong>'+(price!==null?fmt(price)+local(price):'Request a quote')+'</strong></span></div></div></article>';
 }).join('');
 window.SkyBridgeCurrency?.render(holder);
 holder.querySelectorAll('[data-destination]').forEach(b=>b.onclick=()=>{window.location.href="visa-"+encodeURIComponent(b.dataset.destination)+".html"});
}
document.addEventListener('DOMContentLoaded',()=>{
 const dialog=$('#visaPortalDialog');if(!dialog)return;
 if(document.body.dataset.visaDetail){const params=new URLSearchParams(location.search), code=params.get('destination')||document.body.dataset.destination, ref=params.get('application');if(ref&&/^SB-[A-F0-9]{12}$/.test(ref)){reopenApplication(ref).catch(()=>layout(baseHead('Application unavailable','Please return to My applications and try again.')));}else if(code)openPortal(code);else layout(baseHead('Choose a visa destination','Select a destination from the visa catalogue.')+'<p><a class="vp-primary" href="visas.html#destinations">View all destinations →</a></p>');}else dialog.addEventListener('click',e=>{if(e.target===dialog)closePortal();});
 cards();
 const hero=$('#visaForm');if(hero){
 $('#passport').innerHTML=options();$('#residency').innerHTML=options();
 $('#destination').innerHTML='<option value="">Select destination</option>'+D.destinations.map(d=>'<option value="'+X(d.code)+'">'+X(d.name)+'</option>').join('')+'<option value="other">Another destination</option>';
 hero.addEventListener('submit',e=>{e.preventDefault();const c=$('#destination').value,passport=$('#passport').value,residence=$('#residency').value;if(c==='other'){window.location.href='index.html?service='+encodeURIComponent('Visa & global mobility')+'#contact';return;}window.location.href='visa-'+encodeURIComponent(c)+'.html?'+new URLSearchParams({passport,residence});});}

 window.SkyBridgeVisa={open:openPortal};
});
})();
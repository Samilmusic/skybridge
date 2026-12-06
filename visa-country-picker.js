/* Progressive enhancement: the native country value still drives eligibility and submission. */
(()=>{
'use strict';
let current=null, serial=0;
const shortCodes={uk:'GB',usa:'US',uae:'AE'};
const aliases={
 AE:'UAE Dubai Emirati Emirates امارات دبی', GB:'UK Britain England United Kingdom بریتانیا انگلیس', US:'USA America United States آمریکا',
 IR:'Iran Persia Iranian ایران', TR:'Türkiye Turkey Turkish ترکیه', OM:'Oman Omani عمان', AZ:'Azerbaijani Azerbaijan آذربایجان',
 RU:'Russian Russia روسیه', CN:'China Chinese چین', TH:'Thailand Thai تایلند', ID:'Indonesia Indonesian اندونزی',
 QA:'Qatar Qatari قطر', SA:'Saudi Arabia عربستان', CA:'Canada کانادا', DE:'Deutschland Germany آلمان', FR:'France فرانسه',
 IN:'India Indian هند', PK:'Pakistan Pakistani پاکستان', AF:'Afghanistan Afghan افغانستان', KZ:'Kazakhstan قزاقستان', PH:'Philippines Filipino فیلیپین',
};
const fold=v=>String(v||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[.\u200c’-]/g,' ').trim();
function make(tag,attrs={}){
 const el=document.createElement(tag);
 for(const [key,val] of Object.entries(attrs)){if(key==='text')el.textContent=val;else el.setAttribute(key,val);}
 return el;
}
function close(restore=false){
 const state=current;if(!state)return;
 current=null;
 state.pop.hidden=true;state.button.setAttribute('aria-expanded','false');
 state.input.removeAttribute('aria-activedescendant');
 if(restore&&state.button.isConnected)state.button.focus();
}
function attach(select,index,host){
 const original=select.closest('label.vp-field');
 if(!original||select.dataset.searchable)return;
 const label=original.querySelector('span')?.textContent||'Select country';
 const uid='vp-country-'+(++serial), key=select.id||'traveler-'+index;
 const control=make('div',{class:'vp-field vp-country-field','data-country-key':key});
 const caption=make('span',{id:uid+'-label',text:label});
 const value=make('span',{class:'vp-country-value',id:uid+'-value'});
 const indicator=make('span',{class:'vp-country-icon','aria-hidden':'true'});
 const button=make('button',{type:'button',class:'vp-country-trigger','aria-expanded':'false','aria-controls':uid+'-picker','aria-labelledby':uid+'-label '+uid+'-value'});
 button.append(value,indicator);
 const pop=make('div',{class:'vp-country-popup',id:uid+'-picker',hidden:''});
 const input=make('input',{type:'search',class:'vp-country-search',placeholder:'Search country or code','aria-label':'Search '+label.toLowerCase(),autocomplete:'off',
  role:'combobox','aria-autocomplete':'list','aria-controls':uid+'-choices','aria-expanded':'true','aria-haspopup':'listbox'});
 const list=make('div',{class:'vp-country-list',id:uid+'-choices',role:'listbox','aria-labelledby':uid+'-label'});
 const status=make('p',{class:'vp-country-empty',role:'status',hidden:''});
 pop.append(input,list,status);
 const codes=[...select.options].filter(o=>o.value).map(o=>({code:o.value,text:o.textContent.trim(),name:fold(o.textContent.replace(/^[\u{1F1E6}-\u{1F1FF}]+\s*/u,'')),search:fold(o.textContent+' '+o.value+' '+(aliases[o.value]||''))}));
 let results=[],active=-1;
 function display(){value.textContent=select.selectedOptions[0]?.textContent.trim()||'Select country';}
 function activeAt(i,scroll=true){
  if(!results.length)return;
  active=(i+results.length)%results.length;
  const option=list.children[active];
  Array.from(list.children).forEach((el,j)=>el.classList.toggle('vp-country-active',j===active));
  input.setAttribute('aria-activedescendant',option.id);
  if(scroll){
   if(option.offsetTop<list.scrollTop)list.scrollTop=option.offsetTop;
   else if(option.offsetTop+option.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=option.offsetTop+option.offsetHeight-list.clientHeight;
  }
 }
 function filter(){
  const query=fold(input.value), compact=query.replace(/\s+/g,''), direct=shortCodes[compact]||(compact.length===2?compact.toUpperCase():'');
  const words=query.split(/\s+/).filter(Boolean);
  const rank=c=>c.code===direct?0:c.name===query?1:c.name.startsWith(query)?2:3;
  results=codes.filter(c=>c.code===direct||words.every(word=>c.search.includes(word)));
  if(words.length)results.sort((a,b)=>rank(a)-rank(b));
  const fragment=document.createDocumentFragment();
  results.forEach((c,i)=>fragment.append(make('div',{class:'vp-country-option',id:uid+'-option-'+i,role:'option','aria-selected':String(c.code===select.value),'data-choice':String(i),text:c.text})));
  list.replaceChildren(fragment);list.scrollTop=0;
  status.hidden=results.length>0;status.textContent=results.length?'':'No countries match your search.';
  active=-1;input.removeAttribute('aria-activedescendant');
  if(results.length&&words.length)activeAt(0,false);
 }
 function open(){
  if(current?.button===button){close(true);return;}
  close();
  current={button,input,pop,control};
  pop.hidden=false;button.setAttribute('aria-expanded','true');input.value='';filter();
  input.focus({preventScroll:true});
 }
 function choose(i){
  const item=results[i];if(!item)return;
  select.value=item.code;display();close();
  select.dispatchEvent(new Event('change',{bubbles:true}));
  const next=button.isConnected?button:[...host.querySelectorAll('[data-country-key]')].find(x=>x.dataset.countryKey===key)?.querySelector('button');
  next?.focus({preventScroll:true});
 }
 button.onclick=open;
 button.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();if(current?.button!==button)open();if(results.length)activeAt(0);}});
 input.addEventListener('input',filter);
 input.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const delta=e.key==='ArrowDown'?1:-1;activeAt(active<0?(delta>0?0:results.length-1):active+delta);}
  else if(e.key==='Enter'){e.preventDefault();if(results.length)choose(active<0?0:active);}
  else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}
 });
 list.addEventListener('click',e=>{const o=e.target.closest('[data-choice]');if(o)choose(Number(o.dataset.choice));});
 select.addEventListener('change',display);
 select.hidden=true;select.dataset.searchable='true';
 original.replaceWith(control);control.append(caption,select,button,pop);display();
}
document.addEventListener('pointerdown',e=>{if(current&&!current.control.contains(e.target))close();});
document.addEventListener('focusin',e=>{if(current&&!current.control.contains(e.target))close();});
window.SkyBridgeCountryPicker={enhance(host){
 if(!host)return;
 if(current&&!current.control.isConnected)close();
 host.querySelectorAll('#vpNationality,#vpResidence,select[name=nationality]').forEach((el,i)=>attach(el,i,host));
}};
})();

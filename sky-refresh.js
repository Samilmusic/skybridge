/* Shared bilingual controls for the homepage and the visa desk. */
(() => {
 'use strict';
 const textAttrs=[['data-i18n-place','placeholder'],['data-i18n-aria','aria-label'],['data-i18n-title','title']];
 const languages=['en','ar'],storageKey='skybridge-language';
 const strings={
  skip:['Skip to content','انتقل إلى المحتوى'],
  brand_home:['Sky Bridge FZE LLC home','الصفحة الرئيسية لسكاي بريدج'],
  main_navigation:['Main navigation','التنقل الرئيسي'],
  mobile_navigation:['Mobile menu','القائمة على الهاتف'],
  nav_visa:['Visa & travel','التأشيرات والسفر'],
  nav_experiences:['UAE experiences','تجارب الإمارات'],
  nav_business:['For business','للأعمال'],
  nav_about:['About us','من نحن'],
  nav_company:['About Sky Bridge','عن سكاي بريدج'],
  nav_contact:['Contact our team','تواصل مع فريقنا'],
  nav_signin:['Sign in','تسجيل الدخول'],
  nav_menu:['Menu','القائمة'],
  language:['Choose language','اختر اللغة'],
  footer_intro:['Travel assistance, UAE experiences and digital solutions for your business.','مساعدة في السفر وتجارب في الإمارات وحلول رقمية لأعمالك.'],
  footer_city:['Ajman, United Arab Emirates','عجمان، الإمارات العربية المتحدة'],
  footer_address:['26, Amber Gem Tower','٢٦، برج أمبر جيم'],
  footer_navigation:['Footer services','الخدمات في تذييل الصفحة'],
  footer_contact:['Contact and company','التواصل والشركة'],
  footer_legal:['Legal','معلومات قانونية'],
  footer_find:['Find your way','تصفح الخدمات'],
  footer_talk:['Talk to our team','تحدث مع فريقنا'],
  footer_visas:['Visa services','خدمات التأشيرات'],
  footer_travel:['Travel support','دعم السفر'],
  footer_tech:['Technology & software','التقنية والبرمجيات'],
  footer_ads:['Advertising & growth','الإعلان والنمو'],
  footer_wa:['WhatsApp us','راسلنا عبر واتساب'],
  footer_request:['Send a request','أرسل طلباً'],
  footer_privacy:['Privacy notice','إشعار الخصوصية'],
  footer_terms:['Service terms','شروط الخدمة'],
  footer_email_label:['Domain email placeholder','بريد النطاق قيد الإعداد'],
  footer_ajman:['AJMAN · UAE','عجمان · الإمارات'],
  footer_credits:['Photo credits','مصادر الصور'],
  whatsapp:['Contact Sky Bridge on WhatsApp','تواصل مع سكاي بريدج على واتساب'],
  footer_disclaimer:['Visa decisions are made by the relevant authorities.','تتخذ الجهات المختصة قرارات التأشيرات.']
 };
 const sourceText=new WeakMap(),sourceAttributes=new WeakMap();
 let language='en';
 try{const saved=localStorage.getItem(storageKey);if(languages.includes(saved))language=saved}catch{}
 const t=(key,fallback)=>window.SkyPageMessages?.[language]?.[key]??strings[key]?.[languages.indexOf(language)]??window.SkyPageMessages?.en?.[key]??fallback??key;
 const setLanguage=next=>{
  if(!languages.includes(next))return;
  language=next;
  const root=document.documentElement;
  root.lang=next;root.dir=next==='en'?'ltr':'rtl';
  try{localStorage.setItem(storageKey,next)}catch{}
  for(const el of document.querySelectorAll('[data-i18n]')){
   if(!sourceText.has(el))sourceText.set(el,el.textContent);
   el.textContent=t(el.dataset.i18n,sourceText.get(el));
  }
  for(const [marker,attribute] of textAttrs){
   for(const el of document.querySelectorAll('['+marker+']')){
    if(!sourceAttributes.has(el))sourceAttributes.set(el,{});
    const source=sourceAttributes.get(el);
    if(!(attribute in source))source[attribute]=el.getAttribute(attribute)??'';
    el.setAttribute(attribute,t(el.getAttribute(marker),source[attribute]));
   }
  }
  const selector=document.getElementById('skyLanguage'),current=document.querySelector('.sky-language-code');
  if(selector)selector.value=next;
  if(current)current.textContent={en:'EN',ar:'ع'}[next];
  document.dispatchEvent(new CustomEvent('sky-language',{detail:{language:next,lang:next,dir:root.dir}}));
 };
 window.SkyUI={t,get lang(){return language},get language(){return language},setLanguage};
 document.addEventListener('DOMContentLoaded',()=>{
  const menu=document.getElementById('mobileMenu'),toggle=document.getElementById('menuToggle');
  if(menu&&toggle){
   const showMenu=open=>{menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open))};
   toggle.onclick=()=>showMenu(menu.hidden);
   menu.querySelectorAll('a').forEach(a=>{a.onclick=()=>showMenu(false)});
   document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){showMenu(false);toggle.focus()}},true);
  }
  const selector=document.getElementById('skyLanguage');
  if(selector){
   selector.addEventListener('change',()=>setLanguage(selector.value));
   const shell=selector.closest('.sky-language');if(shell)shell.hidden=false;
  }
  setLanguage(language);
 });
})();

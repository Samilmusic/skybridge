const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function visaReceipt(reference, cents){
 if(!/^SB-[A-F0-9]{12}$/.test(reference)||!Number.isSafeInteger(cents)||cents<200)throw new Error('Invalid receipt');
 const amount=(cents/100).toFixed(2);
 const url='https://skybridgefze.com/track-visa.html?reference='+encodeURIComponent(reference);
 const first='We received your payment of '+amount+' USD for visa assistance.';
 const second='Your tracking reference is '+reference+'.';
 const third='Sign in to Sky Bridge to see your application status and any next steps.';
 const fourth='Payment does not mean visa approval.';
 return {
  subject:'Sky Bridge | Visa payment confirmed',
  text:[first,second,third,fourth,'Track my application: '+url].join('\n\n'),
  html:'<main style="max-width:640px;margin:auto;padding:24px;color:#34172a;font:16px/1.6 Arial,sans-serif"><h1 style="font-size:24px">Visa payment confirmed</h1><p>'+escapeHTML(first)+'</p><p>Your tracking reference is <strong>'+escapeHTML(reference)+'</strong>.</p><p>'+third+'</p><p><a href="'+escapeHTML(url)+'" style="display:inline-block;background:#6a2048;color:#fff;border-radius:8px;padding:10px 18px">Track my application</a></p><p>'+fourth+'</p></main>',
 };
}

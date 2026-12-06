export const kinds = Object.freeze({
  business: 'Sky Bridge business services',
  visa: 'Sky Bridge visa assistance',
  experience: 'Sky Bridge UAE experience reservation',
});
export const origin = 'https://skybridgefze.com';
export function validInput(x) {
  return x && typeof x.reference === 'string' && /^SB-(E-)?[A-F0-9]{12}$/.test(x.reference) &&
   Object.hasOwn(kinds,x.kind) && ['create','check'].includes(x.action) &&
   (x.action==='check' || (Number.isSafeInteger(x.amount_fils) && x.amount_fils>=200 && x.amount_fils<=100000000));
}
export function canQuote(kind,row) {
  if (!row) return false;
  if (kind==='visa') return ['reviewing','documents_required'].includes(row.status);
  return row.status==='contacted' && (kind==='experience' ? row.category==='experience' :
   kind==='business' && (['technology','advertising'].includes(row.category) || (row.category==='general' && ['Technology & software','Advertising & marketing'].includes(row.service))));
}
export function checkoutParams(q) {
  return new URLSearchParams({
    mode:'payment',
    client_reference_id:q.reference,
    'line_items[0][quantity]':'1',
    'line_items[0][price_data][currency]':'aed',
    'line_items[0][price_data][unit_amount]':String(q.amount_fils),
    'line_items[0][price_data][product_data][name]':kinds[q.kind],
    'payment_method_types[0]':'card',
    'metadata[skybridge_reference]':q.reference,
    'metadata[skybridge_kind]':q.kind,
    expires_at:String(Math.floor(Date.parse(q.created_at)/1000)+23*60*60),
    success_url:origin+'/payment-return.html',
    cancel_url:origin+'/payment-return.html?cancelled=1',
  });
}
export function validateSession(s,q) {
  return s && s.livemode===true && typeof s.id==='string' && /^cs_live_[A-Za-z0-9]+$/.test(s.id) &&
    (!q.session_id || s.id===q.session_id) && s.mode==='payment' &&
    s.client_reference_id===q.reference && s.amount_total===q.amount_fils && s.currency==='aed' &&
    s.metadata?.skybridge_kind===q.kind && s.metadata?.skybridge_reference===q.reference;
}
export function sessionView(s,q) {
  if (!validateSession(s,q)) throw new Error('session mismatch');
  let state = s.payment_status==='paid' ? 'paid' : s.status==='expired' ? 'expired' : s.status==='open' ? 'awaiting_payment' : 'pending';
  let url = null;
  if (state==='awaiting_payment' && s.url) {
    const u=new URL(s.url);
    if (u.origin!=='https://checkout.stripe.com'||u.username||u.password||!u.pathname.startsWith('/c/pay/')) throw new Error('untrusted checkout URL');
    url=u.href;
  }
  return { reference:q.reference, status:state, amount_fils:q.amount_fils, url };
}

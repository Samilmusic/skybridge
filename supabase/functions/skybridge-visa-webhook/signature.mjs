export async function signedStripePayload(raw,header,secret,now=Math.floor(Date.now()/1000)){
  if(typeof header!=='string'||header.length>2048)return false;
  const parts=header.split(',').map(s=>s.trim());
  const times=parts.filter(s=>s.startsWith('t='));
  if(times.length!==1||!/^t=\d{9,11}$/.test(times[0]))return false;
  const t=times[0].slice(2);
  if(Math.abs(now-Number(t))>300)return false;
  const signatures=parts.filter(s=>/^v1=[0-9a-f]{64}$/.test(s)).map(s=>Uint8Array.from(s.slice(3).match(/../g),p=>parseInt(p,16)));
  if(!signatures.length)return false;
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const body=encoder.encode(t+'.'+raw);
  const valid=await Promise.all(signatures.map(s=>crypto.subtle.verify('HMAC',key,s,body)));
  return valid.some(Boolean);
}

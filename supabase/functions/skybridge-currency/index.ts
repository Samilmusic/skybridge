import { visitorRate } from './core.mjs';
const allowed=new Set(['https://skybridgefze.com','https://www.skybridgefze.com']);
Deno.serve(async req=>{
 const headers=new Headers({'Cache-Control':'private, no-store','Content-Type':'application/json','Vary':'Origin','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'apikey'});
 const origin=req.headers.get('origin')||'';
 if(origin&&!allowed.has(origin))return new Response(null,{status:403,headers});
 if(origin)headers.set('Access-Control-Allow-Origin',origin);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='GET')return new Response(null,{status:405,headers});
 // This edge geolocation hint is display-only. Never infer billing or eligibility from an IP.
 const country=req.headers.get('cf-ipcountry');
 const guess=new URL(req.url).searchParams.get('country');
 // The fallback value comes from this same Supabase gateway's Cloudflare trace.
 // A caller-supplied override cannot affect pricing, access or checkout currency.
 const effective=/^[A-Z]{2}$/.test(country||'')&&!['XX','T1'].includes(country||'')?country:guess;
 return new Response(JSON.stringify(await visitorRate(effective)),{headers});
});

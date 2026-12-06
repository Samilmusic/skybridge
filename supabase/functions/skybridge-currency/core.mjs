import currencies from './currencies.mjs';
const ages={fresh:4*60*60*1000,maxRate:7*24*60*60*1000};
const memo=new Map(), ongoing=new Map();
export function currencyForCountry(country) {
  return typeof country==='string' && /^[A-Z]{2}$/.test(country)&&Object.hasOwn(currencies,country)
    ? currencies[country] : null;
}
export function checkedRate(row,currency,now=Date.now()){
  if(row?.base!=='USD'||row?.quote!==currency||typeof row.rate!=='number'||row.rate<=0||
    !Number.isFinite(row.rate)||typeof row.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return null;
  const when=Date.parse(row.date+'T00:00:00Z');
  if(!Number.isFinite(when)||when>now||now-when>ages.maxRate||new Date(when).toISOString().slice(0,10)!==row.date) return null;
  return {currency, rate:row.rate, date:row.date};
}
export async function visitorRate(country,upstream=fetch,now=Date.now()){
  const currency=currencyForCountry(country);
  if(!currency||currency==='USD')return null;
  const prior=memo.get(currency);
  if(prior&&now-prior.at<ages.fresh)return prior.value;
  if(ongoing.has(currency))return await ongoing.get(currency);
  const work=(async()=>{
    try{
      const r=await upstream('https://api.frankfurter.dev/v2/rate/usd/'+currency.toLowerCase(),{signal:AbortSignal.timeout(2200),redirect:'error',headers:{Accept:'application/json'}});
      if(!r.ok)throw new Error('FX API unavailable');
      const value=checkedRate(await r.json(),currency,now);
      memo.set(currency,{at:value?now:now-ages.fresh+300000,value});
      return value;
    }catch{
      const value=prior?.value&&checkedRate({base:'USD',quote:currency,rate:prior.value.rate,date:prior.value.date},currency,now);
      memo.set(currency,{at:now-ages.fresh+300000,value:value||null});
      return value||null;
    }
  })();
  ongoing.set(currency,work);
  try{return await work;}finally{ongoing.delete(currency);}
}

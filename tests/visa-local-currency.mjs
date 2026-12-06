import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {currencyForCountry,checkedRate,visitorRate} from '../supabase/functions/skybridge-currency/core.mjs';
const now=Date.parse('2026-12-06T17:00:00Z');
assert.deepEqual(['AE','GB','DE','JP','US','XX','toString'].map(currencyForCountry), ['AED','GBP','EUR','JPY','USD',null,null]);
const eur={base:'USD',quote:'EUR',rate:0.91,date:'2026-12-05'};
for(const row of [{...eur,rate:Infinity},{...eur,base:'AED'},{...eur,date:'2026-11-01'},{...eur,date:'2026-11-31'},{...eur,date:'2026-12-07'}])assert.equal(checkedRate(row,'EUR',now),null);
let calls=[];
const upstream=async url=>{calls.push(url);return {ok:true,json:async()=>eur};};
for(let n=0;n<2;n++)assert.deepEqual(await visitorRate('DE',upstream,now),{currency:'EUR',rate:0.91,date:'2026-12-05'});
assert.deepEqual(calls,['https://api.frankfurter.dev/v2/rate/usd/eur']);
assert.equal(await visitorRate('US',upstream,now),null);
assert.equal(await visitorRate('XX',upstream,now),null);
const date=new Date().toISOString().slice(0,10);
const node={dataset:{localUsd:'100'},textContent:'',style:{},hidden:true};
const doc={readyState:'complete',documentElement:{lang:'en'},querySelectorAll:()=>[node]};
const window={SKYBRIDGE_CONFIG:{supabaseUrl:'https://example.invalid'}}, requests=[];
function okay(body){return {ok:true,json:async()=>body,text:async()=>body};}
vm.runInNewContext(fs.readFileSync(new URL('../visa-currency.js',import.meta.url),'utf8'),{window,document:doc,Intl,URL,AbortSignal,fetch:async addr=>{
 requests.push(String(addr));
 if(String(addr).endsWith('/cdn-cgi/trace'))return okay('a=d\nloc=GB\ntls=TLSv1.3\n');
 return okay(addr.searchParams.get('country')==='GB'?{date,currency:'GBP',rate:0.8}:null);
}});
await new Promise(resolve=>setTimeout(resolve,10));
assert.equal(node.hidden,false);assert.match(node.textContent,/GBP.*80\.00/);
assert.equal(requests.length,3);
assert.equal(new URL(requests[2]).searchParams.get('country'),'GB');
console.log('PASS visitor country, USD fallback, cached and validated rates, local display and geo fallback.');

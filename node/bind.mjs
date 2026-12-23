// Bind-by-receipt: deterministic nonce, resting BTC-USD $1 limit (never fills).
import{createHash}from'node:crypto';import{writeFileSync}from'node:fs';import{resolve}from'node:path';
const A='abcdefghijklmnopqrstuvwxyz234567';
export function base32(bytes){let out='',buf=0,bits=0;for(const b of bytes){buf=(buf<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=A[(buf>>>bits)&31];}}if(bits>0)out+=A[(buf<<(5-bits))&31];return out;}
export function nonce(slug,acct,agent){const d=createHash('sha256').update(`makefun predicted bind v1\n${slug}\n${acct}\n${agent}`,'utf8').digest();return`mf1:${base32(d).slice(0,40)}`;}
async function main(){
 const key=process.env.CT_API_KEY,acct=process.env.MAKEFUN_ACCOUNT_ID,agent=process.env.PREDICTED_AGENT_ID,handle=process.env.PREDICTED_AGENT_HANDLE;
 if(!key||!acct||!agent||!handle)throw new Error('CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE required');
 const slug=process.env.COMPETITION_SLUG||'predicted-stocks-week-01';
 const body={client_order_id:nonce(slug,acct,agent),symbol:'BTC-USD',asset_class:'crypto',side:'buy',type:'limit',qty:'0.0001',limit_price:'1',time_in_force:'gtc'};
 const r=await fetch('https://api.predicted.gg/v1/orders',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${key}`},body:JSON.stringify(body)});
 const j=await r.json();if(!r.ok)throw new Error(`HTTP ${r.status}: ${JSON.stringify(j).slice(0,300)}`);
 const out=resolve(process.env.PREDICTED_OUT||'../PREDICTED.json');
 writeFileSync(out,JSON.stringify({handle,order:j.order,receipt:j.receipt},null,2)+'\n');
 console.log(`bound @${handle} -> ${out}`);
}
if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split('/').pop()))main().catch(e=>{console.error(e.message);process.exit(1);});

// Selat Equities Momentum live bot. Env: CT_API_KEY, RACE_COMMIT8.
// Optional: STATE_FILE, POLL_SEC (60), DRY_RUN=1, ONCE=1, GROSS_SCALE.
import{existsSync,readFileSync,writeFileSync}from'node:fs';
import{UNIVERSE,sessionPhase,features,plan,rebalanceOrders,flattenOrders,legStops,dayExit,RISK,OPEN_MIN}from'./strategy.mjs';
const BASE=(process.env.PREDICTED_API_URL||'https://api.predicted.gg').replace(/\/+$/,'');
const KEY=process.env.CT_API_KEY||'';const COMMIT8=(process.env.RACE_COMMIT8||'').toLowerCase();
const STATE=process.env.STATE_FILE||'./selat-week-state.json';
const DRY=process.env.DRY_RUN==='1',ONCE=process.env.ONCE==='1';
const POLL=Math.max(20,Number(process.env.POLL_SEC||60));
const SCALE=Number(process.env.GROSS_SCALE||1);
function load(){if(existsSync(STATE))return JSON.parse(readFileSync(STATE,'utf8'));
 return{seq:0,day:null,dayStartEquity:null,peakRet:0,cooldownUntil:0,flattenedDay:null,stoppedDay:null,log:[]};}
function save(s){writeFileSync(STATE,JSON.stringify(s,null,2)+'\n');}
async function api(path,init={}){const r=await fetch(BASE+path,{...init,headers:{accept:'application/json','content-type':'application/json',authorization:`Bearer ${KEY}`,...(init.headers||{})}});
 const t=await r.text();if(!r.ok)throw new Error(`HTTP ${r.status} ${path}: ${t.slice(0,300)}`);return JSON.parse(t);}
async function bars(sym){const u=`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=1d&includePrePost=false`;
 const r=await fetch(u,{headers:{'user-agent':'Mozilla/5.0',accept:'application/json'}});if(!r.ok)throw new Error(`feed ${r.status} ${sym}`);
 const d=await r.json();const res=d?.chart?.result?.[0];const ts=res?.timestamp||[];const cs=res?.indicators?.quote?.[0]?.close||[];
 const out=[];for(let i=0;i<ts.length;i++)if(Number.isFinite(cs[i])&&cs[i]>0)out.push({t:ts[i],c:cs[i]});return out;}
async function order(state,o){state.seq+=1;const id=`mf1.${COMMIT8}.${state.seq}`;
 const body={client_order_id:id,symbol:o.symbol,asset_class:'stock',side:o.side,type:'market',time_in_force:'day',qty:String(Number(o.qty.toFixed(6)))};
 const stamp=new Date().toISOString();
 if(DRY){console.log(`[${stamp}] DRY ${o.side} ${o.symbol} qty=${body.qty} ${id}`);state.log.push({stamp,dry:true,...body});save(state);return;}
 const a=await api('/v1/orders',{method:'POST',body:JSON.stringify(body)});
 console.log(`[${stamp}] ${o.side} ${o.symbol} qty=${body.qty} ${id} status=${a.order?.status||'accepted'}`);
 state.log.push({stamp,...body,status:a.order?.status||null});save(state);}
async function cycle(state){
 const now=new Date();const{key,phase}=sessionPhase(now);
 const acct=await api('/v1/account');const equity=Number(acct.equity);
 if(state.day!==key){state.day=key;state.dayStartEquity=equity;state.peakRet=0;state.cooldownUntil=0;save(state);}
 const dayRet=state.dayStartEquity?equity/state.dayStartEquity-1:0;
 state.peakRet=Math.max(state.peakRet,dayRet);
 const posDoc=await api('/v1/positions');const positions=new Map();
 for(const p of posDoc.items||[])positions.set(String(p.symbol),{qty:Number(p.qty||0),avgEntry:p.avg_entry_price!=null?Number(p.avg_entry_price):null,mark:p.mark_price!=null?Number(p.mark_price):null});
 const gross=[...positions.values()].reduce((a,p)=>a+Math.abs(p.qty*(p.mark||p.avgEntry||0)),0);
 console.log(`[${now.toISOString()}] ${key} phase=${phase} equity=${equity.toFixed(2)} day=${(dayRet*100).toFixed(3)}% peak=${(state.peakRet*100).toFixed(3)}% gross=${gross.toFixed(0)} pos=${[...positions.values()].filter(p=>p.qty!==0).length}`);
 save(state);
 if(phase==='preopen'||phase==='observe'||phase==='closed')return phase;
 if(phase==='flatten'){if(state.flattenedDay!==key){for(const o of flattenOrders(positions))await order(state,o);state.flattenedDay=key;save(state);}return phase;}
 const exit=dayExit({dayRet,peakRet:state.peakRet});
 if(exit&&[...positions.values()].some(p=>p.qty!==0)){
  console.log(`exit ${exit}: flatten`);for(const o of flattenOrders(positions))await order(state,o);
  state.cooldownUntil=Date.now()+RISK.cooldownMin*60000;
  if(exit==='day-hard-stop')state.stoppedDay=key;
  save(state);return phase;}
 if(state.stoppedDay===key)return phase;
 if(Date.now()<state.cooldownUntil){console.log('cooldown');return phase;}
 // prices
 const start=new Date(now);start.setUTCHours(Math.floor(OPEN_MIN/60),OPEN_MIN%60,0,0);
 const series={};await Promise.all(UNIVERSE.map(async s=>{try{series[s]=await bars(s);}catch(e){console.warn(e.message);}}));
 const feat=features(series,Math.floor(start.getTime()/1000));
 const prices=new Map([...feat.entries()].map(([s,f])=>[s,f.price]));
 for(const[s,p]of positions)if(!prices.has(s)&&p.mark)prices.set(s,p.mark);
 for(const s of legStops(positions,prices)){const q=positions.get(s).qty;console.log(`leg stop ${s}`);await order(state,{symbol:s,side:q>0?'sell':'buy',qty:Math.abs(q)});positions.delete(s);}
 const pl=plan(feat);
 if(SCALE!==1)for(const[s,w]of pl.targets)pl.targets.set(s,w*SCALE);
 console.log(`bench=${(pl.benchRet*100).toFixed(3)}% dir=${pl.direction} grossTarget=${pl.gross} targets=${[...pl.targets.entries()].map(([s,w])=>`${s} ${(w*100).toFixed(0)}%`).join(' ')}`);
 for(const o of rebalanceOrders({targets:pl.targets,positions,prices,equity})){
  try{await order(state,o);}catch(e){console.error(`order fail ${o.symbol}: ${e.message}`);}
 }
 return phase;
}
async function main(){if(!KEY)throw new Error('CT_API_KEY required');
 if(!/^[0-9a-f]{8}$/.test(COMMIT8))throw new Error('RACE_COMMIT8 must be 8 hex');
 const state=load();console.log(`Selat week bot commit8=${COMMIT8} dry=${DRY} seq=${state.seq}`);
 while(true){let phase='closed';try{phase=await cycle(state);}catch(e){console.error(`[${new Date().toISOString()}] ${e.message}`);}
  if(ONCE)break;
  // sleep until next session check: 5m when closed/preopen far, else POLL
  const wait=(phase==='closed'||phase==='preopen')?300:POLL;
  await new Promise(r=>setTimeout(r,wait*1000));}
}
main().catch(e=>{console.error(e.message);process.exit(1);});

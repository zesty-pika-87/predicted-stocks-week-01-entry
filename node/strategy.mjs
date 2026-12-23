// Selat Equities Momentum — predicted-stocks-week-01 strategy logic.
// Benchmark is the #1 desk, not the prize cutoff: the one-day stocks race
// was won at +19% with 2x equities buying power, so a 75% long-only book
// cannot contend. This desk runs up to ~185% gross, both directions,
// concentrated in the strongest (or weakest) intraday names, and flattens
// every session. MPPM(gamma=10) over five daily splits punishes variance,
// so the aggression is paired with a hard daily loss cap, per-leg stops,
// a profit trail, and no overnight carry: five steady positive days beat
// one lottery day.
export const UNIVERSE=['QQQ','TQQQ','SOXL','SPY','UPRO','NVDA','TSLA','AMD','MSTR','COIN','PLTR','SMCI','ARM','AVGO','META','HOOD','MU','BABA','SHOP','ORCL','ANET','VRT','IONQ','ASTS','CRWV','NBIS','NFLX','APP','CRWD'];
export const BENCH='QQQ';
export const SESSIONS={'2026-12-23':21*60,'2026-12-24':18*60,'2026-12-28':21*60,'2026-12-29':21*60,'2026-12-30':21*60};
export const OPEN_MIN=14*60+30;
export const RISK={grossStrong:1.85,grossMid:1.25,grossWeak:0.75,perName:0.55,topN:5,dayStop:-0.012,dayHardStop:-0.02,legStop:0.02,trailArm:0.025,trailGive:0.009,minDelta:1500,cooldownMin:45};
export function sessionPhase(now){
 const key=now.toISOString().slice(0,10);const close=SESSIONS[key];
 if(!close)return{key,phase:'closed',closeMin:null};
 const m=now.getUTCHours()*60+now.getUTCMinutes();
 if(m<OPEN_MIN)return{key,phase:'preopen',closeMin:close};
 if(m<OPEN_MIN+10)return{key,phase:'observe',closeMin:close};
 if(m>=close-10)return{key,phase:'flatten',closeMin:close};
 return{key,phase:'trade',closeMin:close};
}
export function features(series,startSec){
 const out=new Map();
 for(const[s,bars]of Object.entries(series)){
  const inS=bars.filter(b=>b.t>=startSec&&b.c>0);if(inS.length<2)continue;
  const first=inS[0].c,last=inS[inS.length-1].c;
  const ago=inS[Math.max(0,inS.length-7)].c; // ~30m on 5m bars
  const ago3=inS[Math.max(0,inS.length-4)].c;
  out.set(s,{price:last,ret:last/first-1,mom30:last/ago-1,mom15:last/ago3-1,bars:inS.length});
 }return out;
}
// Direction from benchmark day+recent momentum; score blends day return,
// 30m and 15m momentum so rotation follows what is moving now.
export function plan(feat,risk=RISK){
 const b=feat.get(BENCH);if(!b)return{direction:0,gross:0,targets:new Map(),benchRet:0};
 const benchScore=b.ret+1.5*b.mom30;
 const direction=benchScore>=0.0015?1:benchScore<=-0.0015?-1:(b.ret>=0?1:-1);
 const strength=Math.abs(benchScore);
 const gross=strength>=0.004?risk.grossStrong:strength>=0.0015?risk.grossMid:risk.grossWeak;
 const rows=[...feat.entries()].map(([s,f])=>({s,...f,score:direction*(f.ret+1.2*f.mom30+0.8*f.mom15)}))
  .filter(r=>r.score>0.001).sort((a,b2)=>b2.score-a.score).slice(0,risk.topN);
 const targets=new Map();if(!rows.length)return{direction,gross:0,targets,benchRet:b.ret};
 const raw=rows.map(r=>Math.max(0.002,r.score));const sum=raw.reduce((a,x)=>a+x,0);
 rows.forEach((r,i)=>targets.set(r.s,direction*Math.min(risk.perName,gross*raw[i]/sum)));
 // rescale toward gross if caps left room
 let tot=[...targets.values()].reduce((a,x)=>a+Math.abs(x),0);
 if(tot<gross*0.92&&rows.length>=4){const k=Math.min(gross/tot,1.3);for(const[s,w]of targets)targets.set(s,Math.sign(w)*Math.min(risk.perName,Math.abs(w)*k));}
 return{direction,gross,targets,benchRet:b.ret,benchScore};
}
// Orders to move signed positions toward signed target weights.
export function rebalanceOrders({targets,positions,prices,equity,risk=RISK}){
 const orders=[];const syms=new Set([...targets.keys(),...positions.keys()]);
 for(const s of syms){
  const price=prices.get(s);if(!price)continue;
  const held=(positions.get(s)?.qty||0)*price;
  const target=(targets.get(s)||0)*equity;
  const delta=target-held;
  if(Math.abs(delta)<risk.minDelta)continue;
  orders.push({symbol:s,side:delta>0?'buy':'sell',qty:Math.abs(delta)/price,notional:Math.abs(delta)});
 }return orders.sort((a,b)=>b.notional-a.notional);
}
export function flattenOrders(positions){
 const o=[];for(const[s,p]of positions)if(p.qty!==0)o.push({symbol:s,side:p.qty>0?'sell':'buy',qty:Math.abs(p.qty)});
 return o;
}
export function legStops(positions,prices,risk=RISK){
 const o=[];for(const[s,p]of positions){
  const price=prices.get(s);if(!price||!p.avgEntry||p.qty===0)continue;
  const r=Math.sign(p.qty)*(price/p.avgEntry-1);
  if(r<=-risk.legStop)o.push(s);
 }return o;
}
export function dayExit({dayRet,peakRet,risk=RISK}){
 if(dayRet<=risk.dayHardStop)return'day-hard-stop';
 if(dayRet<=risk.dayStop)return'day-stop';
 if(peakRet>=risk.trailArm&&peakRet-dayRet>=risk.trailGive)return'profit-trail';
 return null;
}

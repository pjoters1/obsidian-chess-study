// Stockfish.js 10.0.2: separate GPL-3.0 engine, communicating only through UCI.
// This legacy single-threaded build does not need WASM, SharedArrayBuffer, or filesystem access.
import engineSource from './engine-worker.txt';
import { Chess,play } from './core.js';
function formatPv(fen,pv){
  const game=new Chess(fen),moves=[];
  for(const u of pv.slice(0,8)){try{moves.push(play(game,u).san)}catch{break}}
  return moves.join(' ');
}
function parseInfo(line,fen){
  const depth=line.match(/\bdepth (\d+)/),score=line.match(/\bscore (cp|mate) (-?\d+)/),pv=line.match(/\bpv (.+)$/);
  if(!depth||!score||!pv||line.includes('currmove')||line.includes('upperbound')||line.includes('lowerbound'))return null;
  const p=pv[1].trim().split(/\s+/);
  return {depth:Number(depth[1]),slot:Number(line.match(/\bmultipv (\d+)/)?.[1]||1),kind:score[1],score:Number(score[2]),uci:p[0],san:formatPv(fen,p)};
}
function scoreLabel(p){return p.kind==='mate'?'mate '+p.score:(p.score>=0?'+':'')+(p.score/100).toFixed(2)}
export async function analyzePosition(fen,expected,attempted){
  const url=URL.createObjectURL(new Blob([engineSource],{type:'application/javascript'}));
  let worker;
  try{
    worker=new Worker(url);
    let failure=null;
    let receiver=null;
    worker.onmessage=e=>receiver?.(String(e.data));
    worker.onerror=e=>{failure=new Error(e.message||'Stockfish worker could not initialize.');receiver?.('__engine_error__')};
    function waitFor(commands,done,onLine,timeout=12000){
      return new Promise((resolve,reject)=>{
        const finish=(err,value)=>{
          clearTimeout(timer);receiver=null;err?reject(err):resolve(value);
        };
        const timer=setTimeout(()=>finish(new Error('Stockfish timed out on this device.')),timeout);
        receiver=msg=>{
          if(failure||msg==='__engine_error__')return finish(failure||new Error('Engine failed.'));
          onLine?.(msg);
          if(done(msg))finish(null,msg);
        };
        if(failure)return finish(failure);
        for(const c of commands)worker.postMessage(c);
      });
    }
    await waitFor(['uci'],l=>l.trim()==='uciok');
    async function search(count,force){
      await waitFor(['setoption name MultiPV value '+count,'isready'],l=>l.trim()==='readyok');
      const bySlot=new Map();
      await waitFor(['position fen '+fen,'go movetime '+(force?800:1200)+(force?' searchmoves '+force:'')],l=>l.startsWith('bestmove'),msg=>{
        const p=parseInfo(msg,fen);
        if(p&&(!bySlot.has(p.slot)||p.depth>=bySlot.get(p.slot).depth))bySlot.set(p.slot,p);
      },9000);
      return [...bySlot.values()].sort((a,b)=>a.slot-b.slot);
    }
    let lines=await search(3,null);
    if(!lines.length)throw new Error('The engine returned no scored lines.');
    const entries=lines.map(p=>({label:'Candidate',...p}));
    for(const [label,m] of [['Repertoire',expected],['Attempted',attempted]]){
      if(!m)continue;
      let found=lines.find(p=>p.uci===m);
      if(!found)found=(await search(1,m)).find(p=>p.uci===m);
      if(found)entries.push({label,...found});
    }
    const side=fen.split(' ')[1]==='w'?'White':'Black';
    return 'Stockfish 10 (scores from '+side+' / side-to-move perspective; limited search):\n'+entries.map(p=>p.label+': '+scoreLabel(p)+' · depth '+p.depth+' · '+p.san).join('\n');
  }finally{worker?.terminate();URL.revokeObjectURL(url)}
}

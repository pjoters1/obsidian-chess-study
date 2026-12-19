import {key} from './core.js';

export class MixedPractice{
  constructor(lines,random=Math.random){
    this.random=random;
    this.positions=new Map();
    this.visited=new Map();
    const starts=new Map();
    for(const line of lines){
      if(!starts.has(key(line.fen)))starts.set(key(line.fen),line.fen);
      const positions=[line.fen,...line.moves.map(move=>move.after)];
      positions.forEach((fen,ply)=>{
        const position=key(fen);
        if(!this.positions.has(position))this.positions.set(position,[]);
        this.positions.get(position).push({line,ply});
      });
    }
    const available=[...starts.values()];
    this.fen=available[Math.floor(random()*available.length)];
    this.compatible=lines.filter(line=>key(line.fen)===key(this.fen)).map(line=>({line,ply:0}));
  }
  choices(){
    const moves=new Map();
    for(const {line,ply} of this.compatible){
      const move=line.moves[ply];
      if(move&&!moves.has(move.uci))moves.set(move.uci,move);
    }
    return moves;
  }
  reply(){
    const moves=[...this.choices().values()];
    return moves[Math.floor(this.random()*moves.length)];
  }
  advance(uci,fen){
    const position=key(fen),accepted=new Map();
    for(const {line,ply} of this.compatible){
      this.visited.set(line.id,Math.max(ply,this.visited.get(line.id)??-1));
      if(line.moves[ply]?.uci===uci)accepted.set(line.id,ply+1);
    }
    // Keep exact continuations and allow another line to join at a transposition.
    // A line may only move forward through repeated positions.
    const matches=new Map();
    for(const candidate of this.positions.get(position)||[]){
      const {line,ply}=candidate;
      if(ply<=(this.visited.get(line.id)??-1))continue;
      const selected=matches.get(line.id);
      if(!selected||ply===accepted.get(line.id)||selected.ply!==accepted.get(line.id)&&ply<selected.ply){
        matches.set(line.id,candidate);
      }
    }
    this.compatible=[...matches.values()];
  }
  result(){
    return this.compatible.map(({line})=>line);
  }
}

function pawnPattern(fen){
  return fen.split(' ')[0].split('/').map(rank=>rank.replace(/[1-8]/g,n=>'.'.repeat(Number(n))).replace(/[^pP]/g,'.')).join('/');
}

export function divergenceDecisions(a,b,color){
  if(key(a.fen)!==key(b.fen))return null;
  let prefix=0;
  while(a.moves[prefix]&&a.moves[prefix].uci===b.moves[prefix]?.uci)prefix++;
  const decision=line=>{
    const ply=line.moves.findIndex((move,i)=>i>=prefix&&move.before.split(' ')[1]===color);
    return ply<0?null:{line,ply,move:line.moves[ply]};
  };
  const left=decision(a),right=decision(b);
  if(!a.moves[prefix]||!b.moves[prefix]||!left||!right||left.move.uci===right.move.uci)return null;
  return {id:a.id+':'+b.id,prefix,left,right,samePawns:pawnPattern(left.move.before)===pawnPattern(right.move.before)};
}

export function confusablePairs(lines,events,rep,color){
  const misses=new Map();
  for(const event of events.filter(event=>event.rep===rep)){
    for(const d of event.decisions||[]){
      if(d.correct!==false||!d.knownAlternative||!d.fen)continue;
      const id=key(d.fen)+'|'+d.expected;
      misses.set(id,(misses.get(id)||0)+1);
    }
  }
  const pairs=[];
  lines.forEach((line,i)=>{
    for(const other of lines.slice(i+1)){
      const pair=divergenceDecisions(line,other,color);
      if(!pair)continue;
      const confusion=[pair.left,pair.right].reduce((count,{move})=>count+(misses.get(key(move.before)+'|'+move.san)||0),0);
      if(pair.prefix>=4||confusion)pairs.push({...pair,confusion});
    }
  });
  return pairs.sort((a,b)=>b.confusion-a.confusion||b.prefix-a.prefix||Number(b.samePawns)-Number(a.samePawns)||a.id.localeCompare(b.id));
}

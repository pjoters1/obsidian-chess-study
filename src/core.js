import { Chess } from 'chess.js';

export { Chess };
export const DAY=864e5;
export const SCHEDULE=[1,3,7,14,30,60];
export const START=new Chess().fen();
export function hash(s) {
  let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  return (h>>>0).toString(36);
}
export const uci=m=>m.from+m.to+(m.promotion||'');
export const key=fen=>fen.split(' ').slice(0,4).join(' ');
export const moveObject=s=>({from:s.slice(0,2),to:s.slice(2,4),...(s.length>4?{promotion:s[4]}:{})});
export function play(game,s){return game.move(moveObject(s))}
export function boardAt(line,n=line.moves.length){
  const game=new Chess(line.fen);
  for(const m of line.moves.slice(0,n))play(game,m.uci);
  return game;
}
export const boardFiles='abcdefgh';
export function boardAxes(color){
  const files=[...boardFiles],ranks=[8,7,6,5,4,3,2,1];
  if(color==='b'){files.reverse();ranks.reverse();}
  return {files,ranks};
}
export function formatMoves(moves,fen=START){
  const f=fen.split(' ');let side=f[1],num=Number(f[5])||1;
  return moves.map((m,i)=>{
    const s=typeof m==='string'?m:m.san;
    const pre=side==='w'?num+'. ':i===0?num+'... ':'';
    if(side==='b')num++;
    side=side==='w'?'b':'w'; return pre+s;
  }).join(' ');
}
function tokenize(pgn) {
  const out=[];
  const rx=/\[\s*([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\s*\]|\{([^}]*)\}|;([^\r\n]*)|%[^\r\n]*|\(|\)|\$\d+|[^\s(){}\[\];]+/g;
  for(const m of pgn.matchAll(rx)){
    if(m[1])out.push({t:'tag',k:m[1],v:m[2].replace(/\\(["\\])/g,'$1')});
    else if(m[3]!=null||m[4]!=null)out.push({t:'comment',v:(m[3]??m[4]).trim()});
    else if(m[0]==='('||m[0]===')')out.push({t:m[0]});
    else if(m[0][0]==='$'||m[0][0]==='%')continue;
    else {
      let v=m[0].replace(/^\d+\.(?:\.\.)?/,'').replace(/^\.+/,'');
      if(!v||/^[!?]+$/.test(v)||/^\$\d+$/.test(v))continue;
      if(/^(1-0|0-1|1\/2-1\/2|\*)$/.test(v))out.push({t:'result',v});
      else out.push({t:'move',v});
    }
  }
  return out;
}
export function parsePgn(text){
  const tokens=tokenize(text.replace(/^\ufeff/,''));
  if(!tokens.length)throw new Error('The PGN is empty.');
  const games=[];let tags={},body=[],depth=0;
  const flush=()=>{if(body.some(t=>t.t==='move'))games.push({tags,body});tags={};body=[];depth=0;};
  for(const t of tokens){
    if(t.t==='tag'&&depth===0){if(body.some(x=>x.t==='move'))flush();tags[t.k]=t.v;continue;}
    if(t.t==='(')depth++;
    if(t.t===')')depth--;
    if(depth<0)throw new Error('Unexpected closing variation parenthesis.');
    if(t.t==='result'&&depth===0){flush();continue;}
    body.push(t);
  }
  if(depth!==0)throw new Error('Unclosed variation parenthesis in PGN.');
  flush();
  if(!games.length)throw new Error('No chess moves found.');
  const lines=[],seen=new Set();
  for(let gIndex=0;gIndex<games.length;gIndex++){
    const {tags,body}=games[gIndex];
    const fen=tags.FEN||START;
    const gameTitle=[tags.Opening,tags.Variation].filter(Boolean).join(' — ')||
      (tags.Event&&tags.Event!=='?'?tags.Event.replace(/^English repertoire - /,''):'')||
      (tags.White&&tags.Black?tags.White+' vs '+tags.Black:'Game '+(gIndex+1));
    let i=0, branchNumber=0;
    const paths=[];
    function walk(prefix,nested,label){
      const game=new Chess(fen);
      for(const m of prefix)play(game,m.uci);
      const moves=prefix.map(m=>({...m}));
      let start=moves.length;
      while(i<body.length){
        const t=body[i++];
        if(t.t===')'){
          if(!nested)throw new Error('Unexpected closing parenthesis.');
          break;
        }
        if(t.t==='('){
          if(moves.length<1)throw new Error('Variation must follow a move.');
          const previous=moves.slice(0,-1);
          walk(previous,true,' • variation '+(++branchNumber));
          continue;
        }
        if(t.t==='comment'){
          if(moves.length) moves[moves.length-1].comment=[moves[moves.length-1].comment,t.v].filter(Boolean).join(' ');
          continue;
        }
        if(t.t==='result')continue;
        if(t.t==='move'){
          let m;
          try{m=game.move(t.v.replace(/0-0-0/g,'O-O-O').replace(/0-0/g,'O-O'),{strict:false})}
          catch(e){throw new Error(gameTitle+': cannot parse '+t.v+' after '+formatMoves(moves,fen));}
          if(!m)throw new Error(gameTitle+': illegal move '+t.v);
          moves.push({san:m.san,uci:uci(m),before:m.before,after:m.after,comment:''});
        }
      }
      if(moves.length>start)paths.push({title:gameTitle+label,fen,moves,tags,main:!nested});
    }
    walk([],false,'');
    paths.sort((a,b)=>Number(b.main)-Number(a.main));
    for(const line of paths) {
      const identity=line.fen+'|'+line.moves.map(m=>m.uci).join(' ');
      if(seen.has(identity))continue;
      seen.add(identity);
      lines.push({...line,id:hash(identity)});
    }
  }
  if(!lines.length)throw new Error('No playable lines found.');
  return {games:games.length,lines};
}
export function makeRepertoire(name,color,pgn){
  const {games,lines}=parsePgn(pgn);
  const useful=lines.filter(l=>l.moves.some(m=>m.before.split(' ')[1]===color));
  if(!useful.length)throw new Error('No moves for the selected training colour.');
  const id=hash(name.trim()+'|'+color+'|'+useful.map(l=>l.id).sort().join(','));
  return {schema:1,id,name:name.trim()||'Imported repertoire',color,created:Date.now(),games,source:pgn,lines:useful};
}
export function positionIndex(lines){
  const result=new Map();
  for(const line of lines)line.moves.forEach((m,ply)=>{
    const pos=key(m.before);
    if(!result.has(pos))result.set(pos,[]);
    result.get(pos).push({line,ply,move:m});
  });
  return result;
}
export function progressFor(events,repId,lineId){
  const filtered=events.filter(e=>e.rep===repId&&e.line===lineId).sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)));
  let streak=0,attempts=0,correct=0,hints=0,due=0,last=0,reviews=0,extra=0,lastReview=0,moveAttempts=0,correctMoves=0;
  for(const e of filtered){
    // Focused position practice is not a whole variation attempt or an SRS review.
    if(e.kind==='trouble')continue;
    // A finished line is one variation attempt, regardless of its length.
    // Older v0.1 events stored move attempts in attempts/correct; retain those.
    attempts++;if(e.perfect)correct++;
    moveAttempts+=Number(e.moveAttempts??e.attempts)||0;
    correctMoves+=Number(e.correctMoves??e.correct)||0;
    hints+=Number(e.hints)||0;last=e.at;
    // Extra practice never affects scheduling, even if a line is due.
    // A legacy or scheduled event only counts if it began in the due window.
    // This also prevents two devices from advancing the same due review twice.
    const began=Number.isFinite(e.startedAt)?e.startedAt:e.at;
    if(e.kind==='extra'||began<due||e.at<due){extra++;continue;}
    reviews++;lastReview=e.at;
    if(e.perfect){streak=Math.min(streak+1,SCHEDULE.length);due=e.at+SCHEDULE[streak-1]*DAY;}
    else{streak=0;due=e.at+10*60e3;}
  }
  return{reviews,extra,streak,attempts,correct,hints,due,last,lastReview,moveAttempts,correctMoves,
    accuracy:attempts?Math.round(100*correct/attempts):null,
    moveAccuracy:moveAttempts?Math.round(100*correctMoves/moveAttempts):null};
}
export function chooseLine(lines,events,rep,lastId,now=Date.now(),dueOnly=true,random=Math.random){
  let candidates=lines.map(line=>({line,p:progressFor(events,rep,line.id)}));
  if(dueOnly)candidates=candidates.filter(a=>a.p.due<=now);
  if(!candidates.length)return null;
  if(candidates.length>1)candidates=candidates.filter(a=>a.line.id!==lastId);
  // Unseen and difficult lines get priority; randomly sample from the best cohort.
  candidates.sort((a,b)=>(a.p.reviews?1:0)-(b.p.reviews?1:0)||a.p.streak-b.p.streak||a.p.due-b.p.due);
  let best=candidates.filter(a=>(a.p.reviews?1:0)===(candidates[0].p.reviews?1:0)&&a.p.streak===candidates[0].p.streak);
  return best[Math.floor(random()*best.length)].line;
}
export const QUESTIONS=[
  ['why','Why is the repertoire move played here?'],
  ['alternative','Why not the move I attempted?'],
  ['order','Why this move order rather than another?'],
  ['threat','What immediate threats and tactical dangers should I notice?'],
  ['plan','What is the strategic plan after this move?'],
  ['compare','How do the listed repertoire continuations differ?'],
  ['custom','Custom question']
];
export function buildPrompt(ctx,question){
  const {rep,line,fen,history,expected,attempted,alternatives,analysis}=ctx;
  return [
    'I am learning chess openings through repertoire drills. Coach me by explaining the reasoning, not just listing engine moves.',
    'Question: '+question,
    'Repertoire: '+rep.name+' (training '+(rep.color==='w'?'White':'Black')+')',
    'Variation: '+line.title,
    'Starting FEN: '+(ctx.startFen||line.fen),
    'Moves actually played: '+(formatMoves(history,ctx.startFen||line.fen)||'(starting position)'),
    'Position before the decision (FEN): '+fen,
    'Side to move: '+(fen.split(' ')[1]==='w'?'White':'Black'),
    'Expected repertoire move: '+(expected||'(end of variation)'),
    'My attempted alternative: '+(attempted||'(none specified)'),
    'Other repertoire moves at this exact position: '+(alternatives?.join(', ')||'(none listed)'),
    'Reference variation: '+formatMoves(line.moves,line.fen),
    analysis?'Local Stockfish evidence (finite-depth, not a proof):\n'+analysis:'No engine analysis available; do not invent evaluations.',
    'Please explain the purpose of the move, the opponent’s threat, why the move order matters when relevant, and whether my alternative is tactically bad or simply outside the repertoire. Keep it practical for an improving club player.'
  ].join('\n\n');
}

// Grouping is deliberately separate from repertoire identity and SRS history.
// The built-in English repertoire gets named families; generic PGNs use tags.
export function automaticGroup(line){
  const event=line.tags?.Event||'',title=line.title||'';
  if(event.startsWith('English repertoire - ')){
    const n=Number(event.match(/ - (\d+)\./)?.[1]);
    if(n>=1&&n<=19){
      if(n===1)return "King's English / Reversed Sicilian";
      if(n>=6&&n<=8)return "King's English / Taimanov";
      if(n>=10&&n<=17)return "King's English / Four Knights";
      if(n>=18)return "King's English / Two Knights";
      return "King's English / Reversed Closed Sicilian";
    }
    if(n>=20&&n<=27){
      if(n===22)return 'Symmetrical / Duchamp';
      if(n===23||n===26)return 'Symmetrical / Fianchetto';
      if(n===24)return 'Symmetrical / Botvinnik';
      return 'Symmetrical / Other lines';
    }
    if(n>=28&&n<=40){
      if(n===28)return "Anglo-Indian / Queen's Knight";
      if(n===29)return 'Anglo-Indian / Panov transposition';
      if(n>=30&&n<=36)return 'Anglo-Indian / Anglo-Grünfeld';
      return 'Anglo-Indian / Mikenas-Carls';
    }
    if(n>=41&&n<=46)return 'Anglo-Slav / '+(n===41?'Slav Indian':n===42?'Slav Quiet':'Réti / Gurevich');
    if(n>=47&&n<=49)return 'Anglo-Scandinavian';
    if(n===50)return "Queen's Gambit Declined / Chigorin";
  }
  const opening=line.tags?.Opening?.trim(),variation=line.tags?.Variation?.trim();
  if(opening)return variation&&variation!==opening?opening+' / '+variation:opening;
  if(variation)return variation;
  return 'Ungrouped';
}
export function normalizeGroup(path){
  const parts=String(path).split('/').map(s=>s.trim()).filter(Boolean);
  return parts.join(' / ').slice(0,160);
}
export function lineGroup(line,overrides={}){
  return overrides[line.id]||automaticGroup(line);
}
export function inGroup(line,group,overrides={}){
  if(!group)return true;
  const g=lineGroup(line,overrides);return g===group||g.startsWith(group+' / ');
}
export function groupOptions(lines,overrides={}){
  const map=new Map();
  for(const line of lines){
    const parts=lineGroup(line,overrides).split(' / ');
    for(let i=1;i<=parts.length;i++){
      const path=parts.slice(0,i).join(' / ');
      if(!map.has(path))map.set(path,{path,depth:i-1,count:0});
      map.get(path).count++;
    }
  }
  return [...map.values()].sort((a,b)=>a.path.localeCompare(b.path));
}

// Group paths inherit strategic notes from their ancestors.
export function groupAncestors(path){
  const parts=String(path||'').split(' / ').filter(Boolean);
  return parts.map((_,i)=>parts.slice(0,i+1).join(' / '));
}
export function moveLabel(fen,san=''){
  const parts=fen.split(' ');return parts[5]+(parts[1]==='w'?'.':'...')+(san?' '+san:'');
}
export function troubleSpots(events,repId,lines,color){
  // Same decision through a transposition is a single trouble spot, but
  // different target moves at the same position remain separate.
  const refs=new Map();
  for(const line of lines)line.moves.forEach((m,ply)=>{
    if(m.before.split(' ')[1]!==color)return;
    const k=key(m.before)+'|'+m.san;
    const entry=refs.get(k)||{id:hash(key(m.before)+'|'+m.uci),refs:[]};
    entry.refs.push({line,ply,move:m});refs.set(k,entry);
  });
  const stats=new Map();
  const sorted=events.filter(e=>e.rep===repId).sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)));
  for(const event of sorted){
    const perEvent=new Map();
    for(const d of event.decisions||[]){
      if(typeof d?.fen!=='string'||typeof d.expected!=='string')continue;
      const k=key(d.fen)+'|'+d.expected,ref=refs.get(k);
      if(!ref)continue;
      const hit=perEvent.get(k)||{misses:0,hints:0,correct:false};
      if(d.correct===false)hit.misses++;
      if(d.hint)hit.hints++;
      if(d.correct===true)hit.correct=true;
      perEvent.set(k,hit);
    }
    for(const [k,hit] of perEvent){
      // Clean decisions only become interesting after at least one miss/hint.
      if(!stats.has(k)&&!hit.misses&&!hit.hints)continue;
      const ref=refs.get(k),preferred=ref.refs.find(r=>r.line.id===event.line)||ref.refs[0];
      const p=stats.get(k)||{id:ref.id,position:key(preferred.move.before),line:preferred.line,ply:preferred.ply,move:preferred.move,misses:0,hints:0,cleanStreak:0,focusedAttempts:0,last:0};
      p.line=preferred.line;p.ply=preferred.ply;p.move=preferred.move;
      p.misses+=hit.misses;p.hints+=hit.hints;p.last=event.at;
      if(event.kind==='trouble')p.focusedAttempts++;
      if(hit.misses||hit.hints)p.cleanStreak=0;
      else if(hit.correct)p.cleanStreak++;
      stats.set(k,p);
    }
  }
  return [...stats.values()].map(s=>({...s,recovered:s.cleanStreak>=2})).sort((a,b)=>Number(a.recovered)-Number(b.recovered)||a.cleanStreak-b.cleanStreak||(b.misses+b.hints)-(a.misses+a.hints)||a.last-b.last||a.id.localeCompare(b.id));
}
export function compareLines(a,b){
  const sameStart=key(a.fen)===key(b.fen);
  let prefix=0;
  if(sameStart)while(prefix<a.moves.length&&prefix<b.moves.length&&a.moves[prefix].uci===b.moves[prefix].uci)prefix++;
  const positions=line=>[line.fen,...line.moves.map(m=>m.after)];
  const pa=positions(a),pb=positions(b),right=new Map();
  pb.forEach((fen,i)=>{const k=key(fen);if(!right.has(k))right.set(k,[]);right.get(k).push(i)});
  const meetings=[];
  pa.forEach((fen,i)=>{
    for(const j of right.get(key(fen))||[]){
      if(sameStart&&i<=prefix&&j<=prefix)continue;
      meetings.push({a:i,b:j,fen});
    }
  });
  meetings.sort((x,y)=>Math.max(x.a,x.b)-Math.max(y.a,y.b)||x.a+x.b-y.a-y.b);
  return{sameStart,prefix,firstA:a.moves[prefix]||null,firstB:b.moves[prefix]||null,meetings,positionsA:pa,positionsB:pb};
}
export function comparisonPrompt(rep,a,b,plyA,plyB,question){
  const comparison=compareLines(a,b),fenA=comparison.positionsA[plyA],fenB=comparison.positionsB[plyB];
  const firstA=comparison.firstA,firstB=comparison.firstB,meeting=comparison.meetings[0];
  return [
    'I am comparing two chess opening repertoire variations. Explain their differences for an improving club player.',
    'Question: '+(question?.trim()||'Why does the move order differ, what threatens each side, and how should I remember the strategic plans?'),
    'Repertoire: '+rep.name+' (training '+(rep.color==='w'?'White':'Black')+')',
    'Variation A: '+a.title+'\nStarting FEN: '+a.fen+'\n'+formatMoves(a.moves,a.fen),
    'Variation B: '+b.title+'\nStarting FEN: '+b.fen+'\n'+formatMoves(b.moves,b.fen),
    comparison.sameStart?'Shared initial plies: '+comparison.prefix+'\nFirst different continuation: A '+(firstA?moveLabel(firstA.before,firstA.san):'(end of line)')+'; B '+(firstB?moveLabel(firstB.before,firstB.san):'(end of line)'):'The lines start from different positions.',
    'A position after '+plyA+' plies (FEN): '+fenA+'\nB position after '+plyB+' plies (FEN): '+fenB,
    meeting?'A later shared position occurs at A ply '+meeting.a+', B ply '+meeting.b+' (FEN '+meeting.fen+').':'No later shared position found in the imported continuations.',
    'Discuss differences in pawn structure, development, center control, tactical threats and timing. Distinguish a necessary move order from an interchangeable one. Do not invent engine evaluations.'
  ].join('\n\n');
}

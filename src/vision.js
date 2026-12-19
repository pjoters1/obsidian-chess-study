import { SQUARES } from 'chess.js';
import { Chess,boardFiles } from './core.js';

const colors=['w','b'];
const other=color=>color==='w'?'b':'w';
const values={p:1,n:3,b:3,r:5,q:9,k:Infinity};
const sliders=['b','r','q'];

// chess.js attackers() describes geometric influence. It includes pinned
// pieces, adjacent king squares, and defended pieces on occupied squares.
export function squareCoverage(game){
  const coverage=new Map();
  for(const square of SQUARES){
    const piecesFor=color=>game.attackers(square,color).map(from=>({square:from,...game.get(from)}));
    const w=piecesFor('w'),b=piecesFor('b');
    coverage.set(square,{w,b,contested:w.length>0&&b.length>0});
  }
  return coverage;
}

export function coverageCategory(coverage,color,layer){
  const mine=coverage[color].length>0;
  const opponent=coverage[other(color)].length>0;
  if(layer==='my')return mine?'my':null;
  if(layer==='opponent')return opponent?'opponent':null;
  if(coverage.contested)return 'contested';
  if(layer==='contested')return null;
  if(mine)return 'my';
  return opponent?'opponent':null;
}

function forTurn(game,color){
  if(game.turn()===color)return game;
  const fen=game.fen().split(' ');
  fen[1]=color;
  fen[3]='-'; // En passant is available only on the actual turn.
  return new Chess(fen.join(' '));
}

function capturesOn(game,square){
  return game.attackers(square,game.turn()).flatMap(from=>game.moves({square:from,verbose:true})
    .filter(move=>move.to===square&&move.captured&&move.captured!=='k'));
}

function captureValue(move){
  return values[move.captured]+(move.promotion?values[move.promotion]-values.p:0);
}

// Players can stop the exchange. Follow at most three recaptures after
// the initial capture, with legality and opened lines checked at each ply.
function recaptureGain(move,remaining,replies){
  if(remaining===0)return 0;
  replies??=capturesOn(new Chess(move.after),move.to);
  return Math.max(0,...replies.map(reply=>captureValue(reply)-recaptureGain(reply,remaining-1)));
}

export function pieceRelationships(game,coverage=squareCoverage(game)){
  const pieces=new Map();
  for(const piece of game.board().flat()){
    if(piece)pieces.set(piece.square,{piece,attacks:[],attackers:[],defenses:[],defenders:[],gain:0});
  }
  const attacksByPair=new Map();
  const checked=game.isCheck()?game.turn():null;
  function addAttack(from,to,enPassant=false){
    const edge={from,to,legal:false,enPassant,gain:null};
    const target=pieces.get(to).piece;
    if(target.type==='k'&&target.color===checked)edge.check=true;
    pieces.get(from).attacks.push(edge);
    pieces.get(to).attackers.push(edge);
    attacksByPair.set(from+to,edge);
    return edge;
  }
  for(const [to,target] of pieces){
    const color=target.piece.color;
    for(const source of coverage.get(to)[other(color)])addAttack(source.square,to);
    for(const source of coverage.get(to)[color]){
      const edge={from:source.square,to};
      target.defenders.push(edge);
      pieces.get(source.square).defenses.push(edge);
    }
  }
  for(const color of colors){
    const position=forTurn(game,color);
    for(const move of position.moves({verbose:true})){
      if(!move.captured||move.captured==='k')continue;
      const enPassant=move.isEnPassant();
      const to=enPassant?move.to[0]+move.from[1]:move.to;
      const edge=attacksByPair.get(move.from+to)||addAttack(move.from,to,enPassant);
      edge.legal=true;
      const replies=capturesOn(new Chess(move.after),move.to);
      const gain=captureValue(move)-recaptureGain(move,3,replies);
      edge.gain=Math.max(edge.gain??-Infinity,gain);
      const target=pieces.get(to);
      target.gain=Math.max(target.gain,gain);
      const replySources=new Set(replies.map(reply=>reply.from));
      for(const defense of target.defenders){
        if(replySources.has(defense.from))defense.recapture=true;
      }
    }
  }
  for(const entry of pieces.values()){
    entry.undefended=entry.piece.type!=='k'&&entry.defenders.length===0;
    entry.attackedUndefended=entry.undefended&&entry.attackers.length>0;
    entry.unfavorable=entry.defenders.length>0&&entry.gain>0;
  }
  return pieces;
}

function sourceSquares(before,move){
  const origins=new Map([[move.to,move.from]]);
  const kingside=move.to[0]==='g';
  if(before.get(move.from).type==='k'&&Math.abs(boardFiles.indexOf(move.from[0])-boardFiles.indexOf(move.to[0]))===2){
    const rank=move.from[1];
    origins.set((kingside?'f':'d')+rank,(kingside?'h':'a')+rank);
  }
  return origins;
}

export function moveImpact(before,move,previous,current){
  const control={w:{gained:[],lost:[]},b:{gained:[],lost:[]}};
  const contested={gained:[],lost:[]};
  for(const [square,after] of current.coverage){
    const prior=previous.coverage.get(square);
    for(const color of colors){
      if(after[color].length&&!prior[color].length)control[color].gained.push(square);
      if(!after[color].length&&prior[color].length)control[color].lost.push(square);
    }
    if(after.contested!==prior.contested)contested[after.contested?'gained':'lost'].push(square);
  }
  const origins=sourceSquares(before,move),origin=square=>origins.get(square)||square;
  const attacks=[],defenses=[],exposed=[];
  for(const [square,piece] of current.pieces){
    const prior=previous.pieces.get(origin(square));
    for(const edge of piece.attackers){
      const old=prior?.attackers.find(old=>old.from===origin(edge.from));
      if(!old||old.enPassant!==edge.enPassant)attacks.push(edge);
    }
    for(const edge of piece.defenders){
      if(!prior?.defenders.some(old=>old.from===origin(edge.from)))defenses.push(edge);
    }
    if(piece.gain>0&&!prior?.gain)exposed.push(square);
  }
  const mover=before.get(move.from).color;
  const discovered=attacks.filter(edge=>{
    const source=current.pieces.get(edge.from).piece;
    return source.color===mover&&sliders.includes(source.type)&&!origins.has(edge.from)&&!edge.enPassant;
  });
  return {control,contested,attacks,defenses,exposed,discovered};
}

function behind(game,from,front){
  const dx=Math.sign(boardFiles.indexOf(front[0])-boardFiles.indexOf(from[0]));
  const dy=Math.sign(Number(front[1])-Number(from[1]));
  let file=boardFiles.indexOf(front[0])+dx,rank=Number(front[1])+dy;
  while(file>=0&&file<8&&rank>=1&&rank<=8){
    const square=boardFiles[file]+rank,piece=game.get(square);
    if(piece)return {...piece,square};
    file+=dx;rank+=dy;
  }
  return null;
}

function isKingSkewer(game,source,front,rear){
  if(front.color!==game.turn()||values[rear.type]<3||!game.isCheck())return false;
  const evasions=game.moves({verbose:true});
  return evasions.length>0&&evasions.every(reply=>{
    const next=new Chess(reply.after),target=next.get(rear.square);
    return target?.color===rear.color&&next.moves({square:source,verbose:true})
      .some(move=>move.to===rear.square&&move.captured);
  });
}

export function tacticalRelationships(game,pieces,impact){
  const tactics=[];
  for(const [source,entry] of pieces){
    const targets=entry.attacks.filter(edge=>{
      const target=pieces.get(edge.to).piece;
      if(target.type==='k')return target.color===game.turn()&&game.isCheck();
      return edge.legal&&values[target.type]>=3&&(edge.gain>0||values[target.type]>=values[entry.piece.type]);
    }).map(edge=>edge.to);
    if(targets.length>=2)tactics.push({kind:'fork',source,targets,mark:source});

    if(!sliders.includes(entry.piece.type))continue;
    for(const edge of entry.attacks){
      const front=pieces.get(edge.to).piece,rear=behind(game,source,edge.to);
      if(!rear||rear.color!==front.color)continue;
      let kind;
      if(front.type==='k'){
        if(isKingSkewer(game,source,front,rear))kind='skewer';
      }else if(rear.type==='k')kind='absolutePin';
      else if(edge.legal&&values[rear.type]>values[front.type])kind='relativePin';
      if(kind)tactics.push({kind,source,targets:[front.square,rear.square],mark:front.square});
    }
  }
  for(const edge of impact?.discovered||[]){
    tactics.push({kind:'discovered',source:edge.from,targets:[edge.to],mark:edge.from});
  }
  return tactics;
}

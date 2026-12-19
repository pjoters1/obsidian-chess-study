import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess,boardAxes } from '../src/core.js';
import { squareCoverage,coverageCategory,pieceRelationships,moveImpact,tacticalRelationships } from '../src/vision.js';

function targets(coverage,color,from){
  return [...coverage].filter(([,influence])=>influence[color].some(p=>p.square===from)).map(([square])=>square).sort();
}

test('pawns cover diagonals in both directions, including empty and occupied squares',()=>{
  const game=new Chess('7k/8/8/3p4/4P3/8/P7/K7 b - - 0 1');
  const fen=game.fen(),coverage=squareCoverage(game);
  assert.equal(coverage.size,64);
  assert.equal(game.fen(),fen);
  assert.deepEqual(targets(coverage,'w','e4'),['d5','f5']);
  assert.deepEqual(targets(coverage,'b','d5'),['c4','e4']);
  assert.deepEqual(targets(coverage,'w','a2'),['b3']);
  assert.deepEqual(coverage.get('f5').w,[{square:'e4',type:'p',color:'w'}]);
  assert.deepEqual(coverage.get('g4'),{w:[],b:[],contested:false});
});

test('knights jump over neighboring pieces and cover friendly endpoints',()=>{
  const coverage=squareCoverage(new Chess());
  assert.deepEqual(targets(coverage,'w','b1'),['a3','c3','d2']);
  assert.deepEqual(targets(coverage,'b','g8'),['e7','f6','h6']);
});

test('sliding rays include their first friendly or enemy blocker',()=>{
  const coverage=squareCoverage(new Chess('8/7k/1P1p4/8/3Q1p2/8/8/K7 w - - 0 1'));
  assert.deepEqual(targets(coverage,'w','d4'),[
    'a1','a4','b2','b4','b6','c3','c4','c5','d1','d2','d3','d5','d6',
    'e3','e4','e5','f2','f4','f6','g1','g7','h8'
  ]);
  const rook=squareCoverage(new Chess('7k/8/8/8/8/8/8/K2R4 w - - 0 1'));
  assert.deepEqual(targets(rook,'w','d1'),['a1','b1','c1','d2','d3','d4','d5','d6','d7','d8','e1','f1','g1','h1']);
  const bishop=squareCoverage(new Chess('7k/8/8/8/8/1P3p2/8/K2B4 w - - 0 1'));
  assert.deepEqual(targets(bishop,'w','d1'),['b3','c2','e2','f3']);
});

test('pinned pieces and kings cover squares they cannot legally move to',()=>{
  const pinned=new Chess('k3r3/8/8/8/8/8/4N3/4K3 w - - 0 1');
  assert.deepEqual(pinned.moves({square:'e2'}),[]);
  assert.deepEqual(targets(squareCoverage(pinned),'w','e2'),['c1','c3','d4','f4','g1','g3']);

  const kings=new Chess('8/8/8/8/4k3/8/4K3/8 w - - 0 1');
  const coverage=squareCoverage(kings);
  assert.deepEqual(targets(coverage,'w','e2'),['d1','d2','d3','e1','e3','f1','f2','f3']);
  assert(coverage.get('e3').contested);
  assert(!kings.moves({square:'e2',verbose:true}).some(move=>move.to==='e3'));
});

test('contested squares retain every source and use purple even with unequal counts',()=>{
  const contested=squareCoverage(new Chess('7k/4p3/8/2P2N2/8/8/8/K7 w - - 0 1')).get('d6');
  assert.deepEqual(contested.w.map(p=>p.square),['c5','f5']);
  assert.deepEqual(contested.b.map(p=>p.square),['e7']);
  assert.equal(contested.contested,true);
  assert.equal(coverageCategory(contested,'w','combined'),'contested');
  assert.equal(coverageCategory(contested,'w','contested'),'contested');
  assert.equal(coverageCategory(contested,'w','my'),'my');
  assert.equal(coverageCategory(contested,'w','opponent'),'opponent');
});

test('orientation reverses board order while ownership follows the repertoire color',()=>{
  const coverage=squareCoverage(new Chess());
  const orderedSquares=color=>{
    const {files,ranks}=boardAxes(color);
    return ranks.flatMap(rank=>files.map(file=>file+rank));
  };
  const white=orderedSquares('w'),black=orderedSquares('b');
  assert.equal(white[0],'a8');
  assert.equal(black[0],'h1');
  assert.deepEqual(black,[...white].reverse());
  assert(black.every(square=>coverage.has(square)));
  assert.equal(coverageCategory(coverage.get('a3'),'w','combined'),'my');
  assert.equal(coverageCategory(coverage.get('a3'),'b','combined'),'opponent');
  assert.equal(coverageCategory(coverage.get('a3'),'w','contested'),null);
});

test('piece relationships retain blocked rays and distinguish pinned and unsafe captures',()=>{
  const pinned=new Chess('k3r3/8/8/8/8/2p5/4N3/4K3 w - - 0 1');
  const pieces=pieceRelationships(pinned);
  assert.deepEqual(pieces.get('e2').attacks,[{from:'e2',to:'c3',legal:false,enPassant:false,gain:null}]);
  assert(pieces.get('c3').attackedUndefended);
  assert.equal(pieces.get('c3').gain,0);
  assert.deepEqual(pieces.get('e2').defenders,[{from:'e1',to:'e2',recapture:true}]);
  assert(!pieces.get('e8').attacks.some(edge=>edge.to==='e1'));

  const king=pieceRelationships(new Chess('7k/8/8/8/8/3p4/4K3/3r4 w - - 0 1'));
  assert.equal(king.get('e2').attacks.find(edge=>edge.to==='d3').legal,false);
  assert.equal(king.get('e2').undefended,false);

  const ep=pieceRelationships(new Chess('7k/8/8/3pP3/8/8/8/K7 w - d6 0 2'));
  assert.deepEqual(ep.get('d5').attackers,[{from:'e5',to:'d5',legal:true,enPassant:true,gain:1}]);
});

test('checks are separate from legal captures and ordinary geometric attacks',()=>{
  const check=new Chess('7k/8/8/8/8/8/8/K6R b - - 0 1');
  const entry=pieceRelationships(check).get('h1');
  assert.deepEqual(entry.attacks,[{from:'h1',to:'h8',legal:false,enPassant:false,gain:null,check:true}]);
  assert.equal(pieceRelationships(check).get('h8').gain,0);
});

test('exchange estimates use piece values and legal recaptures instead of counts',()=>{
  const queen=pieceRelationships(new Chess('7k/8/8/3p4/4Q3/2NP1P2/8/K7 b - - 0 1')).get('e4');
  assert.equal(queen.attackers.length,1);
  assert.equal(queen.defenders.length,3);
  assert.equal(queen.gain,8);
  assert(queen.unfavorable);

  const pawn=pieceRelationships(new Chess('7k/8/8/4q3/r3P3/3P4/8/7K b - - 0 1')).get('e4');
  assert.equal(pawn.attackers.length,2);
  assert.equal(pawn.defenders.length,1);
  assert.equal(pawn.gain,0);
  assert(!pawn.unfavorable);

  const pinnedDefender=pieceRelationships(new Chess('k3r3/8/8/8/3p4/2Q5/4N3/4K3 b - - 0 1')).get('c3');
  assert.deepEqual(pinnedDefender.defenders,[{from:'e2',to:'c3'}]);
  assert.equal(pinnedDefender.gain,9);
});

function analyze(game){
  const coverage=squareCoverage(game);
  return {coverage,pieces:pieceRelationships(game,coverage)};
}

function changes(fen,san){
  const before=new Chess(fen),after=new Chess(fen),move=after.move(san);
  const current=analyze(after);
  const impact=moveImpact(before,move,analyze(before),current);
  return {impact,tactics:tacticalRelationships(after,current.pieces,impact)};
}

test('move impact compares control for both sides and follows piece identity',()=>{
  const {impact}=changes('7k/8/4p3/8/8/8/4P3/K7 w - - 0 1','e4');
  assert.deepEqual(impact.control.w,{gained:['d5','f5'],lost:['d3','f3']});
  assert.deepEqual(impact.control.b,{gained:[],lost:[]});
  assert.deepEqual(impact.contested,{gained:['d5','f5'],lost:[]});
  const reply=changes('7k/8/4p3/8/4P3/8/8/K7 b - - 0 1','e5').impact;
  assert.deepEqual(reply.control.b,{gained:['d4','f4'],lost:['d5','f5']});
  assert.deepEqual(reply.contested,{gained:[],lost:['d5','f5']});

  const castle=changes('4k3/8/8/8/8/8/8/4K2R w K - 0 1','O-O').impact;
  assert(!castle.defenses.some(edge=>edge.from==='f1'&&edge.to==='g1'));
  assert(castle.defenses.some(edge=>edge.from==='g1'&&edge.to==='f1'));
  const relocated=changes('q6k/8/8/8/8/8/8/R5K1 w - - 0 1','Ra2').impact;
  assert(!relocated.attacks.some(edge=>edge.from==='a2'&&edge.to==='a8'));
  const promoted=changes('7k/P7/8/8/8/8/8/K7 w - - 0 1','a8=Q+').impact;
  assert(promoted.attacks.some(edge=>edge.from==='a8'&&edge.to==='h8'));
  assert.deepEqual(promoted.discovered,[]);
});

test('move impact identifies newly attacked, defended and exposed pieces and discoveries',()=>{
  const {impact,tactics}=changes('q6k/8/8/8/N1P5/8/8/R5K1 w - - 0 1','Nb6');
  assert(impact.attacks.some(edge=>edge.from==='a1'&&edge.to==='a8'));
  assert(impact.defenses.some(edge=>edge.from==='b6'&&edge.to==='c4'));
  assert(impact.exposed.includes('a8'));
  assert.deepEqual(tactics.filter(tactic=>tactic.kind==='discovered'),[
    {kind:'discovered',source:'a1',targets:['a8'],mark:'a1'}
  ]);
});

function tacticsFor(fen){
  const game=new Chess(fen);
  return tacticalRelationships(game,pieceRelationships(game));
}

test('tactics distinguish absolute pins, relative pins, and blocked or friendly rays',()=>{
  const pin=tacticsFor('k7/8/8/8/n7/8/8/R6K b - - 0 1');
  assert(pin.some(t=>t.kind==='absolutePin'&&t.source==='a1'&&t.targets.join()==='a4,a8'));
  const relative=tacticsFor('q6k/8/8/8/n7/8/8/R5K1 w - - 0 1');
  assert(relative.some(t=>t.kind==='relativePin'&&t.source==='a1'&&t.targets.join()==='a4,a8'));
  for(const fen of ['k7/8/p7/8/n7/8/8/R6K w - - 0 1','q6k/8/8/8/N7/8/8/R6K w - - 0 1']){
    assert(!tacticsFor(fen).some(t=>t.source==='a1'&&t.kind.endsWith('Pin')));
  }
});

test('forks require multiple plausible targets and king skewers survive all legal evasions',()=>{
  const fork=tacticsFor('7k/8/3q1r2/8/4N3/8/8/K7 w - - 0 1');
  assert(fork.some(t=>t.kind==='fork'&&t.source==='e4'&&t.targets.sort().join()==='d6,f6'));
  const pinned=tacticsFor('4r2k/8/3q1r2/8/4N3/8/8/4K3 w - - 0 1');
  assert(!pinned.some(t=>t.kind==='fork'&&t.source==='e4'));
  const pawns=tacticsFor('7k/8/3p1p2/8/4Q3/8/8/K7 w - - 0 1');
  assert(!pawns.some(t=>t.kind==='fork'&&t.source==='e4'));
  assert(tacticsFor('8/8/8/8/q7/k7/8/R6K b - - 0 1').some(t=>t.kind==='skewer'));
  assert(!tacticsFor('8/8/8/8/q7/kb6/8/R6K b - - 0 1').some(t=>t.kind==='skewer'));
});

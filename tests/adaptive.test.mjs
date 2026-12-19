import assert from 'node:assert/strict';
import {Chess,parsePgn,play} from '../src/core.js';
import {MixedPractice} from '../src/adaptive.js';

const lines=parsePgn('1. e4 e5 2. Nf3 (2. Bc4) *\n\n1. e4 c5 2. Nf3 *').lines;
const mixed=new MixedPractice(lines,()=>.6),game=new Chess(mixed.fen);
const move=(practice,board,uci)=>{
  assert(practice.choices().has(uci));
  practice.advance(uci,play(board,uci).after);
};
assert.deepEqual([...mixed.choices().keys()],['e2e4']);
move(mixed,game,'e2e4');
assert.equal(mixed.reply().uci,'c7c5');
move(mixed,game,'c7c5');
assert.equal(mixed.result().length,1);
move(mixed,game,'g1f3');
assert.equal(mixed.choices().size,0);
const transpositions=parsePgn('1. Nf3 Nf6 2. g3 g6 3. Bg2 *\n\n1. g3 g6 2. Nf3 Nf6 3. d3 *').lines;
const transposed=new MixedPractice(transpositions),board=new Chess(transposed.fen);
for(const uci of ['g1f3','g8f6','g2g3','g7g6'])move(transposed,board,uci);
assert.deepEqual([...transposed.choices().keys()].sort(),['d2d3','f1g2']);
move(transposed,board,'d2d3');
assert.deepEqual(transposed.result().map(line=>line.id),[transpositions[1].id]);
console.log('Mixed practice passed: unweighted opponent choices, narrowed branches, and transpositions.');

const {confusablePairs,divergenceDecisions}=await import('../src/adaptive.js');
const divergences=parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 (3. Bb5) *').lines;
const pairs=confusablePairs(divergences,[],'r','w');
assert.equal(pairs[0].prefix,4);
assert.equal(pairs[0].left.ply,4);
assert(pairs[0].samePawns);
assert.equal(divergenceDecisions(...divergences,'b'),null);
const [a,b]=lines;
const mixUp={rep:'r',decisions:[{fen:a.moves[2].before,expected:a.moves[2].san,played:b.moves[2].san,correct:false,knownAlternative:true}]};
assert(confusablePairs(lines,[mixUp],'r','w').some(pair=>pair.confusion===1&&pair.prefix===2));
assert.equal(confusablePairs(lines,[],'r','w').length,0);
console.log('Confusable practice passed: common prefixes, comparable positions, logged alternatives and learner turn selection.');

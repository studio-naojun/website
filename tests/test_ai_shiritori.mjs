import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const html=readFileSync(new URL('../ai-shiritori/index.html',import.meta.url),'utf8');
const code=html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const ctx={};vm.runInNewContext(code,ctx);const R=ctx.Shiritori;
const hist=(...lengths)=>lengths.map(length=>({length}));
const cfg=(mode='standard',operation='+',goal=4)=>({mode,operation,goal});
test('スタンダードは固定長で、初語以外は前の言葉の末尾',()=>{
 for(const len of [2,4,8]){
  assert.equal(R.challenge([],cfg('standard','+',len)).startRule,'free');
  const t=R.challenge(hist(3,5),cfg('standard','+',len));assert.equal(t.length,len);assert.equal(t.startRule,'last');
 }
});
test('ハイは4＋4で8、4＋8で範囲外になったら最初の長さ',()=>{
 assert.equal(R.challenge(hist(4),cfg('high')).reason,'seed');
 const step=R.challenge(hist(4,4),cfg('high'));
 assert.equal(step.length,8);assert.equal(step.op,'+');assert.equal(step.startRule,'last');
 const outside=R.challenge(hist(4,4,8),cfg('high'));
 assert.equal(outside.raw,12);assert.equal(outside.length,4);assert.equal(outside.outside,true);
});
test('差、積、商、まぜる。引き算と割り算は大きい数を先に',()=>{
 for(const [args,want] of [
  [[4,6,'-'],[2,2]],[[6,4,'-'],[2,2]],[[4,4,'-'],[0,4]],
  [[2,3,'×'],[6,6]],[[3,7,'÷'],[2,2]],[[7,3,'÷'],[2,2]],
 ]){const [a,b,op]=args;const t=R.challenge(hist(a,b),cfg('high',op));assert.equal(t.raw,want[0]);assert.equal(t.length,want[1]);}
 assert.equal(R.challenge(hist(4,4,8),cfg('high','mix')).op,'-');
 assert.equal(R.challenge(hist(4,4,8,4),cfg('high','mix')).op,'×');
});
test('スーパーは和が次の長さ、差は左からの位置。0なら1、はみ出れば最後',()=>{
 const first=R.challenge(hist(4,4),cfg('super'));
 assert.equal(first.length,8);assert.equal(first.index,1);assert.equal(first.diff,0);assert.equal(first.startRule,'position');
 const over=R.challenge(hist(7,2),cfg('super'));
 assert.equal(over.raw,9);assert.equal(over.length,4);assert.equal(over.diff,5);assert.equal(over.index,2);assert.equal(over.outside,true);
});
test('実際に話した単語の文字・正誤は推測せず、ゲーム画面に入力欄もマイクも置かない',()=>{
 assert.deepEqual(Object.keys(R),['challenge']);
 assert.ok(!/id="answer(?:Pane)?"|id="inputType"|SpeechRecognition|getUserMedia|sendBeacon|XMLHttpRequest/.test(html));
 const play=html.match(/<section class="game"[\s\S]*?<\/main>/)[0];
 assert.ok(!/<(?:input|textarea)(?:\s|>)/.test(play));
 assert.match(html,/正しいかは、みんなで決めよう/);
});

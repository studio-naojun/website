import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const html=readFileSync(new URL('../ai-shiritori/index.html',import.meta.url),'utf8');
const code=html.match(/<script id="logic">([\s\S]*?)<\/script>/)?.[1];
const ctx={};vm.runInNewContext(code,ctx);const R=ctx.Shiritori;
const word=x=>R.analyze(x), hist=(...xs)=>xs.map(word);
const conf=(mode='standard',operation='+',goal=4)=>({mode,operation,goal});
test('かな数と続く文字の例',()=>{
assert.equal(word('しりとり').length,4); assert.equal(word('リスザル').length,4);
assert.equal(word('ルーレット').length,5);assert.equal(word('ルーレット').end,'と');
assert.equal(word('とんこつ').length,4);assert.equal(word('つまようじ').length,5);
assert.equal(R.check('ルーレット',R.challenge(hist('しりとり','リスザル'),conf()),hist('しりとり','リスザル')).issue,'length');
});
test('ひらがな、半角カナ、結合濁点、句読点と漢字',()=>{
assert.equal(word(' ﾘｽｻﾞﾙ ').word,'りすざる');
assert.equal(word('か\u3099').word,'が');
assert.equal(word('小学校'),null);assert.equal(word('りんご！'),null);
assert.equal(word('ーたし'),null);assert.equal(word('ぁした'),null);
});
test('末尾の長音、拗音、ン、入力ルール',()=>{
assert.equal(word('コーヒー').end,'い'); assert.equal(word('キーボード').end,'ど');assert.equal(word('きゃりー').end,'い');assert.equal(word('パーティー').end,'い');
assert.equal(word('おちゃ').end,'や');assert.equal(R.check('みかん',{letter:null,length:3},[]).issue,'end');
assert.equal(R.check('りすざる',{letter:'り',length:4},hist('リスザル')).issue,'used');
assert.equal(R.check('まるもの',{letter:'り',length:4},[]).issue,'start');
assert.equal(R.check('むらさき',{letter:null,length:4},[]).issue,undefined);
});
test('ハイは前2語の四則演算と範囲外の救済',()=>{
const h=hist('りんご','ごりら'); const f=op=>R.challenge(h,conf('high',op));
assert.equal(f('+').length,6);assert.equal(f('-').raw,0);assert.equal(f('-').length,4);
assert.equal(f('×').raw,9);assert.equal(f('×').length,4);assert.equal(f('÷').raw,1);assert.equal(f('÷').length,4);
const k=hist('きんぎょ','よる');assert.equal(R.challenge(k,conf('high','÷')).length,2);
assert.equal(R.challenge(hist('きんぎょ'),conf('high')).length,4);
});
test('スーパーは和＋差の文字位置、ゼロ・範囲外から復帰',()=>{
const s=R.challenge(hist('しりとり','りすざる'),conf('super'));assert.equal(s.length,8);assert.equal(s.letter,'り');assert.equal(s.index,1);assert.equal(s.raw,8);
const k=R.challenge(hist('りゅうぐうじょう','うさぎ'),conf('super'));assert.equal(k.raw,11);assert.equal(k.length,4);assert.equal(k.index,3);assert.equal(k.letter,'ぎ');
assert.equal(R.challenge(hist('わらびもち','ちいず'),conf('super')).letter,'い');
});
test('司会版ではAIの語彙・回答経路を使わず、入力を送信しない',()=>{
assert.equal(R.pick,undefined);
assert.equal(R.WORDS,undefined);
assert.ok(!/<script[^>]+src=|fetch\(|XMLHttpRequest|SpeechRecognition/.test(html));
});

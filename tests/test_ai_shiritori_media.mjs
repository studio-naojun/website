import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../ai-shiritori/index.html',import.meta.url),'utf8');
const pack=()=>JSON.parse(source.match(/<script id="mediaPack" type="application\/json">([\s\S]+?)<\/script>/)?.[1]||'{}');

test('AI is host only; fixed Kohaku is default and attribution is visible',()=>{
 const p=pack();
 assert.doesNotMatch(source,/<select id="aiRole"|game\.players\.push|R\.pick\(/);
 assert.match(source,/<option value="kohaku" selected>/);
 assert.match(source,/AivisSpeech: コハク/);
 assert.match(source,/Lisa Wischofsky/);
 assert.match(source,/CC BY 4\.0/);
 assert.equal(Object.keys(p.art||{}).length,3);
});
test('portable fixed WAV cues, no external media or microphone path',()=>{
 const p=pack(); const names=['5','4','3','2','1','ready','start','linked','time','sample','done','turn1','turn2','turn3','turn4'];
 for(const name of names) {
   const bytes=Buffer.from(p.audio?.[name]||'','base64');
   assert.ok(bytes.length>900,name+' clip missing or empty');
   assert.equal(bytes.toString('ascii',0,4),'RIFF',name+' WAV RIFF');
   assert.equal(bytes.toString('ascii',8,12),'WAVE',name+' WAV header');
   assert.equal(bytes.readUInt16LE(20),1,name+' PCM format');
   assert.equal(bytes.readUInt16LE(22),1,name+' mono');
   assert.equal(bytes.readUInt32LE(24),22050,name+' sampling');
 }
 assert.doesNotMatch(source,/\b(?:fetch\(|XMLHttpRequest|SpeechRecognition|getUserMedia|sendBeacon)\b/);
 for(const art of Object.values(p.art)){
  const svg=Buffer.from(art,'base64').toString('utf8');
  assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/<(?:script|image|foreignObject)|on\w+=|(?:href=["']https?:)/i);
 }
});

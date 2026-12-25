import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../ai-shiritori/index.html',import.meta.url),'utf8');
const pack=()=>JSON.parse(source.match(/<script id="mediaPack" type="application\/json">([\s\S]+?)<\/script>/)?.[1]||'{}');

const art=()=>Object.fromEntries([...source.matchAll(/<template id="art-(\w+)">([\s\S]*?)<\/template>/g)].map(m=>[m[1],m[2]]));

test('AI is host only; fixed Kohaku is default and attribution is visible',()=>{
 assert.doesNotMatch(source,/<select id="aiRole"|game\.players\.push|R\.pick\(/);
 assert.match(source,/<option value="kohaku" selected>/);
 assert.match(source,/AivisSpeech: コハク/);
 assert.match(source,/絵：VRoid StudioのCC0サンプルモデルをもとに作成/);
 assert.doesNotMatch(source,/DiceBear|Lisa Wischofsky/);
 assert.deepEqual(Object.keys(art()),['tobari','rino','noto']);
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
 for(const svg of Object.values(art())){
  for(const mood of ['idle','think','count','win','cheer','out'])assert.match(svg,new RegExp('class="m '+mood+'"'));
  assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/<(?:script|foreignObject)|on\w+=|(?:href=["'](?!art\/))/i);
  // every picture is a local WebP file that ships with the game
  const files=[...svg.matchAll(/href="(art\/[a-z]+-[a-z]+\.webp)"/g)].map(m=>m[1]);
  assert.equal(files.length,6);
  for(const file of files){
   const image=readFileSync(new URL('../ai-shiritori/'+file,import.meta.url));
   assert.equal(image.toString('ascii',0,4),'RIFF',file);assert.equal(image.toString('ascii',8,12),'WEBP',file);
   assert.ok(image.length<150000,file+' is too large');
  }
 }
});

/** Rendering only: has no Game4 or RNG import. Pinned original alpha art (A02/2026-12-31)
 * is drawn as separate body and head surfaces, then independent ornaments/pets.
 * Image pixels are sampled at runtime; original assets unchanged.
 */
import {effectiveEquipped,ITEMS} from './catalog.mjs';
import {drawMotionTexture} from './sprite-motion.mjs';
import {drawStaticTint} from './sprite-tint.mjs';
const frame=(id,x,y,w,h,e1,e2,y1,y2,cut)=>Object.freeze({id,x,y,w,h,eyes:[(e1-x)/w,(e2-x)/w,(y1-y)/h,(y2-y)/h],eyeX:(e1+e2)/2,eyeY:(y1+y2)/2,eyeSpan:e2-e1,cut});
const FRAMES=Object.freeze({
 hood:frame('hood',176,3,300,619,284,354,198,193,265),
 basic:frame('basic',782,48,285,573,873,942,198,193,258),
 ajisai:frame('ajisai',175,648,298,600,282,352,800,793,864),
 appare:frame('appare',752,648,328,600,874,944,800,793,864),
 swim:frame('swim',186,37,268,583,282,351,189,185,252),
 kaguya:frame('kaguya',730,37,368,585,876,944,189,185,252),
 junihitoe:frame('junihitoe',100,644,447,598,282,351,799,793,862),
 china:frame('china',789,644,262,596,878,945,799,793,862),
 wakaba:frame('wakaba',145,5,346,613,282,355,160,153,225),
 kaze:frame('kaze',686,5,444,613,874,946,160,153,225),
 sora:frame('sora',133,620,376,632,282,355,768,761,837),
 rainbow:frame('rainbow',652,620,522,632,874,946,768,761,837),
 yunagi:frame('yunagi',173,2,307,620,286,355,154,149,220),
 stars:frame('stars',778,2,291,620,887,956,154,149,220),
 hagoromo:frame('hagoromo',94,628,454,626,286,356,782,776,846),
});
const HEADS=Object.freeze({
 original:frame('head',90,42,480,455,267,400,327,323,483),
 buns:frame('head',669,40,502,457,849,983,327,323,483),
 long:frame('head',94,538,492,692,269,403,824,819,980),
 curl:frame('head',679,539,471,596,850,984,824,819,979),
 braid:frame('head',705,645,428,576,857,981,901,894,1042),
});
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const HAIR_COLORS={chestnut:'#bd8054',silver:'#bfc6d4',pink:'#d589a4',indigo:'#50628d'};
const assetPaths={atlas:'teruko-atlas-a02',heads:'teruko-heads-v1',special:'teruko-special-outfits-v1',sky:'teruko-sky-outfits-v1',pets:'teruko-pets-v1',night:'teruko-night-outfits-braid-v1',accessories:'teruko-accessories-v1',reveal:'teruko-hood-reveal-v1'};
const assetCache=new Map();
const img=name=>{if(!assetCache.has(name)){const i=new Image();i.src=new URL('./assets/'+assetPaths[name]+'.webp',import.meta.url);assetCache.set(name,i.decode().then(()=>i).catch(e=>{assetCache.delete(name);throw e;}));}return assetCache.get(name);};
const SPECIAL=['swim','kaguya','junihitoe','china'],SKY=['wakaba','kaze','sora','rainbow'],NIGHT=['yunagi','stars','hagoromo'];
export function requiredArts(raw,{all=false,reveal=false}={}){
 if(all)return Object.keys(assetPaths).filter(k=>k!=='reveal'||reveal);
 const e=effectiveEquipped(raw),outfit=ITEMS[e.outfit]?.art,sets=new Set(['atlas']);
 if(SPECIAL.includes(outfit))sets.add('special');if(SKY.includes(outfit))sets.add('sky');if(NIGHT.includes(outfit))sets.add('night');
 if(e.hood==='hood-none'&&(e.hair!=='hair-original'||e.color!=='color-black'))sets.add(e.hair==='hair-braid'?'night':'heads');
 if(e.pet!=='pet-none')sets.add('pets');
 if(e.head!=='head-none'||e.hand!=='hand-none'||e.neck!=='neck-none')sets.add('accessories');
 if(reveal)sets.add('reveal');return [...sets];
}
export async function loadArts({equipped={},all=true,reveal=false}={}){
 const names=requiredArts(equipped,{all,reveal}),pairs=await Promise.all(names.map(async k=>[k,await img(k)]));return Object.fromEntries(pairs);
}
const REVEAL_FRAMES=[[163,0,316,621],[747,0,350,621],[140,646,358,602],[784,646,282,602]];
export function revealFrameAt(ms){return ms<650?0:ms<1370?1:ms<2120?2:3;}
export function drawReveal(g,arts,{x,y,H,elapsed}){
 if(!arts.reveal)return false;const f=REVEAL_FRAMES[revealFrameAt(elapsed)],s=H/621,w=f[2]*s,h=f[3]*s;
 g.save();g.globalAlpha=1;g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';ellipse(g,x,y,w*.32,H*.027,'rgba(49,37,44,.12)');
 g.drawImage(arts.reveal,...f,x-w/2,y-h,w,h);g.restore();return true;
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const gameplayArtHeight=w=>clamp(w*.205,74,92);
const channels=(t,reduced,mood,lean=0)=>reduced?{hair:0,left:0,right:0,blink:0,hoodLift:0}:{hair:.75*Math.sin(t*1.8+.2)+lean*.2,left:.78*Math.sin(t*1.64+1.3),right:.84*Math.sin(t*1.44+3),blink:(((t-2.38)%4.8+4.8)%4.8)<.30?Math.sin(Math.PI*(((t-2.38)%4.8+4.8)%4.8)/.30)**2:0,hoodLift:0};
const pose=(t,reduced,mood,lean)=>reduced?{rot:0,sx:1,sy:1}:mood==='swing'||mood==='fall'?{rot:clamp(lean*.65,-.23,.23),sx:1.015,sy:.985}:{rot:Math.sin(t*1.1)*.011,sx:1-Math.sin(t*1.55)*.002,sy:1+Math.sin(t*1.55)*.006};
function frameImage(g,img,r,dst,c,reduced){
 if(!img)return false;
 if(reduced&&drawStaticTint(g,img,r,dst,{blink:c.blink}))return true;
 if(!reduced&&drawMotionTexture(g,img,r,dst,c))return true;
 if(r.tintMode&&drawStaticTint(g,img,r,dst))return true;
 g.drawImage(img,r.x,r.y,r.w,r.h,dst.x,dst.y,dst.w,dst.h);return false;
}
function dest(r,s){return {x:-r.w*s/2,y:-r.h*s,w:r.w*s,h:r.h*s};}
function map(r,dst,px,py){return {x:dst.x+(px-r.x)*dst.w/r.w,y:dst.y+(py-r.y)*dst.h/r.h};}
function clipArea(g,x,y,w,h,fn){g.save();g.beginPath();g.rect(x,y,w,h);g.clip();fn();g.restore();}
function circle(g,x,y,r,fill,stroke){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.stroke();}}
function ellipse(g,x,y,rx,ry,fill,stroke){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.stroke();}}
function path(g,fill,stroke,draw){g.beginPath();draw(g);if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.stroke();}}
function line(g,c,w,draw){g.beginPath();draw(g);g.strokeStyle=c;g.lineWidth=w;g.stroke();g.lineWidth=1;}
const palettes={purple:'#a695c6',red:'#c75752',rainbow:'#f7d79a'};
function flower(g,c='#f8eee5'){
 for(let i=0;i<5;i++){const a=(i/5)*Math.PI*2;ellipse(g,Math.cos(a)*6,Math.sin(a)*6,4.8,5.4,c,'#806764');}
 circle(g,0,0,3.2,'#e9be68','#a47c4b');
}
function leaf(g,color='#80a76e'){
 for(const dir of [-1,1]){path(g,color,'#527554',q=>{q.moveTo(0,3);q.bezierCurveTo(-1*dir,-9,10*dir,-14,15*dir,-13);q.bezierCurveTo(16*dir,-2,8*dir,7,0,3);});line(g,'#d4e1b5',1,q=>{q.moveTo(0,3);q.lineTo(12*dir,-10);})}
}
function star(g,r=12,fill='#e9c674'){path(g,fill,'#a27f46',q=>{for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.42:r;const x=k*Math.cos(a),y=k*Math.sin(a);i?q.lineTo(x,y):q.moveTo(x,y);}q.closePath();});}
function bell(g,color='#edc272'){
 line(g,'#9d3f3b',2,q=>{q.moveTo(0,-18);q.quadraticCurveTo(-8,-13,0,-9);q.quadraticCurveTo(7,-13,0,-18);});
 const shade=g.createLinearGradient(-8,0,8,0);shade.addColorStop(0,'#aa753e');shade.addColorStop(.4,color);shade.addColorStop(.7,'#ffedb0');shade.addColorStop(1,'#b47b43');
 circle(g,0,0,8,shade,'#936439');ellipse(g,0,2,7,3,'#c18d48','#936439');circle(g,0,5,1.8,'#724e36');circle(g,-2,-3,1.5,'#fff1b8');
}
function ribbon(g,gold=false){const c=gold?'#d5a84d':'#be584e';for(const d of [-1,1])path(g,c,'#8b5542',q=>{q.moveTo(0,0);q.bezierCurveTo(d*6,-11,d*15,-11,d*14,-2);q.bezierCurveTo(d*13,4,d*4,5,0,0);q.closePath()});circle(g,0,0,3.8,'#aa594c','#8b5542');line(g,c,3,q=>{q.moveTo(-2,3);q.lineTo(-8,15);q.moveTo(2,3);q.lineTo(8,16)});}
function bag(g){path(g,'#a5c6d2','#6e8b9a',q=>{q.moveTo(-8,-10);q.lineTo(8,-10);q.quadraticCurveTo(12,0,9,12);q.lineTo(-9,12);q.quadraticCurveTo(-12,0,-8,-10);q.closePath()});line(g,'#fff2d9',2,q=>{q.moveTo(-8,-10);q.quadraticCurveTo(-1,-21,7,-10);});g.save();g.translate(0,1);g.scale(.55,.55);flower(g,'#fff6ed');g.restore();}
function ornament(g,art){
 g.lineWidth=1.2;g.lineCap='round';g.lineJoin='round';
 if(art==='leaf'){leaf(g);return;}
 if(art.startsWith('flower')){flower(g,palettes[art.split('-')[1]]??'#f8eee5');return;}
 if(art==='ribbon'||art==='ribbon-gold'){ribbon(g,art==='ribbon-gold');return;}
 if(art==='bell'||art==='bell-gold'||art==='birdbell'){bell(g);return;}
 if(art==='bag'){bag(g);return;}
 if(art==='star'){star(g);return;}
 if(art==='moon'){path(g,'#f9d98b','#a78a50',q=>{q.arc(0,0,12,-Math.PI/2,Math.PI/2,true);q.quadraticCurveTo(5,0,0,-12);q.closePath()});g.save();g.translate(10,-5);g.scale(.5,.5);star(g);g.restore();return;}
 if(art==='pinwheel'){for(let i=0;i<4;i++){g.save();g.rotate(i*Math.PI/2);path(g,['#e2ad7a','#aec78d','#afacd3','#e5b5c2'][i],'#846e65',q=>{q.moveTo(0,0);q.lineTo(0,-14);q.quadraticCurveTo(14,-12,11,-2);q.closePath()});g.restore()}circle(g,0,0,2.8,'#edc47f','#ae8c5d');return;}
 if(art==='cloud'){for(const [x,y,r] of [[-9,3,6],[0,-2,9],[9,3,6]])circle(g,x,y,r,'#fff9ed','#9eacae');return;}
 if(art==='fish'||art==='rainbow'){circle(g,0,0,11,'#d9ebe5','#8da9a8');if(art==='fish'){ellipse(g,1,1,5,3,'#cd6046','#a5503e');path(g,'#e18b6b','#a5503e',q=>{q.moveTo(-3,1);q.lineTo(-8,-3);q.lineTo(-8,5);q.closePath();});}else{for(const [i,c] of ['#d79085','#eec680','#9bc39d','#85b3ca','#b5a5d1'].entries())line(g,c,1.8,q=>q.arc(0,4,8-i*1.6,Math.PI,2*Math.PI));}return;}
 if(art==='crown'){path(g,'#e8c073','#9e7b49',q=>{q.moveTo(-14,6);q.lineTo(-17,-7);q.lineTo(-6,-2);q.lineTo(0,-14);q.lineTo(6,-2);q.lineTo(17,-7);q.lineTo(14,6);q.closePath()});for(const x of [-14,0,14])circle(g,x,x===0?-14:-7,2.4,'#e9c674','#9e7b49');circle(g,0,1,3,'#ad6055','#96684f');return;}
 if(art==='goldpin'){line(g,'#b38a48',2,q=>{q.moveTo(-12,-10);q.lineTo(12,12)});g.save();g.translate(-10,-9);g.scale(.7,.7);flower(g,'#e4bc70');g.restore();return;}
 if(art==='bouquet'){line(g,'#729164',2,q=>{q.moveTo(0,16);q.lineTo(-6,-5);q.moveTo(0,16);q.lineTo(5,-10)});for(const [x,y,c] of [[-6,-6,'#f8e6d2'],[5,-11,'#d3b9db'],[1,0,'#e5adae']]){g.save();g.translate(x,y);g.scale(.6,.6);flower(g,c);g.restore()}return;}
 if(art==='rocket'){path(g,'#f8f0d7','#997a69',q=>{q.moveTo(0,-17);q.bezierCurveTo(-9,-8,-9,6,0,13);q.bezierCurveTo(9,6,9,-8,0,-17);q.closePath()});circle(g,0,-3,4,'#87b9c7','#638ca2');for(const dir of [-1,1])path(g,'#d27b61','#9d6554',q=>{q.moveTo(dir*4,3);q.lineTo(dir*10,12);q.lineTo(dir*3,9);q.closePath()});return;}
 if(art==='decorative-sword'){path(g,'#d6d6c9','#898d8a',q=>{q.moveTo(0,-21);q.lineTo(3,-11);q.lineTo(2,11);q.lineTo(-2,11);q.lineTo(-3,-11);q.closePath()});line(g,'#ae884f',4,q=>{q.moveTo(-6,11);q.lineTo(6,11);});line(g,'#6b5658',3,q=>{q.moveTo(0,11);q.lineTo(0,20);});return;}
 if(art==='magatama'){path(g,'#86b4a0','#577e72',q=>{q.arc(0,0,10,-Math.PI/2,Math.PI*1.25);q.quadraticCurveTo(2,10,1,3);q.quadraticCurveTo(-5,1,0,-4);q.quadraticCurveTo(6,-2,6,-7);q.closePath()});circle(g,1,-7,2,'#e5f0dc','#577e72');return;}
}
export function petPolicy(id,mode,index=0){
 const art=ITEMS[id]?.art; // Pure decoration; no event, collision, seed or score access.
 if(!art||art==='default'||!['frog','sparrow','chick','cat','dog','fox','komainu'].includes(art))return {visible:false,art:'none'};
 if(mode==='play'&&(art==='sparrow'||art==='chick'))return {visible:false,art};
 return {visible:true,art,index};
}
const ACC_FRAMES={
 bell:[96,8,151,304],leaf:[317,82,283,180],flower:[627,56,290,221],'flower-purple':[956,20,269,298],
 bag:[27,332,260,277],ribbon:[315,330,298,291],fish:[691,317,184,311],pinwheel:[962,322,255,297],
 cloud:[15,659,290,236],star:[325,648,288,264],goldpin:[637,639,289,270],crown:[945,674,303,187],
 umbrella:[6,931,306,316],bouquet:[325,919,280,327],rocket:[647,952,240,275],magatama:[977,925,272,307]
};
const PET_FRAMES={frog:[98,129,243,247],sparrow:[475,98,313,277],chick:[893,100,268,277],cat:[74,445,282,349],dog:[463,446,297,351],fox:[871,437,314,358],komainu:[77,857,316,322]};
function pet(g,kind){
 const color={frog:'#8fba83',sparrow:'#b08a68',chick:'#f2d58b',cat:'#e9cfb3',dog:'#c4a17c',fox:'#d18b5e',komainu:'#ded3b8'}[kind]??'#c8c4bd',stroke='#71665b';
 g.lineJoin='round';g.lineWidth=1.2;
 if(kind==='frog'){ellipse(g,0,5,13,9,color,stroke);circle(g,-7,-5,6,color,stroke);circle(g,7,-5,6,color,stroke);ellipse(g,0,0,13,8,color,stroke);ellipse(g,0,6,8,4,'#dcdfb3');for(const x of [-7,7]){circle(g,x,-6,3.3,'#f8efce',stroke);circle(g,x,-6,1.5,'#4c4a43');}line(g,stroke,1,q=>{q.arc(0,0,4,0,Math.PI);});return}
 if(kind==='sparrow'||kind==='chick'){ellipse(g,0,5,12,10,color,stroke);circle(g,-1,-4,10,color,stroke);ellipse(g,0,6,6,5,kind==='chick'?'#f9e8b3':'#f1dbbd');for(const x of [-4,3])circle(g,x,-5,1.7,'#4a3b36');path(g,'#d09a62','#946b4e',q=>{q.moveTo(-2,-1);q.lineTo(4,-1);q.lineTo(0,3);q.closePath()});return;}
 ellipse(g,0,6,12,10,color,stroke);
 const ears=kind==='dog'?6:10;for(const d of [-1,1])path(g,color,stroke,q=>{q.moveTo(d*3,-8);q.lineTo(d*12,-15);q.quadraticCurveTo(d*(13+ears/3),-5,d*10,0);q.closePath()});
 ellipse(g,0,-1,12,10,color,stroke);ellipse(g,0,3,7,5,'#f1dfc6');for(const x of [-4,4])circle(g,x,-3,1.65,'#4d413d');circle(g,0,1,1.8,'#70564e');if(kind==='komainu'){for(const x of [-9,9])circle(g,x,-6,3.8,'#c4b89e',stroke);}
}
export function drawCharacter(g,arts,raw,{x,y,H,t=0,reduced=false,mood='idle',lean=0,shadow=true,mode='wardrobe',photoPose=null}={}){
 const e=effectiveEquipped(raw);
 if(mode!=='play'){
  const w=g.canvas.width/Math.max(.001,Math.abs(g.getTransform?.().a??1)),margin=Math.min(8,w*.025);
  const left=e.pet!=='pet-none'?.58:.45,right=e.hand==='hand-umbrella'?.84:.45;
  H=Math.max(20,Math.min(H,(x-margin)/left,(w-x-margin)/right));
 }
 const s=H/619,c=channels(t,reduced,mood,lean),p=pose(t,reduced,mood,lean);
 if(photoPose==='quiet')c.blink=1;if(photoPose==='wind')p.rot=-.035;
 const outfit=ITEMS[e.outfit]?.art??'basic',r=FRAMES[outfit]??FRAMES.basic,d=dest(r,s),hood=e.hood!=='hood-none';
 const source=['swim','kaguya','junihitoe','china'].includes(outfit)?arts.special:['wakaba','kaze','sora','rainbow'].includes(outfit)?arts.sky:['yunagi','stars','hagoromo'].includes(outfit)?arts.night:arts.atlas;
 const hand=ITEMS[e.hand]?.art,body=ITEMS[e.body]?.art,neck=ITEMS[e.neck]?.art,head=ITEMS[e.head]?.art;
 g.save();g.translate(x,y);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';if(shadow)ellipse(g,0,0,H*.17,H*.024,'rgba(49,37,44,.14)');
 g.rotate(p.rot);g.scale(p.sx,p.sy);
 const render=(a,f,dd)=>frameImage(g,a,f,dd,c,reduced);
 const hair=ITEMS[e.hair]?.art,colour=ITEMS[e.color]?.art;
 const dressedHair=!hood&&(hair!=='default'||colour!=='default');
 const neckPoint=map(r,d,r.eyeX,r.cut);
 if(hood){
  // The cape is its own upper layer; keep the equipped dress visible below it.
  const hr=FRAMES.hood,hd=dest(hr,s),hoodArt=ITEMS[e.hood]?.hood;
  if(outfit!=='basic'){
   const split=-H*.24;
   clipArea(g,-H,split,H*2,H*.28,()=>render(source,r,d));
   clipArea(g,-H,-H*1.2,H*2,H*1.2+split,()=>render(arts.atlas,hoodArt&&hoodArt.id!=='shiro'?{...hr,tintMode:2,tone:hex(hoodArt.base)}:hr,hd));
  }else render(arts.atlas,hoodArt&&hoodArt.id!=='shiro'?{...hr,tintMode:2,tone:hex(hoodArt.base)}:hr,hd);
 }else if(dressedHair){
  const f=HEADS[hair]??HEADS.original,scale=s*r.eyeSpan/f.eyeSpan,eye=map(r,d,r.eyeX,r.eyeY);
  const hd={x:eye.x-(f.eyeX-f.x)*scale,y:eye.y-(f.eyeY-f.y)*scale,w:f.w*scale,h:f.h*scale};
  const hf=HAIR_COLORS[colour]?{...f,tintMode:1,tone:hex(HAIR_COLORS[colour])}:f,headSource=hair==='braid'?arts.night:arts.heads;
  // Long hair lower lengths are behind the white robe; the face and neck remain in front.
  if(hair==='long'||hair==='curl'||hair==='braid')clipArea(g,-H,neckPoint.y-.035*H,H*2,H,()=>render(headSource,hf,hd));
  if(['basic','ajisai','appare'].includes(outfit)){
   // Remove the original baked-in hair ribbon/pendant when a separate hairstyle is in use.
   const cap=outfit==='basic'?.14:.175,lower=neckPoint.y+H*.16;
   clipArea(g,-H*.20,neckPoint.y,H*(.20+cap),H*.16,()=>render(source,r,d));
   clipArea(g,-H,lower,H*2,H,()=>render(source,r,d));
  }else clipArea(g,-H,neckPoint.y,H*2,H,()=>render(source,r,d));
  clipArea(g,-H,-H*1.3,H*2,neckPoint.y+H*1.3+H*.020,()=>render(headSource,hf,hd));
 }else render(source,r,d);
 if(hood&&ITEMS[e.hood]?.hood?.art){
   const h=ITEMS[e.hood].hood,pat=h.art;g.save();g.lineWidth=H*.003;g.strokeStyle=h.ink||'#f7eddb';g.fillStyle=h.ink||'#f7eddb';
   for(const d of [-1,1]){const xx=d*H*.13,yy=-H*.45;
    g.save();g.translate(xx,yy);g.scale(H*.0035,H*.0035);
    if(pat==='flower'||pat==='petal')flower(g,h.ink);else if(pat==='leaf')leaf(g,h.ink);else if(pat==='stars'||pat==='sun')star(g,8,h.ink);else if(pat==='cloud')ornament(g,'cloud');else if(pat==='rainbow')ornament(g,'rainbow');else if(pat==='dots'){for(const [x,y] of [[-7,-5],[6,-3],[0,6]])circle(g,x,y,3,h.ink);}else if(pat==='wing')path(g,h.ink,h.shade,q=>{q.moveTo(-12,3);q.quadraticCurveTo(4,-16,12,-3);q.quadraticCurveTo(10,8,-12,3);});else{line(g,h.ink,3,q=>{q.moveTo(-9,0);q.lineTo(9,0);q.moveTo(-6,6);q.lineTo(6,6)})}
    g.restore();
   }g.restore();
 }
 const decorate=(art,xx,yy,k,rot=0,slot='head')=>{
  if(!art||art==='default'||art==='pending')return;g.save();g.translate(xx*H,yy*H);g.rotate(rot);
  const f=ACC_FRAMES[art];if(f&&arts.accessories){
   const extent=slot==='head'?(art==='crown'?.25:.153):slot==='neck'?.115:art==='bouquet'||art==='rocket'?.23:.19;
   const scale=H*extent/Math.max(f[2],f[3]),w=f[2]*scale,h=f[3]*scale;
   const dy=slot==='hand'?(art==='bouquet'?-h*.84:art==='rocket'?-h*.50:-h*.06):-h*.50;
   g.drawImage(arts.accessories,...f,-w/2,dy,w,h);
  }else{g.scale(k*H,k*H);ornament(g,art);}
  g.restore();
 };
 if(!hood){if(head==='crown')decorate(head,-.015,-.935,.0062);else decorate(head,.155,-.826,.0052,reduced?0:Math.sin(t*1.5)*.05);}
 if(body==='ring'){
   const gy=-H*.40,grad=g.createLinearGradient(0,gy-H*.09,0,gy+H*.09);
   grad.addColorStop(0,'#e7efda');grad.addColorStop(.45,'#b4d8d9');grad.addColorStop(1,'#78aab1');
   g.beginPath();g.ellipse(0,gy,H*.28,H*.085,0,0,Math.PI*2);g.ellipse(0,gy,H*.172,H*.047,0,0,Math.PI*2);g.fillStyle=grad;g.fill('evenodd');g.strokeStyle='#729ea8';g.lineWidth=H*.003;g.stroke();
   line(g,'#fff5da',H*.012,q=>{q.ellipse(0,gy,H*.24,H*.067,0,.25,1.17)});
 }
 decorate(neck,.0,-.535,.0037,0,'neck');
 const hands={basic:[.164,-.31],ajisai:[.205,-.295],appare:[.225,-.285],swim:[.207,-.285],kaguya:[.224,-.29],junihitoe:[.205,-.30],china:[.195,-.31],wakaba:[.21,-.325],kaze:[.21,-.325],sora:[.21,-.325],rainbow:[.25,-.325],yunagi:[.195,-.325],stars:[.18,-.325],hagoromo:[.25,-.325],hood:[.222,-.27]};
 const [hx,hy]=hands[hood?'hood':outfit]??hands.basic;
 if(hand==='umbrella'&&mode!=='play'&&arts.accessories){
   const f=ACC_FRAMES.umbrella,hh=H*.52,ww=hh*f[2]/f[3];g.save();g.translate(H*(hx+.018),H*hy);g.scale(-1,1);
   // The original parasol's handle is at its lower right: mirror it away from the face.
   g.drawImage(arts.accessories,...f,-ww*.91,-hh*.96,ww,hh);g.restore();
 }else if(hand==='umbrella'){
   g.save();g.translate(H*(hx+.018),H*hy);g.rotate(mode==='play'?.27:.66);
   line(g,'#74564c',H*.009,q=>{q.moveTo(0,0);q.lineTo(0,-H*.43);q.moveTo(0,1);q.quadraticCurveTo(H*.055,H*.04,H*.07,H*.001);});
   if(mode==='play'){
    // Closed parasol during physics play never covers a target leaf.
    path(g,'#e9c6d3','#9c6577',q=>{q.moveTo(0,-H*.45);q.lineTo(H*.055,-H*.16);q.quadraticCurveTo(0,-H*.13,-H*.055,-H*.16);q.closePath();});
   }else{
    const grad=g.createLinearGradient(0,-H*.52,0,-H*.25);grad.addColorStop(0,'#f9e3d0');grad.addColorStop(1,'#d79eaf');
    path(g,grad,'#9c6577',q=>{q.moveTo(-H*.22,-H*.32);q.quadraticCurveTo(0,-H*.61,H*.22,-H*.32);q.quadraticCurveTo(H*.11,-H*.36,0,-H*.32);q.quadraticCurveTo(-H*.11,-H*.36,-H*.22,-H*.32);q.closePath()});
    line(g,'#c6879c',H*.004,q=>{q.moveTo(0,-H*.47);q.quadraticCurveTo(-H*.10,-H*.43,-H*.1,-H*.34);q.moveTo(0,-H*.47);q.quadraticCurveTo(H*.10,-H*.43,H*.1,-H*.34);});
   }g.restore();
 }else decorate(hand,hx+.018,hy+.008,.0052,reduced?0:Math.sin(t*2)*.08,'hand');
 g.restore();
 const pp=petPolicy(e.pet,mode);if(pp.visible){
  const f=PET_FRAMES[pp.art],ph=H*(mode==='play'?.21:.29),pw=f?ph*f[2]/f[3]:ph;
  g.save();g.translate(x-Math.max(H*.30,d.w*.46+pw*.34),y-H*.005);if(!reduced)g.scale(1+Math.sin(t*1.8)*.018,1+Math.sin(t*1.8)*.018);
  if(f&&arts.pets){ellipse(g,0,0,pw*.42,ph*.08,'rgba(49,37,44,.13)');g.drawImage(arts.pets,...f,-pw/2,-ph,pw,ph);}
  else{g.scale(H*.0061,H*.0061);pet(g,pp.art);}
  g.restore();
 }
 return {equipped:e,pet:pp.visible};
}

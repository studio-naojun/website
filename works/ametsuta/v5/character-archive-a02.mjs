/** Rendering only: has no Game4 or RNG import. Pinned original alpha art (A02/2026-12-31)
 * is drawn as separate body and head surfaces, then independent ornaments/pets.
 * Image pixels are sampled at runtime; original assets unchanged.
 */
import {effectiveEquipped,ITEMS} from './catalog-archive-a02.mjs';
import {drawMotionTexture} from './sprite-motion-archive-a02.mjs';
import {drawStaticTint} from './sprite-tint.mjs';
const frame=(id,x,y,w,h,e1,e2,y1,y2,cut)=>Object.freeze({id,x,y,w,h,eyes:[(e1-x)/w,(e2-x)/w,(y1-y)/h,(y2-y)/h],eyeX:(e1+e2)/2,eyeY:(y1+y2)/2,eyeSpan:e2-e1,cut});
const FRAMES=Object.freeze({
 hood:frame('hood',176,3,300,619,284,354,198,193,265),
 basic:frame('basic',782,48,285,573,873,942,198,193,258),
 ajisai:frame('ajisai',175,648,298,600,282,352,800,793,864),
 appare:frame('appare',752,648,328,600,874,944,800,793,864),
});
const HEADS=Object.freeze({
 original:frame('head',90,42,480,455,267,400,327,323,483),
 buns:frame('head',669,40,502,457,849,983,327,323,483),
 long:frame('head',94,538,492,692,269,403,824,819,980),
 curl:frame('head',679,539,471,596,850,984,824,819,979),
});
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const HAIR_COLORS={chestnut:'#bd8054',silver:'#bfc6d4',pink:'#d589a4',indigo:'#50628d'};
const img=src=>{const i=new Image();i.src=new URL(src,import.meta.url);return i.decode().then(()=>i)};
export async function loadArts(){const [atlas,heads]=await Promise.all([img('./assets/teruko-atlas-a02.webp'),img('./assets/teruko-heads-v1.webp')]);return {atlas,heads};}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const gameplayArtHeight=w=>clamp(w*.205,74,92);
const channels=(t,reduced,mood,lean=0)=>reduced?{hair:0,left:0,right:0,blink:0,hoodLift:0}:{hair:.75*Math.sin(t*1.8+.2)+lean*.2,left:.78*Math.sin(t*1.64+1.3),right:.84*Math.sin(t*1.44+3),blink:(((t-2.38)%4.8+4.8)%4.8)<.30?Math.sin(Math.PI*(((t-2.38)%4.8+4.8)%4.8)/.30)**2:0,hoodLift:0};
const pose=(t,reduced,mood,lean)=>reduced?{rot:0,sx:1,sy:1}:mood==='swing'||mood==='fall'?{rot:clamp(lean*.65,-.23,.23),sx:1.015,sy:.985}:{rot:Math.sin(t*1.1)*.011,sx:1-Math.sin(t*1.55)*.002,sy:1+Math.sin(t*1.55)*.006};
function frameImage(g,img,r,dst,c,reduced){
 if(reduced&&r.tintMode&&drawStaticTint(g,img,r,dst,{legacy:true}))return true;
 if(!reduced&&drawMotionTexture(g,img,r,dst,c))return true;
 if(r.tintMode&&drawStaticTint(g,img,r,dst,{legacy:true}))return true;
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
function pet(g,kind){
 const color={frog:'#8fba83',sparrow:'#b08a68',chick:'#f2d58b',cat:'#e9cfb3',dog:'#c4a17c',fox:'#d18b5e',komainu:'#ded3b8'}[kind]??'#c8c4bd',stroke='#71665b';
 g.lineJoin='round';g.lineWidth=1.2;
 if(kind==='frog'){ellipse(g,0,5,13,9,color,stroke);circle(g,-7,-5,6,color,stroke);circle(g,7,-5,6,color,stroke);ellipse(g,0,0,13,8,color,stroke);ellipse(g,0,6,8,4,'#dcdfb3');for(const x of [-7,7]){circle(g,x,-6,3.3,'#f8efce',stroke);circle(g,x,-6,1.5,'#4c4a43');}line(g,stroke,1,q=>{q.arc(0,0,4,0,Math.PI);});return}
 if(kind==='sparrow'||kind==='chick'){ellipse(g,0,5,12,10,color,stroke);circle(g,-1,-4,10,color,stroke);ellipse(g,0,6,6,5,kind==='chick'?'#f9e8b3':'#f1dbbd');for(const x of [-4,3])circle(g,x,-5,1.7,'#4a3b36');path(g,'#d09a62','#946b4e',q=>{q.moveTo(-2,-1);q.lineTo(4,-1);q.lineTo(0,3);q.closePath()});return;}
 ellipse(g,0,6,12,10,color,stroke);
 const ears=kind==='dog'?6:10;for(const d of [-1,1])path(g,color,stroke,q=>{q.moveTo(d*3,-8);q.lineTo(d*12,-15);q.quadraticCurveTo(d*(13+ears/3),-5,d*10,0);q.closePath()});
 ellipse(g,0,-1,12,10,color,stroke);ellipse(g,0,3,7,5,'#f1dfc6');for(const x of [-4,4])circle(g,x,-3,1.65,'#4d413d');circle(g,0,1,1.8,'#70564e');if(kind==='komainu'){for(const x of [-9,9])circle(g,x,-6,3.8,'#c4b89e',stroke);}
}
export function drawCharacter(g,arts,raw,{x,y,H,t=0,reduced=false,mood='idle',lean=0,shadow=true,mode='wardrobe'}={}){
 const e=effectiveEquipped(raw),s=H/619,c=channels(t,reduced,mood,lean),p=pose(t,reduced,mood,lean);
 const outfit=ITEMS[e.outfit]?.art??'basic',r=FRAMES[outfit]??FRAMES.basic,d=dest(r,s),hood=e.hood!=='hood-none';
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
   clipArea(g,-H,split,H*2,H*.28,()=>render(arts.atlas,r,d));
   clipArea(g,-H,-H*1.2,H*2,H*1.2+split,()=>render(arts.atlas,hoodArt&&hoodArt.id!=='shiro'?{...hr,tintMode:2,tone:hex(hoodArt.base)}:hr,hd));
  }else render(arts.atlas,hoodArt&&hoodArt.id!=='shiro'?{...hr,tintMode:2,tone:hex(hoodArt.base)}:hr,hd);
 }else if(dressedHair){
  const f=HEADS[hair]??HEADS.original,scale=s*r.eyeSpan/f.eyeSpan,eye=map(r,d,r.eyeX,r.eyeY);
  const hd={x:eye.x-(f.eyeX-f.x)*scale,y:eye.y-(f.eyeY-f.y)*scale,w:f.w*scale,h:f.h*scale};
  const hf=HAIR_COLORS[colour]?{...f,tintMode:1,tone:hex(HAIR_COLORS[colour])}:f;
  // Long hair lower lengths are behind the white robe; the face and neck remain in front.
  if(hair==='long'||hair==='curl'||hair==='braid')clipArea(g,-H,neckPoint.y-.035*H,H*2,H,()=>render(arts.heads,hf,hd));
  clipArea(g,-H,neckPoint.y,H*2,H,()=>render(arts.atlas,r,d));
  clipArea(g,-H,-H*1.3,H*2,neckPoint.y+H*1.3+H*.020,()=>render(arts.heads,hf,hd));
 }else render(arts.atlas,r,d);
 const decorate=(art,xx,yy,k,rot=0)=>{if(!art||art==='default'||art==='pending')return;g.save();g.translate(xx*H,yy*H);g.rotate(rot);g.scale(k*H,k*H);ornament(g,art);g.restore();};
 if(!hood)decorate(head,.14,-.82,.0048,reduced?0:Math.sin(t*1.5)*.05);
 if(body==='ring'){ellipse(g,0,-H*.41,H*.27,H*.088,'#b5d8db','#729ea8');ellipse(g,0,-H*.41,H*.17,H*.049,'#f3eee4','#729ea8');line(g,'#eff3e7',H*.018,q=>{q.arc(0,-H*.43,H*.23,.1,.8)});}
 decorate(neck,.0,-.57,.0037);
 if(hand==='umbrella'){
   g.save();g.translate(H*.26,-H*.49);g.rotate(-.16);
   line(g,'#74564c',H*.009,q=>{q.moveTo(0,0);q.lineTo(0,-H*.43);q.moveTo(0,1);q.quadraticCurveTo(H*.055,H*.04,H*.07,H*.001);});
   path(g,'#e9c6d3','#9c6577',q=>{q.moveTo(-H*.26,-H*.28);q.quadraticCurveTo(0,-H*.61,H*.26,-H*.28);q.quadraticCurveTo(H*.13,-H*.33,0,-H*.28);q.quadraticCurveTo(-H*.13,-H*.33,-H*.26,-H*.28);q.closePath()});g.restore();
 }else decorate(hand,.22,-.31,.0052,reduced?0:Math.sin(t*2)*.08);
 g.restore();
 const pp=petPolicy(e.pet,mode);if(pp.visible){g.save();g.translate(x-H*.33,y-H*.01);g.scale(H*.0061,H*.0061);if(!reduced)g.scale(1+Math.sin(t*2)*.015,1+Math.sin(t*2)*.025);pet(g,pp.art);g.restore();}
 return {equipped:e,pet:pp.visible};
}

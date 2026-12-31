// CPU equivalent of the static shader tint; used on reduced-motion/card/photos
// and as a WebGL-loss fallback. Source atlas remains untouched. Bounded per-image cache.
const cache=new WeakMap(),clamp=(n)=>Math.max(0,Math.min(1,n)),smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
const band=(v,a,b,c,d)=>smooth(a,b,v)*(1-smooth(c,d,v));
function blend(r,g,b,x,y,eyes,mode,tone,legacy){
 const lum=.299*r+.587*g+.114*b;let edge=0;
 if(mode===1){
  const warm=smooth(.012,.08,r-b),dark=1-smooth(.46,.63,lum);
  const eyeY=Math.abs(y-eyes[2])<.08||Math.abs(y-eyes[3])<.08?1:0;
  const nearEye=1-smooth(.08,.13,Math.min(Math.abs(x-eyes[0]),Math.abs(x-eyes[1])));
  const face=1-smooth(.20,.28,Math.abs(x-.5)),mouth=band(y,eyes[2]+.06,eyes[2]+.09,eyes[2]+.19,eyes[2]+.27)*face;
  edge=warm*dark*(1-Math.max(mouth,nearEye*eyeY));
 }else if(mode===2){
  const white=1-smooth(.10,.22,Math.max(r,g,b)-Math.min(r,g,b));
  const face=(1-smooth(.21,.30,Math.abs(x-.5)))*band(y,.17,.22,.38,.46);
  edge=white*smooth(.36,.68,lum)*(1-face)*(1-smooth(.82,.87,y));
 }else if(mode===3){edge=smooth(.06,.18,r-g)*smooth(.025,.13,r-b)*smooth(.43,.55,y);}
 const factor=mode===2&&!legacy?.56+lum*.55:.40+lum*1.65,a=edge*.88;
 return [r,g,b].map((v,i)=>255*(v*(1-a)+clamp(tone[i]*factor)*a));
}
function blinkY(x,y,ex,ey,amount){
 const weight=1-smooth(.073,.115,Math.abs(x-ex)),radius=.035,outer=.068,a=Math.abs(y-ey),inner=radius*(1-.92*amount*weight);
 if(a>=outer)return y;
 const d=a<inner?a*radius/Math.max(inner,.001):radius+(a-inner)*(outer-radius)/(outer-inner);
 return ey+Math.sign(y-ey)*d;
}
export function drawStaticTint(ctx,img,r,dst,{legacy=false,blink=0}={}){
 const blinkAmount=blink>0?1:0;if(!r.tintMode&&!blinkAmount)return false;
 let map=cache.get(img);if(!map){map=new Map();cache.set(img,map);}
 const key=JSON.stringify([r.x,r.y,r.w,r.h,r.eyes,r.tintMode,r.tone,legacy,blinkAmount]);let tile=map.get(key);
 if(!tile){
  tile=document.createElement('canvas');tile.width=r.w;tile.height=r.h;
  const g=tile.getContext('2d',{willReadFrequently:true});g.drawImage(img,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
  const im=g.getImageData(0,0,r.w,r.h),data=im.data,src=blinkAmount?new Uint8ClampedArray(data):data,tone=r.tone??[1,1,1];
  for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){
   const q=(y*r.w+x)*4,px=(x+.5)/r.w;let py=(y+.5)/r.h;
   if(blinkAmount){py=blinkY(px,py,r.eyes[0],r.eyes[2],blinkAmount);py=blinkY(px,py,r.eyes[1],r.eyes[3],blinkAmount);
    const yy=Math.max(0,Math.min(r.h-1,Math.floor(py*r.h))),from=(yy*r.w+x)*4;for(let k=0;k<4;k++)data[q+k]=src[from+k];}
   if(!r.tintMode||data[q+3]===0)continue;
   const color=blend(data[q]/255,data[q+1]/255,data[q+2]/255,px,py,r.eyes,r.tintMode,tone,legacy);
   data[q]=color[0];data[q+1]=color[1];data[q+2]=color[2];
  }g.putImageData(im,0,0);
  if(map.size>=32)map.delete(map.keys().next().value);map.set(key,tile);
 }
 ctx.drawImage(tile,dst.x,dst.y,dst.w,dst.h);return true;
}

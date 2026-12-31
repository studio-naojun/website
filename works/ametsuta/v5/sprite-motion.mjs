/** A02: texture-coordinate deformation in independent, smoothly tapered art regions.
 * No changed bitmap is saved: sampling is purely a runtime visual effect.
 * This is a 2D image-based motion prototype, not a separated skeletal rig.
 */
const cache=new WeakMap();
const VERT=`
attribute vec2 pos;
varying vec2 uv;
void main(){gl_Position=vec4(pos,0.0,1.0);uv=vec2((pos.x+1.0)*0.5,(1.0-pos.y)*0.5);}
`;
const FRAG=`
precision mediump float;
varying vec2 uv;
uniform sampler2D atlas;
uniform vec4 frame;
uniform vec4 eyes;
uniform vec4 motion;
uniform float lift;
uniform float hood;
uniform float tintMode;
uniform vec3 tone;
const float PAD=.055;
float band(float v,float lo,float nearLo,float nearHi,float hi){
 return smoothstep(lo,nearLo,v)*(1.0-smoothstep(nearHi,hi,v));
}
float blinkEye(vec2 p,float ex,float ey,float amount) {
 float xWeight=1.0-smoothstep(.073,.115,abs(p.x-ex));
 float r=.035; float outer=.068;
 float a=abs(p.y-ey);
 float inner=r*(1.0-.92*amount*xWeight);
 if(a>=outer)return p.y;
 float dy=a<inner ? a*r/max(inner,.001) : r+(a-inner)*(outer-r)/(outer-inner);
 return ey+sign(p.y-ey)*dy;
}
void main(){
 vec2 p=uv*(1.0+PAD*2.0)-PAD;
 // Peripheral hair/ribbons. The face centre, feet and torso stay anchored.
 float side=smoothstep(.23,.44,abs(p.x-.5));
 float hair=side*band(p.y,.03,.13,.30,.43);
 p.x-=motion.x*hair*.022*(.75-.55*hood);
 p.y+=motion.x*hair*.006;
 // Independent sleeves; smooth at shoulder and tapered towards the waist/feet.
 float sleeve=band(p.y,.39,.53,.75,.90);
 float left=(1.0-smoothstep(.15,.38,p.x))*sleeve;
 float right=smoothstep(.62,.85,p.x)*sleeve;
 p.x-=motion.y*left*.027+motion.z*right*.027;
 p.y-=motion.y*left*.009-motion.z*right*.009;
 // Actual subtler local eye deformation rather than opaque strokes or cartoon overlay.
 if(motion.w>0.001){
  float a=blinkEye(p,eyes.x,eyes.z,motion.w);
  p.y=blinkEye(vec2(p.x,a),eyes.y,eyes.w,motion.w);
 }
 // Cloth top lifts a little in the dedicated hood-off transition.
 p.y+=lift*hood*.036*(1.0-smoothstep(.08,.31,p.y));
 if(p.x<0.0||p.y<0.0||p.x>1.0||p.y>1.0){gl_FragColor=vec4(0.0);return;}
 vec4 col=texture2D(atlas,frame.xy+p*frame.zw);
 if(tintMode>.5&&col.a>.001){
   vec3 rgb=col.rgb/col.a;float lum=dot(rgb,vec3(.299,.587,.114));
   float edge=0.0;
   if(tintMode<1.5){
     // Head atlas: recolor brown hair but leave skin, irises, and facial expression intact.
     float warm=smoothstep(.012,.08,rgb.r-rgb.b);float dark=1.-smoothstep(.46,.63,lum);
     float eyeY=abs(p.y-eyes.z)<.08||abs(p.y-eyes.w)<.08?1.:0.;
     float nearEye=1.-smoothstep(.08,.13,min(abs(p.x-eyes.x),abs(p.x-eyes.y)));
     float face=1.-smoothstep(.20,.28,abs(p.x-.50));float mouth=band(p.y,eyes.z+.06,eyes.z+.09,eyes.z+.19,eyes.z+.27)*face;
     edge=warm*dark*(1.-max(mouth,nearEye*eyeY));
   }else if(tintMode<2.5){
     // Hood fabric, excluding central face and red bow/skirt.
     float white=1.-smoothstep(.10,.22,max(rgb.r,max(rgb.g,rgb.b))-min(rgb.r,min(rgb.g,rgb.b)));
     float face=(1.-smoothstep(.21,.30,abs(p.x-.50)))*band(p.y,.17,.22,.38,.46);
     edge=white*smoothstep(.36,.68,lum)*(1.-face)*(1.-smoothstep(.82,.87,p.y));
   }else{
     float red=smoothstep(.06,.18,rgb.r-rgb.g)*smoothstep(.025,.13,rgb.r-rgb.b);
     edge=red*smoothstep(.43,.55,p.y);
   }
   vec3 recolor=clamp(tone*(tintMode>1.5&&tintMode<2.5?.56+lum*.55:.40+lum*1.65),0.,1.);
   col.rgb=mix(rgb,recolor,edge*.88)*col.a;
 }
 gl_FragColor=col;
}
`;
function setup(img){
 const el=document.createElement('canvas');
 const gl=el.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false,depth:false,stencil:false});
 if(!gl)return null;
 const shader=(type,code)=>{
  const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('sprite shader unavailable');
  return s;
 };
 const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('sprite program unavailable');
 gl.useProgram(program);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'pos');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
 const uni=name=>gl.getUniformLocation(program,name);
 const u={frame:uni('frame'),eyes:uni('eyes'),motion:uni('motion'),lift:uni('lift'),hood:uni('hood'),tintMode:uni('tintMode'),tone:uni('tone')};
 gl.uniform1i(uni('atlas'),0);gl.clearColor(0,0,0,0);
 return {el,gl,u};
}
export function drawMotionTexture(ctx,img,r,dst,channels){
 let s=cache.get(img);
 if(s===undefined){try{s=setup(img)}catch(e){s=null}cache.set(img,s);}
 if(!s||s.gl.isContextLost())return false;
 const {el,gl,u}=s,pad=.055;
 // Size render surface by displayed size; no giant texture readback per small game frame.
 const ratio=Math.max(1,Math.min(2,globalThis.devicePixelRatio||1));
 const h=Math.min(r.h, Math.max(104,Math.ceil(dst.h*ratio*1.2)));
 const cw=Math.ceil(h*r.w/r.h*(1+pad*2)),ch=Math.ceil(h*(1+pad*2));
 if(el.width!==cw)el.width=cw;if(el.height!==ch)el.height=ch;
 gl.viewport(0,0,cw,ch);gl.uniform4f(u.frame,r.x/img.naturalWidth,r.y/img.naturalHeight,r.w/img.naturalWidth,r.h/img.naturalHeight);
 gl.uniform4f(u.eyes,...r.eyes);
 gl.uniform4f(u.motion,channels.hair,channels.left,channels.right,channels.blink);
 gl.uniform1f(u.lift,channels.hoodLift);gl.uniform1f(u.hood,r.id==='hood'?1:0);gl.uniform1f(u.tintMode,r.tintMode??0);gl.uniform3f(u.tone,...(r.tone??[1,1,1]));
 gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 if(gl.isContextLost())return false;
 ctx.drawImage(el,dst.x-dst.w*pad,dst.y-dst.h*pad,dst.w*(1+pad*2),dst.h*(1+pad*2));
 return true;
}

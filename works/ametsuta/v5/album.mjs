import {createWorld,resizeWorld,drawWorld, ZONES} from './engine/world.mjs';
import {drawCharacter} from './character.mjs';
import {drawCharacter as drawArchivedA02} from './character-archive-a02.mjs';
import {ITEMS,effectiveEquipped} from './catalog.mjs';
export function photoLabel(p){return ZONES.find(z=>z.id===p.scene)?.name??'空の思い出';}
export function photoOutfit(p){const v=effectiveEquipped(p.equipped);return [ITEMS[v.outfit]?.name, v.hood!=='hood-none'?ITEMS[v.hood]?.name:null,v.hair!=='hair-original'?ITEMS[v.hair]?.name:null,v.color!=='color-black'?ITEMS[v.color]?.name:null,v.head!=='head-none'?ITEMS[v.head]?.name:null,v.hand!=='hand-none'?ITEMS[v.hand]?.name:null].filter(Boolean).join('・');}
export function drawPhoto(canvas,arts,p){
 const w=canvas.width,h=canvas.height,g=canvas.getContext('2d'),world=createWorld();
 g.setTransform(1,0,0,1,0,0);resizeWorld(world,w,h,Math.max(1.5,w/140),1);
 drawWorld(g,world,{at:0,camera:p.height,seed:p.seed,reduced:true,bright:p.weather==='sun'?1:.15});
 const grd=g.createRadialGradient(w*.5,h*.44,0,w*.5,h*.44,w*.5);grd.addColorStop(0,'#fff5db90');grd.addColorStop(1,'#fff5db00');g.fillStyle=grd;g.fillRect(0,0,w,h);
 const renderer=p.artVersion==='a02-v1'?drawArchivedA02:drawCharacter;
 renderer(g,arts,p.equipped,{x:w*.5,y:h*.87,H:h*.76,t:0,reduced:true,photoPose:p.pose,mode:'album',shadow:true});
}

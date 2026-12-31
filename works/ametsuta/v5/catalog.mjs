import {HOODS} from './engine/hoods.mjs';
export const SLOTS=Object.freeze([
 ['outfit','装束'],['hood','頭巾'],['hair','髪型'],['color','髪色'],['head','髪飾り'],['hand','手持ち'],['body','胴まわり'],['neck','首飾り'],['pet','お供']
].map(Object.freeze));
export const DEFAULTS=Object.freeze({outfit:'outfit-basic',hood:'hood-none',hair:'hair-original',color:'color-black',head:'head-none',hand:'hand-none',body:'body-none',neck:'neck-none',pet:'pet-none'});
const item=(id,slot,name,at,art,extra={})=>Object.freeze({id,slot,name,at,art,ready:art!=='pending',...extra});
const defaults=Object.entries(DEFAULTS).map(([slot,id])=>item(id,slot,({outfit:'はじまりの巫女',hood:'素顔',hair:'いつもの髪型',color:'黒茶',head:'なし',hand:'なし',body:'なし',neck:'なし',pet:'ひとり'})[slot],0,slot==='outfit'?'basic':'default',{default:true}));
const hoods=HOODS.map(h=>item('hood-'+h.id,'hood',h.name+'の頭巾',null,'hood',{goal:h.of,need:h.need,how:h.how,hood:h}));
const planned=[
 item('hand-rain-bell','hand','雨つぶの鈴',1,'bell'),
 item('head-double-leaf','head','双葉の結び',2,'leaf'),
 item('head-dew-flower','head','朝露の花',3,'flower'),
 item('outfit-wakaba','outfit','若葉の巫女',5,'wakaba'),
 item('head-ajisai','head','紫陽花のかんざし',7,'flower-purple'),
 item('hand-omamori','hand','雨守り袋',9,'bag'),
 item('outfit-ajisai','outfit','紫陽花こまち',12,'ajisai'),
 item('head-akai','head','赤い組紐',15,'ribbon'),
 item('hand-goldfish','hand','金魚の根付',18,'fish'),
 item('outfit-kaze','outfit','風待ちの巫女',20,'kaze'),
 item('head-pinwheel','head','風車の髪留め',23,'pinwheel'),
 item('head-cloud','head','雲のふわり飾り',26,'cloud'),
 item('hand-birdbell','hand','小鳥の鈴',30,'birdbell'),
 item('outfit-sora','outfit','青空の巫女',35,'sora'),
 item('head-hare','head','晴れの結び',40,'ribbon-gold'),
 item('hand-rainbow','hand','虹のしずく',45,'rainbow'),
 item('outfit-rainbow','outfit','虹渡りの巫女',50,'rainbow'),
 item('head-akane','head','茜の髪飾り',60,'flower-red'),
 item('outfit-yunagi','outfit','夕凪の巫女',70,'yunagi'),
 item('hand-moon','hand','三日月の根付',80,'moon'),
 item('head-star','head','星結び',90,'star'),
 item('outfit-stars','outfit','星詠みの巫女',100,'stars'),
 item('head-hakko','head','白虹のかんざし',120,'flower-rainbow'),
 item('hand-tenbell','hand','天の鈴',140,'bell-gold'),
 item('outfit-hagoromo','outfit','雲海の羽衣',160,'hagoromo'),
 item('outfit-appare','outfit','天晴れの巫女',200,'appare'),
 // Jun 20:37 additions. Stable IDs; production art-ready flags are independent of definition.
 item('color-chestnut','color','栗色',5,'chestnut'),
 item('color-silver','color','銀色',25,'silver'),
 item('color-pink','color','桜色',35,'pink'),
 item('color-indigo','color','藍色',80,'indigo'),
 item('hair-buns','hair','お団子',8,'buns'),
 item('hair-long','hair','ロング',16,'long'),
 item('hair-curl','hair','カールヘア',25,'curl'),
 item('hair-braid','hair','お人形三つ編み',45,'braid'),
 item('outfit-swim','outfit','夏祭りの水着',35,'swim'),
 item('outfit-kaguya','outfit','かぐや姫',180,'kaguya'),
 item('outfit-junihitoe','outfit','十二単衣',200,'junihitoe'),
 item('outfit-china','outfit','チャイナドレス',100,'china'),
 item('head-gold-pin','head','金のかんざし',115,'goldpin'),
 item('head-crown','head','お姫様の冠',160,'crown'),
 item('body-ring','body','うきわ',45,'ring'),
 item('hand-umbrella','hand','雨の傘',55,'umbrella'),
 item('hand-bouquet','hand','お花',8,'bouquet'),
 item('hand-toyrocket','hand','玩具ロケット',125,'rocket'),
 item('hand-kusanagi','hand','草薙の剣（神話の飾り）',190,'decorative-sword'),
 item('neck-magatama','neck','勾玉',175,'magatama'),
 item('pet-frog','pet','蛙',5,'frog'),
 item('pet-sparrow','pet','雀',20,'sparrow'),
 item('pet-chick','pet','ひよこ',15,'chick'),
 item('pet-cat','pet','猫',50,'cat'),
 item('pet-dog','pet','犬',65,'dog'),
 item('pet-fox','pet','狐',135,'fox'),
 item('pet-komainu','pet','狛犬',185,'komainu')
];
export const CATALOG=Object.freeze([...defaults,...hoods,...planned]);
export const ITEMS=Object.freeze(Object.fromEntries(CATALOG.map(i=>[i.id,i])));
export const INITIAL=Object.freeze([...Object.values(DEFAULTS),'hood-shiro']);
export const collectionItems=()=>CATALOG.filter(i=>!i.default);
export const isReady=id=>ITEMS[id]?.ready===true;
export function effectiveEquipped(e={}){
 const out=Object.fromEntries(SLOTS.map(([slot])=>[slot,ITEMS[e[slot]]?.slot===slot&&isReady(e[slot])?e[slot]:DEFAULTS[slot]]));
 if(out.body==='body-ring'&&['outfit-junihitoe','outfit-kaguya','outfit-hagoromo'].includes(out.outfit))out.body='body-none';
 return out;
}
export function canEquip(save,slots){
 return SLOTS.every(([slot])=>slots[slot]===save.equipped[slot] || (ITEMS[slots[slot]]?.slot===slot&&isReady(slots[slot])&&save.unlocked.includes(slots[slot])));
}
export function unlockFor(state){
 const set=new Set([...state.unlocked,...INITIAL]);
 const stats={best:state.bestHeight/10,chain:state.stats.chain,perfects:state.stats.perfects,birds:state.stats.birds,total:state.stats.total/10,runs:state.stats.runs};
 for(const i of CATALOG){
  if(!i.ready)continue;
  if(i.goal&&stats[i.goal]>=i.need-1e-9)set.add(i.id);
  else if(i.at!==null&&state.bestHeight>=i.at*10)set.add(i.id);
 }
 return [...set].sort();
}
export function conditionText(i){return !i.ready?'制作準備中':i.default?'はじめから':i.hood?i.how:(i.at*1).toFixed(0)+' m に到達';}

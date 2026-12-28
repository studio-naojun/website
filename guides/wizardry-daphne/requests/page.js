(()=>{
 const list=document.getElementById('requests'),rows=[...list.children],field=id=>document.getElementById(id);
 const ids=['reward','sort','city','cycle','state','stars'];
 const has=(r,k)=>r.dataset[k]!=='';
 const num=(r,k)=>r.dataset[k]===''?-1:Number(r.dataset[k]);
 function apply(){
  const v=Object.fromEntries(ids.map(i=>[i,field(i).value]));
  const order=v.sort==='stars'?rows:[...rows].sort((a,b)=>num(b,v.sort)-num(a,v.sort));
  let n=0;
  for(const r of order){
   const d=r.dataset;
   const ok=(!v.reward||(v.reward==='both'?has(r,'exp')&&has(r,'gold'):has(r,v.reward)))&&(!v.city||d.city.includes(v.city))&&(!v.cycle||d.cycle===v.cycle)&&(!v.state||d.state===v.state)&&(!v.stars||Number(d.stars)>=Number(v.stars));
   r.hidden=!ok;if(ok)n++;list.append(r);
  }
  field('count').textContent=n+' / '+rows.length+' 件を表示';
 }
 for(const i of ids)field(i).addEventListener('change',apply);
 field('filters').hidden=false;apply();
})();

(()=>{
 const body=document.getElementById('tbody'),rows=[...body.querySelectorAll('tr')];
 const q=document.getElementById('q'),race=document.getElementById('race'),job=document.getElementById('job'),merge=document.getElementById('style'),count=document.getElementById('count');
 const fill=(select,key)=>{for(const value of [...new Set(rows.map(r=>r.dataset[key]))].sort((a,b)=>a.localeCompare(b,'ja'))){const o=document.createElement('option');o.value=value;o.textContent=value;select.append(o)}};
 fill(race,'race');fill(job,'job');
 function apply(){let n=0;const query=q.value.trim().toLocaleLowerCase('ja');for(const r of rows){const ok=(!query||r.dataset.search.includes(query))&&(!race.value||r.dataset.race===race.value)&&(!job.value||r.dataset.job===job.value)&&(!merge.value||r.dataset.merge===merge.value);r.hidden=!ok;if(ok)n++}count.textContent='表示 '+n+' / 全'+rows.length+'件'}
 for(const el of [q,race,job,merge])el.addEventListener('input',apply);
 document.getElementById('reset').addEventListener('click',()=>{q.value=race.value=job.value=merge.value='';apply();q.focus()});
 document.getElementById('filters').hidden=false;apply();
 const save=document.getElementById('downloadJson');save.hidden=false;
 save.addEventListener('click',()=>{const data=JSON.parse(document.getElementById('character-data').textContent);const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='ウィズダフネ厳選研究_キャラ付録.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
})();

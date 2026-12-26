(()=>{
 const body=document.getElementById('tbody'),rows=[...body.querySelectorAll('tr')];
 const data=JSON.parse(document.getElementById('character-data').textContent);
 const field=id=>document.getElementById(id);
 const q=field('q'),race=field('race'),job=field('job'),analysis=field('analysis'),merge=field('merge'),count=field('count'),selects=[race,job,analysis,merge];
 for(const [select,key] of [[race,'race'],[job,'job']])for(const value of [...new Set(data.map(x=>x[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'))){const o=document.createElement('option');o.value=value;o.textContent=value;select.append(o)}
 function apply(){const term=q.value.trim().toLowerCase();let n=0;for(const r of rows){const ok=(!term||r.dataset.search.includes(term))&&(!race.value||r.dataset.race===race.value)&&(!job.value||r.dataset.job===job.value)&&(!analysis.value||r.dataset.analysis===analysis.value)&&(!merge.value||r.dataset.merge===merge.value);r.hidden=!ok;if(ok)n++}count.textContent=n+' / '+rows.length+' 件を表示'}
 q.addEventListener('input',apply);for(const el of selects)el.addEventListener('change',apply);
 field('filters').hidden=false;apply();
 const save=field('exportJson');save.hidden=false;
 save.addEventListener('click',()=>{const visible=new Set(rows.filter(r=>!r.hidden).map(r=>r.dataset.name));const url=URL.createObjectURL(new Blob([JSON.stringify(data.filter(x=>visible.has(x.name)),null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='ウィズダフネ厳選研究_付録データ.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
})();

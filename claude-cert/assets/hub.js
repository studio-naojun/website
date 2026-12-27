/* 各試験のdataの有無と学習の途中経過を、トップの静的な表示に重ねる。JSが無くても本文は読める */
(function(){
  "use strict";
  function all(sel,fn){Array.prototype.forEach.call(document.querySelectorAll(sel),fn);}
  function read(key){try{return JSON.parse(window.localStorage.getItem(key));}catch(e){return null;}}
  function status(code,text){all('[data-state="'+code+'"]',function(n){n.textContent=text;});}

  all(".exam[data-exam]",function(box){
    var code=box.dataset.exam,base=(box.dataset.base||"data/")+code+"/";
    fetch(base+"meta.json",{cache:"no-cache"}).then(function(r){if(!r.ok)throw r;return r.json();}).then(function(m){
      var ver=box.querySelector("[data-version]");if(ver)ver.textContent="v"+m.version;
      var guide=box.querySelector("[data-guide]"),note=box.querySelector("[data-guide-note]");
      if(guide&&guide.href!==m.guideUrl){guide.href=m.guideUrl;if(note)note.hidden=true;}
      return Promise.all(m.sets.map(function(n){
        return fetch(base+"set"+n+".json",{method:"HEAD",cache:"no-cache"}).then(function(r){return r.ok;});
      })).then(function(ok){
        var ready=ok.filter(Boolean).length,per=m.domains.reduce(function(s,d){return s+d.count;},0);
        if(!ready){
          status(code,"問題は準備中");
          var b=box.querySelector(".btn");b.textContent="準備中（公開後に解けます）";b.classList.remove("btn--main");
          return;
        }
        status(code,"練習問題 "+ready*per+"問");
        progress(box,code,m,per);
      });
    }).catch(function(){});
  });

  function progress(box,code,m,per){
    var key=code==="ccao-f"?"naojun_ccao_f_v1_1_set":"naojun_"+code.replace("-","_")+"_v1_set",suffix=code==="ccao-f"?"_v3":"_v1";
    var n=read(key)||m.sets[0],s=read(key+n+suffix);
    if(!s||!s.selections)return;
    var done=Object.keys(s.selections).filter(function(k){return s.selections[k].length;}).length;
    if(!done)return;
    var total=s.mode==="exam"&&m.draw?m.draw*m.perCase:per,p=box.querySelector(".progress");
    p.textContent=(m.sets.length>1?"第"+n+"回 ":"")+(s.mode==="exam"?"模試 ":"練習 ")+done+"/"+total+"問まで解答済み";p.hidden=false;
    box.querySelector(".btn").textContent="続きから解く";
  }

  /* heatmap: 触れたcellの内訳（公式の分野名） */
  var detail=document.getElementById("heatDetail"),active=null;
  if(detail)all(".heat td[data-d]",function(td){
    function pick(){if(active)active.classList.remove("on");active=td;td.classList.add("on");detail.textContent=td.dataset.d;}
    td.addEventListener("mouseenter",pick);td.addEventListener("click",pick);
  });
})();

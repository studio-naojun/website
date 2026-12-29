/* /cert/ only: use the existing practice engine's local records, never write them. */
(function(){
  "use strict";
  function whole(x,min,max){return Number.isInteger(x)&&x>=min&&x<=max;}
  function plain(x){return !!x&&typeof x==="object"&&!Array.isArray(x);}
  function baseKey(code){return code==="ccao-f"?"naojun_ccao_f_v1_1_set":"naojun_"+code.replace("-","_")+"_v1_set";}
  function stateKey(code,n){return baseKey(code)+n+(code==="ccao-f"?"_v3":"_v1");}
  function validExam(e){
    return plain(e)&&/^[a-z0-9]+(?:-[a-z0-9]+)?$/.test(e.code)&&typeof e.label==="string"&&!!e.label&&
      (e.href==="/cert/"+e.code+"/"||e.href==="/claude-cert/"+e.code+"/")&&Array.isArray(e.sets)&&e.sets.length>0&&
      e.sets.every(function(n,i){return whole(n,1,100)&&e.sets.indexOf(n)===i;})&&
      whole(e.practiceTotal,1,1000)&&whole(e.examTotal,1,e.practiceTotal)&&whole(e.cases,1,e.practiceTotal)&&
      whole(e.seconds,1,86400)&&plain(e.optionSizes)&&e.sets.every(function(n){var sizes=e.optionSizes[n];return sizes===null||typeof sizes==="string"&&sizes.length===e.practiceTotal&&/^[45]+$/.test(sizes);})&&
      whole(e.draw,0,e.cases)&&(!e.draw||e.practiceTotal%e.cases===0&&e.examTotal===e.draw*e.practiceTotal/e.cases);
  }
  function questionId(k,total){var n=Number(k);return String(n)===k&&whole(n,1,total)?n:0;}
  // The published scenario-draw bank uses equal, consecutive question blocks.
  // The build checks that structural fact against each set; no question data
  // is loaded by the landing page. Never count another scenario's selection.
  function record(raw,e,n){
    var s;try{s=JSON.parse(raw);}catch(error){return null;}
    if(!plain(s)||e.optionSizes[n]===null)return null;
    var mode=s.mode===undefined?"practice":s.mode;
    if(mode!=="practice"&&mode!=="exam")return null;
    if(s.examSubmitted!==undefined&&typeof s.examSubmitted!=="boolean")return null;
    if(mode==="exam"&&s.remainingSec!==undefined&&!whole(s.remainingSec,0,e.seconds))return null;
    var total=mode==="exam"?e.examTotal:e.practiceTotal,draw=null;
    if(mode==="exam"&&e.draw){
      if(!Array.isArray(s.draw)||s.draw.length!==e.draw||!s.draw.every(function(id,i){return whole(id,1,e.cases)&&s.draw.indexOf(id)===i;}))return null;
      draw=s.draw;
    }
    function active(id){return !draw||draw.indexOf(Math.ceil(id/(e.practiceTotal/e.cases)))>=0;}
    var selected=0,activity=false,valid=true;
    ["selections","strikes","flags","committed"].forEach(function(field){
      if(s[field]===undefined)return;
      if(!plain(s[field])){valid=false;return;}
      Object.keys(s[field]).forEach(function(k){
        var id=questionId(k,e.practiceTotal),v=s[field][k];
        if(!id){valid=false;return;}
        if(field==="selections"||field==="strikes"){
          var options=Number(e.optionSizes[n][id-1]),max=field==="strikes"?options:options===5?2:1;
          if(!Array.isArray(v)||v.length>max||!v.every(function(x,i){return whole(x,0,options-1)&&v.indexOf(x)===i;})){valid=false;return;}
          if(active(id)&&v.length){activity=true;if(field==="selections")selected++;}
        }else{
          if(typeof v!=="boolean"){valid=false;return;}
          if(active(id)&&v)activity=true;
        }
      });
    });
    var index=s.currentIndex===undefined?0:s.currentIndex;
    if(!whole(index,0,total-1)||!valid||selected>total)return null;
    if(mode==="exam")activity=true;
    if(index>0)activity=true;
    return {set:n,selected:selected,total:total,kind:mode==="exam"?(s.examSubmitted?"submitted":"exam"):"practice",meaningful:activity};
  }
  function summarize(exams,storage){
    var out={rows:[],invalid:false,unavailable:false};
    try{
      if(!Array.isArray(exams)||!exams.every(validExam))return {rows:[],invalid:true,unavailable:false};
      exams.forEach(function(e){
        var chosen=Number(storage.getItem(baseKey(e.code))),records=[];
        e.sets.forEach(function(n){
          var raw=storage.getItem(stateKey(e.code,n));if(raw===null)return;
          if(typeof raw!=="string"||raw.length>262144){out.invalid=true;return;}
          var r=record(raw,e,n);if(!r){out.invalid=true;return;}if(r.meaningful)records.push(r);
        });
        if(!records.length)return;
        // The engine persists the current set but has no cross-exam timestamp.
        // If it is blank/missing, prefer a usable unfinished attempt in set order.
        var r=records.find(function(x){return x.set===chosen;})||
          records.find(function(x){return x.kind==="exam"||x.kind==="practice"&&x.selected<x.total;})||records[0];
        out.rows.push({code:e.code,label:e.label,href:e.href+"?set="+r.set,set:r.set,kind:r.kind,
          selected:r.selected,total:r.total,recorded:records.map(function(x){return x.set;}),sets:e.sets.length});
      });
    }catch(error){return {rows:[],invalid:false,unavailable:true};}
    return out;
  }
  function modeText(r){return r.kind==="exam"?"模試・未提出":r.kind==="submitted"?"模試・提出済み":"練習";}
  function actionText(r){return r.kind==="submitted"||r.kind==="practice"&&r.selected===r.total?"記録を開く":"続きから解く";}
  // Published question structures are generated from the repository, not
  // inferred from HEAD responses. Network observations are advisory only.
  function publishedSets(exam){
    return validExam(exam)?exam.sets.filter(function(n){return exam.optionSizes[n]!==null;}):null;
  }
  function unconfirmed(published,observed){
    return !!(published&&observed&&published.some(function(n){return observed.indexOf(n)<0;}));
  }
  function cardDisplay(label,href,row,published){
    if(!published)return{progress:"",cta:null,href:href,aria:null}; // generated prelaunch only
    if(!row)return{progress:"",cta:label+"の問題を解く",href:href,aria:null};
    var cta=actionText(row);
    return{progress:"第"+row.set+"回 ／ "+modeText(row)+"　"+row.selected+" / "+row.total+"問に選択あり",
      cta:cta,href:row.href,aria:label+" 第"+row.set+"回 "+cta};
  }
  if(typeof module==="object"&&module.exports){module.exports={summarize:summarize,cardDisplay:cardDisplay,publishedSets:publishedSets,unconfirmed:unconfirmed};}
  if(typeof document==="undefined")return;
  var panel=document.getElementById("study-resume");
  if(!panel)return; // Old HTML is valid, even if this script is cached separately.
  var list=panel.querySelector(".study-resume__list"),status=document.getElementById("study-resume-status"),exams,signature="";
  try{exams=JSON.parse(panel.dataset.exams);}catch(error){exams=null;}
  // The new /cert/ page has one owner of the two detailed exam cards.
  // Shared hub.js remains byte-identical for the old cached landing and
  // Claude pages. Do its existing meta/HEAD and guide checks here, rather
  // than letting a second asynchronous counter expose invalid old records.
  var latest={rows:[]},bindings=[];
  Array.prototype.forEach.call(document.querySelectorAll(".exam[data-exam]"),function(box){
    var code=box.dataset.exam,progress=box.querySelector(".progress"),button=box.querySelector(".btn"),title=box.querySelector("h3 b");
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)?$/.test(code)||!progress||!button||!title)return;
    var exam=Array.isArray(exams)?exams.find(function(x){return plain(x)&&x.code===code;}):null;
    var note=el("p","note");note.hidden=true;progress.after(note);
    bindings.push({code:code,label:title.textContent,href:"/cert/"+code+"/",progress:progress,button:button,box:box,
      published:publishedSets(exam),observed:null,note:note});
  });
  function syncCards(){
    bindings.forEach(function(b){
      var row=latest.rows.find(function(x){return x.code===b.code;})||null;
      var published=b.published===null||b.published.length>0;
      var model=cardDisplay(b.label,b.href,row,published);
      b.button.classList.toggle("btn--main",published);
      var note=unconfirmed(b.published,b.observed)?
        "問題の読み込み状況を確認できません。試験ページでご確認ください。"+(row?"保存記録は保持しています。":""):"";
      if(b.note.textContent!==note)b.note.textContent=note;
      if(b.note.hidden!==!note)b.note.hidden=!note;
      if(b.progress.textContent!==model.progress)b.progress.textContent=model.progress;
      if(b.progress.hidden!==!model.progress)b.progress.hidden=!model.progress;
      var text=model.cta===null?"準備中（公開後に解けます）":model.cta;
      if(b.button.textContent!==text)b.button.textContent=text;
      if(b.button.getAttribute("href")!==model.href)b.button.setAttribute("href",model.href);
      if(model.aria!==null&&b.button.getAttribute("aria-label")!==model.aria)b.button.setAttribute("aria-label",model.aria);
      if(model.aria===null&&b.button.hasAttribute("aria-label"))b.button.removeAttribute("aria-label");
    });
  }
  function checkAvailability(b){
    var base="/cert/data/"+b.code+"/";
    fetch(base+"meta.json",{cache:"no-cache"}).then(function(r){if(!r.ok)throw Error("metadata");return r.json();}).then(function(m){
      if(!Array.isArray(m.sets)||!m.sets.length||!m.sets.every(function(n,i){return whole(n,1,100)&&m.sets.indexOf(n)===i;}))throw Error("sets");
      var ver=b.box.querySelector("[data-version]");if(ver)ver.textContent="v"+m.version;
      var guide=b.box.querySelector("[data-guide]"),note=b.box.querySelector("[data-guide-note]");
      if(guide&&typeof m.guideUrl==="string"&&/^https:\/\//.test(m.guideUrl)&&guide.href!==m.guideUrl){guide.href=m.guideUrl;if(note)note.hidden=true;}
      return Promise.all(m.sets.map(function(n){
        return fetch(base+"set"+n+".json",{method:"HEAD",cache:"no-cache"}).then(function(r){return r.ok?n:null;}).catch(function(){return null;});
      }));
    }).then(function(ok){b.observed=ok.filter(function(n){return n!==null;});render();}).catch(function(){
      // Even metadata/network failure is not evidence of a prelaunch bank.
      // The linked exercise can attempt its real GET with a distinct error UI.
      b.observed=[];render();
    });
  }
  function el(tag,cls,text){var node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
  function render(){
    var result;try{result=summarize(exams,window.localStorage);}catch(error){result={rows:[],invalid:false,unavailable:true};}
    latest=result;syncCards();
    var readiness=bindings.map(function(b){return [b.code,b.observed];});
    var next=JSON.stringify([result,readiness]);if(next===signature)return;signature=next;
    var focus=document.activeElement&&panel.contains(document.activeElement)?document.activeElement.getAttribute("href"):null;
    list.textContent="";
    result.rows.forEach(function(r){
      var item=el("li","study-resume__row"),intro=el("div","study-resume__intro"),name=el("b","study-resume__code",r.label);
      var kind=modeText(r);
      intro.appendChild(name);intro.appendChild(el("span","study-resume__mode","第"+r.set+"回 ／ "+kind));
      var detail=el("div","study-resume__detail"),num=el("strong","study-resume__count",r.selected+" / "+r.total+"問");
      detail.appendChild(num);detail.appendChild(el("span","study-resume__label","に選択あり"));
      detail.appendChild(el("small","study-resume__recorded","記録 "+r.recorded.length+" / "+r.sets+"回"));
      var action=el("a","btn study-resume__action",actionText(r));
      action.href=r.href;action.setAttribute("aria-label",r.label+" 第"+r.set+"回 "+action.textContent);
      item.appendChild(intro);item.appendChild(detail);item.appendChild(action);
      var others=r.recorded.filter(function(n){return n!==r.set;});
      if(others.length){
        var more=el("div","study-resume__others"),label=el("span",null,"別の記録：");
        more.appendChild(label);
        others.forEach(function(n){
          var link=el("a",null,"第"+n+"回");link.href=r.href.split("?")[0]+"?set="+n;link.setAttribute("aria-label",r.label+" 第"+n+"回の記録を開く");more.appendChild(link);
        });
        item.appendChild(more);
      }
      list.appendChild(item);
    });
    var messages=[];
    if(result.unavailable)messages.push("このブラウザの学習記録を読み取れません。下の試験一覧から開けます。");
    else if(result.invalid)messages.push("読み取れない記録があります。元の記録は変更していません。必要な場合は試験ページから確認してください。");
    if(result.rows.some(function(r){
      var b=bindings.find(function(x){return x.code===r.code;});
      return b&&unconfirmed(b.published,b.observed);
    }))messages.push("問題の読み込み状況を確認できない試験があります。保存記録は保持しています。");
    status.textContent=messages.join(" ");
    status.hidden=!status.textContent;list.hidden=!result.rows.length;
    panel.hidden=!result.rows.length&&!result.invalid&&!result.unavailable;
    if(focus){Array.prototype.some.call(list.querySelectorAll("a"),function(a){if(a.getAttribute("href")===focus){a.focus({preventScroll:true});return true;}return false;});}
  }
  render();
  bindings.forEach(checkAvailability);
  // Returning through history or editing in another same-origin tab should
  // update the read-only summary; unchanged states keep focus and DOM intact.
  window.addEventListener("pageshow",render);
  window.addEventListener("storage",function(event){if(event.key===null||/^naojun_.*_set/.test(event.key))render();});
  document.addEventListener("visibilitychange",function(){if(!document.hidden)render();});
})();

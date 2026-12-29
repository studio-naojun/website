/* 認定試験 対策室 — 全試験で共通の演習engine。<main data-code="ccao-f"> と ../data/<code>/ だけで動く。
   /claude-cert/<code>/ と /cert/<code>/ の両方がこのfileを読む。meta.floor は換算スコアの下限（省略時100） */
(function(){
  "use strict";
  var KEYS=["A","B","C","D","E"],ROOT=document.getElementById("main"),CODE=ROOT.dataset.code,BASE="../data/"+CODE+"/";
  // CCAO-Fは公開済みの学習履歴を引き継ぐため、最初のkey名を変えない
  var SET_KEY=CODE==="ccao-f"?"naojun_ccao_f_v1_1_set":"naojun_"+CODE.replace("-","_")+"_v1_set";
  var STATE_SUFFIX=CODE==="ccao-f"?"_v3":"_v1";
  var FLOOR=100,META=null,SETS=[],DOMAINS={},DRAW=0,TOTAL=0,EXAM_ITEMS=0,UNIT="ケース";
  var setNo=1,CASES=[],BANK=[],QS=[],state=null,cache={},timerId=null,lastTick=0,view="workspace",modalCallback=null;
  var trail=null; // 不正解だけを見直す間の {list:問の位置, domain:分野}。通常はnull
  var frozen=false;
  var previewExam=false; // 問へのリンクから保存中の模試を変更せずに試す一時練習
  var setLoadGeneration=0,setLoading=false,pendingQuestion=0;
  var premiseOpen=window.innerWidth>=960;

  function $(id){return document.getElementById(id);}
  function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function show(node,on){node.classList.toggle("hidden",!on);}
  function read(key){try{return window.localStorage.getItem(key);}catch(e){return null;}}
  function write(key,value){if(frozen||previewExam)return;try{window.localStorage.setItem(key,value);}catch(e){}}
  function storageKey(n){return SET_KEY+n+STATE_SUFFIX;}
  function setLabel(){return SETS.length>1?"第"+setNo+"回":"この問題集";}

  function blank(mode){return{mode:mode||"practice",examSubmitted:false,currentIndex:0,selections:{},committed:{},flags:{},strikes:{},remainingSec:META.minutes*60};}
  function loadState(n){
    var s=blank();
    try{var saved=JSON.parse(read(storageKey(n)));if(saved&&typeof saved==="object")s=Object.assign(s,saved);}catch(e){}
    ["selections","committed","flags","strikes"].forEach(function(k){if(!s[k]||typeof s[k]!=="object")s[k]={};});
    return s;
  }
  /* 引き継ぎなどで、この問に無い選択肢が入っていたら落とす */
  function fit(){
    BANK.forEach(function(q){["selections","strikes"].forEach(function(k){
      if(state[k][q.id])state[k][q.id]=[].concat(state[k][q.id]).filter(function(i){return i>=0&&i<q.options.length;});
    });});
  }
  function persist(){write(storageKey(setNo),JSON.stringify(state));}
  function save(){persist();renderTabs();}

  /* 模試でシナリオを抽選する試験では、選ばれた分だけを出題する。抽選結果はstateに残す */
  function drawCases(){
    var ids=CASES.map(function(c){return c.id;});
    for(var i=ids.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=ids[i];ids[i]=ids[j];ids[j]=t;}
    return ids.slice(0,DRAW).sort(function(a,b){return a-b;});
  }
  function activate(){
    if(DRAW&&state.mode==="exam"){
      var valid=Array.isArray(state.draw)&&state.draw.length===DRAW&&state.draw.every(function(id){return CASES.some(function(c){return c.id===id;});});
      if(!valid){state.draw=drawCases();persist();}
      QS=BANK.filter(function(q){return state.draw.indexOf(q["case"])>=0;});
    }else QS=BANK;
    if(typeof state.currentIndex!=="number"||state.currentIndex<0||state.currentIndex>=QS.length)state.currentIndex=0;
  }
  function start(mode,keepFlags){
    stopTimer();trail=null;var flags=state.flags;state=blank(mode);if(keepFlags)state.flags=flags;
    activate();save();buildDomainFilter();switchView("workspace");renderAll();if(mode==="exam")startTimer();
  }

  function selected(q){return state.selections[q.id]||[];}
  function complete(q){return selected(q).length===q.answer.length;}
  function revealed(q){return state.mode==="exam"?state.examSubmitted:!!state.committed[q.id];}
  function correct(q){var s=selected(q);return s.length===q.answer.length&&q.answer.every(function(i){return s.indexOf(i)>=0;});}
  function letters(list){return list.slice().sort().map(function(i){return KEYS[i];}).join("・");}

  function openModal(title,msg,cb,risky){
    $("modalTitle").textContent=title;$("modalMsg").textContent=msg;modalCallback=cb;$("modal").showModal();
    // 記録が消える操作では、Enterの連打で進まないようキャンセルを先に選んでおく
    if(risky)$("modalCancel").focus();
  }
  function closeModal(){modalCallback=null;$("modal").close();}

  function stopTimer(){if(timerId!==null){clearInterval(timerId);timerId=null;}}
  function updateTimer(){
    var pill=$("timerPill"),on=state.mode==="exam";
    pill.classList.toggle("show",on);
    if(!on)return;
    pill.textContent=String(Math.floor(state.remainingSec/60)).padStart(2,"0")+":"+String(state.remainingSec%60).padStart(2,"0");
    pill.classList.toggle("urgent",state.remainingSec<=600);
  }
  function startTimer(){
    stopTimer();updateTimer();lastTick=Date.now();
    timerId=setInterval(function(){
      if(!state||state.mode!=="exam"||state.examSubmitted){stopTimer();return;}
      // 裏に回ったtabではintervalが間引かれるので、実際に経った秒数を引く
      var passed=Math.floor((Date.now()-lastTick)/1000);
      if(passed<1)return;
      lastTick+=passed*1000;state.remainingSec=Math.max(0,state.remainingSec-passed);updateTimer();persist();
      if(state.remainingSec===0)finishExam();
    },1000);
  }

  function renderTabs(){
    var box=$("setTabs");show(box,SETS.length>1);
    if(SETS.length<2)return;
    if(!box.children.length)SETS.forEach(function(n){
      var b=el("button","tb","第"+n+"回");b.type="button";b.dataset.set=n;b.appendChild(el("small"));
      b.addEventListener("click",function(){
        if(n===setNo&&(setLoading||previewExam))return;
        // 読込失敗後の同じ回の再選択でも、問へのリンクの意図を失わない。
        openSet(n,n===setNo?pendingQuestion:0);
      });box.appendChild(b);
    });
    Array.prototype.forEach.call(box.children,function(b){
      var n=+b.dataset.set,s=n===setNo&&state&&!previewExam?state:loadState(n);
      var count=Object.keys(s.selections).filter(function(k){return s.selections[k].length;}).length;
      b.setAttribute("aria-pressed",String(n===setNo));
      b.querySelector("small").textContent=count?count+"/"+(s.mode==="exam"?EXAM_ITEMS:TOTAL):"";
    });
  }

  function message(text){$("loadMsg").textContent=text;show($("loadMsg"),!!text);}
  function preparing(){
    message("");show($("tools"),false);show($("setTabs"),false);show($("workspaceView"),false);show($("preparing"),true);
  }
  function getJSON(path){
    // no-cache: 前回と同じなら304で済み、差し替えたdataはすぐ反映される
    return fetch(BASE+path,{cache:"no-cache"}).then(function(r){
      if(r.status===404){var e=new Error("missing");e.missing=true;throw e;}
      if(!r.ok)throw new Error(r.status);
      return r.json();
    });
  }
  function openSet(n,targetQ){
    var generation=++setLoadGeneration;
    stopTimer();setNo=n;state=null;trail=null;previewExam=false;setLoading=true;pendingQuestion=targetQ||0;
    if(!pendingQuestion)write(SET_KEY,String(n));renderTabs();
    $("btnModeExam").textContent="模試（"+META.minutes+"分）";
    message("問題を読み込んでいます。");show($("workspaceView"),false);show($("reviewView"),false);show($("resultsView"),false);show($("preparing"),false);show($("tools"),false);
    (cache[n]?Promise.resolve(cache[n]):getJSON("set"+n+".json")).then(function(data){
      if(generation!==setLoadGeneration)return;
      cache[n]=data;
      CASES=data.cases;BANK=data.questions;state=loadState(n);
      // 問へのリンクは模試再開の意思表示ではない。先に別の一時練習を作り、タイマーと保存を止める。
      previewExam=!!targetQ&&state.mode==="exam"&&!state.examSubmitted;
      if(previewExam)state=blank("practice");
      fit();activate();
      if(targetQ){
        for(var i=0;i<QS.length;i++){if(QS[i].id===targetQ){state.currentIndex=i;break;}}
      }
      message(previewExam?"保存中の模試は変更していません。リンク先を記録しない練習として表示しています。「模試を再開」で続きから再開できます。":"");show($("tools"),true);
      if(previewExam)$("btnModeExam").textContent="模試を再開";
      buildDomainFilter();switchView("workspace");renderAll();
      setLoading=false;pendingQuestion=0;
      if(state.mode==="exam"&&!state.examSubmitted)startTimer();
    }).catch(function(e){
      if(generation!==setLoadGeneration)return;
      setLoading=false;
      if(e.missing)preparing();
      else message("問題を読み込めませんでした。通信を確認して、ページを再読み込みしてください。");
    });
  }

  function domainName(d){var w=DOMAINS[d].weight;return d+" "+DOMAINS[d].name_ja+(w?"（"+w+"%）":"");}
  function onGauge(score){return Math.max(0,(score-FLOOR)/(1000-FLOOR)*100);}
  // meta.pass が null の試験は換算せず、正答率を meta.target（%）と比べる
  function buildDomainFilter(){
    var sel=$("reviewDomainFilter"),before=sel.value;sel.textContent="";
    var all=el("option",null,"すべての分野（"+QS.length+"問）");all.value="ALL";sel.appendChild(all);
    Object.keys(DOMAINS).forEach(function(d){
      var count=QS.filter(function(q){return q.domain===d;}).length;
      var o=el("option",null,d+" "+DOMAINS[d].name_ja+"（"+count+"問）");o.value=d;sel.appendChild(o);
    });
    if(DOMAINS[before])sel.value=before;
  }

  function switchView(next){
    if(!state)return;
    view=next;
    show($("workspaceView"),next==="workspace");show($("reviewView"),next==="review");show($("resultsView"),next==="results");
    $("btnReview").setAttribute("aria-pressed",String(next==="review"));
    $("btnResults").setAttribute("aria-pressed",String(next==="results"));
    if(next==="review")renderReview();
    if(next==="results")renderResults();
  }
  function goTo(index){
    var changed=QS[state.currentIndex]["case"]!==QS[index]["case"];
    state.currentIndex=index;save();switchView("workspace");renderAll();
    // 設定文が変わったときは、問題より先に新しい設定文を見せる（1列表示のとき）
    var target=changed&&window.innerWidth<960?$("caseBox"):$("questionCard");
    target.scrollIntoView({block:"start",behavior:"auto"});
  }
  /* 今の並び（通常は全問、見直し中は不正解だけ）での前後の問。無ければ-1 */
  function neighbor(step){
    if(!trail){var i=state.currentIndex+step;return i>=0&&i<QS.length?i:-1;}
    var at=trail.list.indexOf(state.currentIndex)+step;
    return at>=0&&at<trail.list.length?trail.list[at]:-1;
  }
  function move(step){var i=neighbor(step);if(i>=0)goTo(i);}
  function next(){
    if(neighbor(1)>=0)move(1);
    else if(state.mode==="exam"&&!state.examSubmitted)requestSubmit();
    else{switchView("results");window.scrollTo(0,0);}
  }

  function setMode(mode){
    if(!state||state.mode===mode)return;
    if(previewExam&&mode==="exam"){openSet(setNo);return;}
    var text=mode==="exam"
      ?setLabel()+"の解答をリセットして、模試（"+EXAM_ITEMS+"問・"+META.minutes+"分・一括採点）を始めます。"+(DRAW?"\n"+CASES.length+"つのシナリオから"+DRAW+"つを無作為に選びます。":"")
      :"練習モードに切り替えます。"+setLabel()+"の解答はリセットされます。";
    openModal("モード切替",text,function(){start(mode,true);},true);
  }
  function finishExam(){state.examSubmitted=true;stopTimer();save();renderAll();switchView("results");window.scrollTo(0,0);}
  function requestSubmit(){
    var open=QS.filter(function(q){return !complete(q);}).length;
    openModal("模試の提出・採点","未解答（2つ選択で1つだけの問題を含む）："+open+"問\n提出後は解答を変更できません。",finishExam);
  }
  function requestReset(){
    if(!state)return;
    var redraw=DRAW&&state.mode==="exam";
    openModal(redraw?"模試をやり直す":"リセット",setLabel()+"の解答・消去・ブックマーク・タイマーをリセットします。"+(redraw?"\nシナリオも選び直します。":""),function(){start(state.mode,false);},true);
  }

  function choose(q,idx){
    if(revealed(q))return;
    if((state.strikes[q.id]||[]).indexOf(idx)>=0)return;
    var s=selected(q).slice(),pos=s.indexOf(idx);
    if(q.answer.length===1){s=[idx];if(state.mode==="practice")state.committed[q.id]=true;}
    else if(pos>=0)s.splice(pos,1);
    else if(s.length<q.answer.length)s.push(idx);
    else return;
    state.selections[q.id]=s;save();renderAll();
  }
  function toggleStrike(q,idx){
    if(revealed(q))return;
    var list=(state.strikes[q.id]||[]).slice(),pos=list.indexOf(idx);
    if(pos>=0)list.splice(pos,1);
    else{list.push(idx);var s=selected(q).filter(function(i){return i!==idx;});state.selections[q.id]=s;if(!s.length)delete state.selections[q.id];}
    state.strikes[q.id]=list;save();renderAll();
    var b=$("optionsContainer").querySelectorAll(".strike")[idx];if(b)b.focus({preventScroll:true});
  }
  function toggleFlag(){var q=QS[state.currentIndex];state.flags[q.id]=!state.flags[q.id];save();renderAll();}
  function commit(){var q=QS[state.currentIndex];if(complete(q)){state.committed[q.id]=true;save();renderAll();}}

  function renderAll(){
    $("btnModePractice").setAttribute("aria-pressed",String(state.mode==="practice"));
    $("btnModeExam").setAttribute("aria-pressed",String(state.mode==="exam"));
    updateTimer();renderStats();renderCase();renderQuestion();
  }
  function renderStats(){
    var answered=0,flags=0,rev=0,ok=0;
    QS.forEach(function(q){
      if(complete(q))answered++;
      if(state.flags[q.id])flags++;
      if(revealed(q)){rev++;if(correct(q))ok++;}
    });
    $("statAnswered").textContent=answered+"/"+QS.length;
    $("statFlagged").textContent=String(flags);
    $("statAcc").textContent=rev?Math.round(ok/rev*100)+"%":"—";
  }
  function cell(q,index,from){
    var b=el("button","cell",String(index+1));b.type="button";
    var status="未解答";
    if(index===state.currentIndex){b.classList.add("current");b.setAttribute("aria-current","true");}
    if(revealed(q)){var ok=correct(q);b.classList.add(ok?"correct":"wrong");status=ok?"正解":"不正解";}
    else if(selected(q).length){b.classList.add("answered");status="選択済";}
    if(state.flags[q.id])b.classList.add("flagged");
    b.setAttribute("aria-label","問題"+(index+1)+"、"+status+(state.flags[q.id]?"、ブックマーク":""));
    b.addEventListener("click",function(){
      if(from!==undefined)trail=from;                             // 問題一覧から開いた
      else if(trail&&trail.list.indexOf(index)<0)trail=null;      // 設定文の番号から、並びの外へ移った
      goTo(index);
    });
    return b;
  }
  function renderPremise(){
    show($("premiseBody"),premiseOpen);
    $("btnTogglePremise").setAttribute("aria-expanded",String(premiseOpen));
    $("premiseToggleLabel").textContent=premiseOpen?"前提を閉じる ▲":"前提を開く ▼";
  }
  function renderCase(){
    var q=QS[state.currentIndex],c=CASES.filter(function(x){return x.id===q["case"];})[0];
    var order=[];QS.forEach(function(x){if(order.indexOf(x["case"])<0)order.push(x["case"]);});
    var inCase=QS.filter(function(x){return x["case"]===c.id;});
    $("caseBadge").textContent=UNIT+" "+(order.indexOf(c.id)+1)+"/"+order.length+"　"+(inCase.indexOf(q)+1)+"/"+inCase.length+"問目";
    $("caseTitle").textContent=c.title;$("caseRole").textContent=c.role;
    var ul=$("caseContextList");ul.textContent="";
    c.context.forEach(function(line){ul.appendChild(el("li",null,line));});
    var pills=$("caseQPills");pills.textContent="";
    inCase.forEach(function(x){pills.appendChild(cell(x,QS.indexOf(x)));});
    renderPremise();
  }
  /* 問題文。log・JSON・設定の行だけ等幅の枠に入れる。必ずtextContentで入れる */
  function renderText(box,text){
    box.textContent="";
    var lines=text.split("\n");
    function isCode(l){return /^\s*[{}\[\]"<$#]/.test(l)||/^\s{2,}\S/.test(l)||(/\S/.test(l)&&!/[\u3040-\u30ff\u4e00-\u9fff]/.test(l));}
    var i=0;
    while(i<lines.length){
      var code=lines.length>1&&isCode(lines[i]),part=[];
      while(i<lines.length&&(lines[i].trim()===""?part.length:(lines.length>1&&isCode(lines[i]))===code))part.push(lines[i++]);
      if(!part.length){i++;continue;}
      box.appendChild(el(code?"code":"span",null,part.join("\n").replace(/\s+$/,"")+(code||i>=lines.length?"":"\n")));
    }
  }
  function renderQuestion(){
    var q=QS[state.currentIndex],rev=revealed(q),sel=selected(q),strikes=state.strikes[q.id]||[],multi=q.answer.length>1;
    $("qNumTag").textContent=(SETS.length>1?"第"+setNo+"回　":"")+"問"+(state.currentIndex+1)+" / "+QS.length;
    $("qDomainTag").textContent=domainName(q.domain);
    $("qSkillTag").textContent=q.skill;
    $("btnFlag").textContent=state.flags[q.id]?"★ ブックマーク済":"☆ ブックマーク";
    $("btnFlag").setAttribute("aria-pressed",String(!!state.flags[q.id]));
    renderText($("qText"),q.q);
    show($("needTip"),multi);
    if(multi)$("needTip").textContent=q.answer.length+"つ選んでください（選択中 "+sel.length+"）。両方正しいときだけ正解です。";
    var box=$("optionsContainer");box.textContent="";
    q.options.forEach(function(text,idx){
      var row=el("div","row"),b=el("button","opt");b.type="button";
      var struck=strikes.indexOf(idx)>=0,picked=sel.indexOf(idx)>=0,isAnswer=q.answer.indexOf(idx)>=0,label="";
      if(struck)b.classList.add("struck");
      if(rev){
        if(isAnswer){b.classList.add("correct");label=picked?"正解・あなたの解答":"正解";}
        else if(picked){b.classList.add("wrong");label="あなたの解答";}
      }else if(picked)b.classList.add("selected");
      if(rev||struck)b.setAttribute("aria-disabled","true");
      b.setAttribute("aria-pressed",String(picked));
      b.appendChild(el("span","mark",KEYS[idx]));
      var t=el("span","txt",text);if(label)t.appendChild(el("em",null,label));b.appendChild(t);
      b.addEventListener("click",function(){choose(q,idx);var x=$("optionsContainer").querySelectorAll(".opt")[idx];if(x)x.focus({preventScroll:true});});
      row.appendChild(b);
      if(!rev){
        var x=el("button","strike","×");x.type="button";x.setAttribute("aria-label",KEYS[idx]+"を消去・戻す");x.setAttribute("aria-pressed",String(struck));
        x.addEventListener("click",function(){toggleStrike(q,idx);});row.appendChild(x);
      }
      box.appendChild(row);
    });
    $("btnPrev").disabled=neighbor(-1)<0;
    $("btnNext").textContent=neighbor(1)<0?"成績 →":"次へ →";
    show($("trailBar"),!!trail);
    if(trail)$("trailLabel").textContent="不正解のみ "+(trail.list.indexOf(state.currentIndex)+1)+"/"+trail.list.length+(trail.domain?"（"+trail.domain+"）":"");
    show($("btnCommit"),multi&&!rev&&state.mode==="practice");
    $("btnCommit").disabled=!complete(q);
    show($("btnExplain"),rev);
    show($("btnSubmitExam"),state.mode==="exam"&&!state.examSubmitted);
    renderExplanation(q,rev,sel);
  }
  function renderExplanation(q,rev,sel){
    var box=$("explanationBox");box.textContent="";box.className="exp hidden";
    if(!rev)return;
    var ok=correct(q);box.className="exp "+(ok?"ok":"ng");
    function head(t){box.appendChild(el("h3",null,t));}
    function note(i,label){
      var p=el("p");p.appendChild(el("b",null,KEYS[i]+(label?"（"+label+"）":"")+"："));
      p.appendChild(document.createTextNode(q.notes[i]));box.appendChild(p);
    }
    head((ok?"正解":"不正解")+"　正解は "+letters(q.answer)+"／あなたの解答は "+(sel.length?letters(sel):"なし"));
    var done=[],wrongPicks=sel.filter(function(i){return q.answer.indexOf(i)<0;});
    if(wrongPicks.length){head("選んだ答えが違う理由");wrongPicks.forEach(function(i){note(i);done.push(i);});}
    head("正解の根拠");box.appendChild(el("p",null,q.why));
    q.answer.forEach(function(i){note(i,"正解");done.push(i);});
    var tip=el("div","tip");tip.appendChild(el("b",null,"得点ポイント"));tip.appendChild(document.createTextNode(q.tip));box.appendChild(tip);
    if(typeof q.ref==="string"&&q.ref.indexOf("https://")===0){
      var p=el("p","ref"),a=el("a",null,"公式ドキュメントで確かめる（英語）↗");
      a.href=q.ref;a.target="_blank";a.rel="noopener noreferrer";p.appendChild(a);box.appendChild(p);
    }
    head("ほかの選択肢");
    q.options.forEach(function(_,i){if(done.indexOf(i)<0)note(i);});
  }

  function renderReview(){
    var d=$("reviewDomainFilter").value,f=$("reviewStatusFilter").value,box=$("fullPalette"),list=[];box.textContent="";
    QS.forEach(function(q,index){
      if(d!=="ALL"&&q.domain!==d)return;
      if(f==="FLAGGED"&&!state.flags[q.id])return;
      if(f==="UNANSWERED"&&complete(q))return;
      if(f==="WRONG"&&!(revealed(q)&&!correct(q)))return;
      list.push(index);
    });
    var from=f==="WRONG"?{list:list,domain:d==="ALL"?"":d}:null,shown=list.length;
    list.forEach(function(index){box.appendChild(cell(QS[index],index,from));});
    $("reviewCountLabel").textContent=(SETS.length>1?"第"+setNo+"回：":"")+"表示中 "+shown+" / "+QS.length+"問"+(shown?"":"。条件に合う問題はありません。");
  }
  function renderResults(){
    var rev=0,ok=0,by={},whole=state.mode==="exam"&&state.examSubmitted;
    Object.keys(DOMAINS).forEach(function(d){by[d]={total:0,rev:0,ok:0};});
    QS.forEach(function(q){
      by[q.domain].total++;
      if(revealed(q)){rev++;by[q.domain].rev++;if(correct(q)){ok++;by[q.domain].ok++;}}
    });
    $("resultsTitle").textContent=(SETS.length>1?"第"+setNo+"回の":"")+(state.mode==="exam"?"模試の成績":"練習の成績");
    var denom=whole?QS.length:rev,badge=$("passBadge"),scaled=0;badge.className="";
    if(denom){
      var ratio=ok/denom,pass;scaled=Math.round(FLOOR+(1000-FLOOR)*ratio);
      pass=META.pass?scaled>=META.pass:ratio*100>=META.target;
      $("scaledScoreVal").textContent=META.pass?scaled+" / 1000":Math.round(ratio*100)+"%";
      $("rawScoreVal").textContent="正答 "+ok+" / "+denom+"問（"+Math.round(ratio*100)+"%）";
      badge.className=pass?"pass":"fail";
      badge.textContent=(META.pass?(pass?"合格ラインの目安に届いています":"合格ラインの目安に届いていません"):(pass?"このサイトの目安に届いています":"このサイトの目安に届いていません"))+(whole||denom===QS.length?"":"（採点した問題のみ）");
    }else{
      $("scaledScoreVal").textContent="—";
      $("rawScoreVal").textContent=state.mode==="exam"?"模試は提出すると採点されます。":"まだ採点した問題がありません。";badge.textContent="";
    }
    $("gaugeFill").style.width=(denom?onGauge(scaled):0)+"%";
    show($("btnRetake"),whole);show($("btnReviewWrong"),rev>ok);
    var drawn=$("drawnCases"),names=DRAW&&state.mode==="exam"?CASES.filter(function(c){return state.draw.indexOf(c.id)>=0;}).map(function(c){return c.title;}):[];
    show(drawn,names.length>0);drawn.textContent="出題されたシナリオ："+names.join("／");
    var box=$("domainBreakdown");box.textContent="";
    Object.keys(DOMAINS).forEach(function(d){
      var x=by[d],n=whole?x.total:x.rev,pct=n?Math.round(x.ok/n*100):0;
      var row=el("div","dom"),top=el("div"),right=el("span",null,n?x.ok+"/"+n+"（"+pct+"%）":"未採点");
      if(n&&pct<80)right.appendChild(el("span","again","　復習"));
      top.appendChild(el("span",null,domainName(d)));top.appendChild(right);
      var track=el("div","t"),fill=el("i");fill.style.width=pct+"%";
      track.appendChild(fill);row.appendChild(top);row.appendChild(track);box.appendChild(row);
    });
  }

  function on(id,fn){$(id).addEventListener("click",fn);}
  on("btnModePractice",function(){setMode("practice");});
  on("btnModeExam",function(){setMode("exam");});
  on("btnReview",function(){switchView(view==="review"?"workspace":"review");});
  on("btnResults",function(){switchView(view==="results"?"workspace":"results");});
  on("btnReset",requestReset);on("btnRetake",requestReset);
  on("btnTogglePremise",function(){premiseOpen=!premiseOpen;renderPremise();});
  on("btnFlag",toggleFlag);
  on("btnPrev",function(){move(-1);});on("btnNext",next);
  on("btnTrailEnd",function(){trail=null;renderQuestion();$("btnNext").focus({preventScroll:true});});
  on("btnExplain",function(){$("explanationBox").scrollIntoView({block:"start"});});
  on("btnCommit",commit);on("btnSubmitExam",requestSubmit);
  on("btnBackFromReview",function(){switchView("workspace");});on("btnBackFromResults",function(){switchView("workspace");});
  on("btnShareResult",function(){
    if(!META)return;
    var btn=$("btnShareResult"),score=$("scaledScoreVal").textContent||"—",raw=$("rawScoreVal").textContent||"";
    var url="https://naojun.jp/claude-cert/"+CODE+"/?utm_source=share&utm_medium=earned&utm_campaign=claude-cert-share-202612";
    // /cert/ の試験は、頁の側で自分のURLと計測名を指定する
    if(ROOT.dataset.shareUrl)url=ROOT.dataset.shareUrl+"?utm_source=share&utm_medium=earned&utm_campaign="+ROOT.dataset.campaign;
    var text=META.code+" 非公式練習問題（"+(ROOT.dataset.shareName||"Claude認定試験 対策室")+"）目安スコア "+score+(raw?"｜"+raw:"")+"\n"+url;
    if(navigator.share){navigator.share({title:META.code+" 練習問題結果",text:text,url:url}).catch(function(){});return;}
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){
        btn.textContent="結果をコピーしました";
        setTimeout(function(){btn.textContent="結果をコピーして共有";},2400);
      }).catch(function(){window.prompt("この結果を共有できます",text);});
    }else{window.prompt("この結果を共有できます",text);}
  });
  on("btnReviewWrong",function(){$("reviewDomainFilter").value="ALL";$("reviewStatusFilter").value="WRONG";switchView("review");});
  $("reviewDomainFilter").addEventListener("change",renderReview);
  $("reviewStatusFilter").addEventListener("change",renderReview);
  on("modalCancel",closeModal);
  on("modalOk",function(){var cb=modalCallback;closeModal();if(cb)cb();});
  document.addEventListener("keydown",function(e){
    if(!state||view!=="workspace"||document.querySelector("dialog[open]")||e.ctrlKey||e.metaKey||e.altKey)return;
    if(["SELECT","INPUT","TEXTAREA"].indexOf(e.target.tagName)>=0)return;
    var q=QS[state.currentIndex],k=e.key.toUpperCase();
    var map={"1":0,"2":1,"3":2,"4":3,"5":4,A:0,B:1,C:2,D:3,E:4};
    if(map[k]!==undefined){if(map[k]<q.options.length)choose(q,map[k]);}
    else if(e.key==="ArrowLeft")move(-1);
    else if(e.key==="ArrowRight")move(1);
    else if(k==="F")toggleFlag();
  });

  // 引き継いだ記録で読み直す直前。以後は何も保存しない
  window.addEventListener("claude-cert-import",function(){stopTimer();frozen=true;});

  getJSON("meta.json").then(function(meta){
    META=meta;SETS=meta.sets||[1];DRAW=meta.mode==="scenario-draw"?meta.draw:0;
    meta.domains.forEach(function(d){DOMAINS[d.id]=d;TOTAL+=d.count;});
    EXAM_ITEMS=DRAW?DRAW*meta.perCase:TOTAL;
    if(DRAW)UNIT="シナリオ";
    $("btnModeExam").textContent="模試（"+meta.minutes+"分）";
    if(typeof meta.floor==="number")FLOOR=meta.floor;
    var line=meta.pass?onGauge(meta.pass):meta.target;$("gaugeLine").style.left=$("gaugeLabel").style.left=line+"%";
    $("gaugeLabel").textContent=meta.pass?"合格ライン "+meta.pass:"目安 "+meta.target+"%";
    var params=typeof URLSearchParams==="function"?new URLSearchParams(window.location.search):null;
    var reqSet=params?Number(params.get("set")):NaN,reqQ=params?Number(params.get("q")):NaN;
    var hasReqSet=Number.isInteger(reqSet)&&SETS.indexOf(reqSet)>=0;
    var targetQ=Number.isInteger(reqQ)&&reqQ>0?reqQ:0;
    var last=+read(SET_KEY);
    openSet(hasReqSet?reqSet:(SETS.indexOf(last)>=0?last:SETS[0]),targetQ);
  }).catch(function(e){
    if(e.missing)preparing();
    else message("問題を読み込めませんでした。通信を確認して、ページを再読み込みしてください。");
  });
})();

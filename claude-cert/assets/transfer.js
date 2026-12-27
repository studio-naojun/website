/* Claude認定試験 対策室 — 学習記録の引き継ぎURL。serverには送らず、圧縮した記録をURLの#以降に入れる */
(function(){
  "use strict";
  // 試験ごとの回・問題数などの上限。build_claude_cert.py が meta.json から書き込む
  var EXAMS=JSON.parse(document.currentScript.dataset.exams);
  var ABC="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  var HOURS=24,MAX_URL=20000,MAX_JSON=100000;
  var BROKEN="URLが壊れているか、途中で切れています。もう一度、URL全体をコピーして開いてください。";
  var OLD="このブラウザは引き継ぎに対応していません。新しい版に更新してください（iPhoneはiOS 16.4以降）。";
  var channel=null;

  function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function fail(text){var e=new Error(text);e.shown=true;return e;}
  function whole(v,min,max){return typeof v==="number"&&isFinite(v)&&Math.floor(v)===v&&v>=min&&v<=max;}
  function read(key){try{return window.localStorage.getItem(key);}catch(e){return null;}}
  // practice.js の SET_KEY / storageKey と同じ名前。CCAO-Fだけ形が違う
  function setKey(code){return code==="ccao-f"?"naojun_ccao_f_v1_1_set":"naojun_"+code.replace("-","_")+"_v1_set";}
  function stateKey(code,n){return setKey(code)+n+(code==="ccao-f"?"_v3":"_v1");}
  function supported(){return typeof CompressionStream==="function"&&typeof DecompressionStream==="function";}

  /* 1問を2文字にする。1文字目＝選んだ答え5bit＋確定、2文字目＝消去した選択肢5bit＋ブックマーク */
  function mask(list){
    return Array.isArray(list)?list.reduce(function(m,i){return whole(i,0,4)?m|1<<i:m;},0):0;
  }
  function bits(m){return [0,1,2,3,4].filter(function(i){return m&1<<i;});}
  function pack(code,n,s){
    var x=EXAMS[code],picks="",marks="";
    if(!s||typeof s!=="object")return null;
    var sel=s.selections||{},done=s.committed||{},cut=s.strikes||{},flag=s.flags||{};
    for(var id=1;id<=x.items;id++){
      picks+=ABC[mask(sel[id])|(done[id]?32:0)];marks+=ABC[mask(cut[id])|(flag[id]?32:0)];
    }
    var exam=s.mode==="exam";
    var row=[code,n,exam?(s.examSubmitted?2:1):0,whole(s.currentIndex,0,x.items-1)?s.currentIndex:0,
      whole(s.remainingSec,0,x.sec)?s.remainingSec:x.sec,picks.replace(/A+$/,""),marks.replace(/A+$/,""),exam&&x.draw?s.draw:0];
    return (row[2]||row[5]||row[6])&&unpack(row)?row:null;
  }
  /* 信用できない1回分を検証し、必要な項目だけで組み直す。1つでも合わなければnull */
  function unpack(row){
    if(!Array.isArray(row)||row.length!==8||typeof row[0]!=="string"||!Object.prototype.hasOwnProperty.call(EXAMS,row[0]))return null;
    var x=EXAMS[row[0]],draw=row[7];
    if(x.sets.indexOf(row[1])<0||!whole(row[2],0,2)||!whole(row[3],0,x.items-1)||!whole(row[4],0,x.sec))return null;
    if(![row[5],row[6]].every(function(t){return typeof t==="string"&&t.length<=x.items&&/^[\w-]*$/.test(t);}))return null;
    if(row[2]&&x.draw){
      if(!Array.isArray(draw)||draw.length!==x.draw||!draw.every(function(id,i){return whole(id,1,x.cases)&&draw.indexOf(id)===i;}))return null;
    }else if(draw!==0)return null;
    var s={mode:row[2]?"exam":"practice",examSubmitted:row[2]===2,currentIndex:row[3],selections:{},committed:{},flags:{},strikes:{},remainingSec:row[4]},count=0;
    for(var i=0;i<x.items;i++){
      var a=ABC.indexOf(row[5][i]||"A"),b=ABC.indexOf(row[6][i]||"A"),id=i+1,picked=a&31,cut=b&31&~picked;
      if(picked){s.selections[id]=bits(picked);count++;}
      if(a&32)s.committed[id]=true;
      if(cut)s.strikes[id]=bits(cut);
      if(b&32)s.flags[id]=true;
    }
    if(row[2]&&x.draw)s.draw=draw.slice();
    return{code:row[0],n:row[1],state:s,count:count};
  }
  function saved(code,n){try{return pack(code,n,JSON.parse(read(stateKey(code,n))));}catch(e){return null;}}
  function collect(){
    var rows=[];
    Object.keys(EXAMS).forEach(function(code){EXAMS[code].sets.forEach(function(n){var r=saved(code,n);if(r)rows.push(r);});});
    return rows;
  }

  /* deflate(zlib形式)は末尾に検査値があり、文字が欠けたり変わったりしたURLを見分けられる */
  function pump(stream,bytes,limit){
    var w=stream.writable.getWriter(),r=stream.readable.getReader(),parts=[],size=0;
    w.write(bytes).catch(function(){});w.close().catch(function(){});
    return r.read().then(function next(got){
      if(got.done){
        var out=new Uint8Array(size),at=0;
        parts.forEach(function(p){out.set(p,at);at+=p.length;});return out;
      }
      size+=got.value.length;
      if(size>limit){r.cancel().catch(function(){});throw new Error("too large");}
      parts.push(got.value);return r.read().then(next);
    });
  }
  function encode(data){
    return pump(new CompressionStream("deflate"),new TextEncoder().encode(JSON.stringify(data)),MAX_JSON).then(function(bytes){
      var s="";bytes.forEach(function(b){s+=String.fromCharCode(b);});
      // 先頭の1は形式の版。末尾のzは、appが末尾の記号をリンクから外すのを防ぐ
      return "1"+btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")+"z";
    });
  }
  function decode(text){
    if(!supported())return Promise.reject(fail(OLD));
    if(text.length>MAX_URL||!/^1[\w-]+z$/.test(text))return Promise.reject(fail(BROKEN));
    return Promise.resolve().then(function(){
      var raw=atob(text.slice(1,-1).replace(/-/g,"+").replace(/_/g,"/")),bytes=new Uint8Array(raw.length);
      for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      return pump(new DecompressionStream("deflate"),bytes,MAX_JSON);
    }).then(function(bytes){return JSON.parse(new TextDecoder().decode(bytes));}).catch(function(){throw fail(BROKEN);}).then(function(data){
      // data = [発行時刻(分), [1回分…], {試験: 最後に開いていた回}]
      if(!Array.isArray(data)||data.length!==3||!whole(data[0],1,1e9)||!Array.isArray(data[1])||!data[1].length||!data[2]||typeof data[2]!=="object")throw fail(BROKEN);
      var age=Date.now()/60000-data[0];
      if(age>HOURS*60)throw fail("このURLは期限切れです（発行から"+HOURS+"時間）。元のブラウザで、もう一度発行してください。");
      if(age<-60)throw fail("発行時刻が未来になっています。両方の端末の時計を確かめてください。");
      var seen={},rounds=data[1].map(function(row){
        var r=unpack(row),key=r&&stateKey(r.code,r.n);
        if(!r||seen[key])throw fail(BROKEN);
        seen[key]=true;return r;
      }),last={};
      Object.keys(EXAMS).forEach(function(code){
        var n=Object.prototype.hasOwnProperty.call(data[2],code)?data[2][code]:0;
        if(EXAMS[code].sets.indexOf(n)>=0&&rounds.some(function(r){return r.code===code;}))last[code]=n;
      });
      return{at:data[0]*60000,rounds:rounds,last:last};
    });
  }

  function clock(ms){
    var d=new Date(ms);
    return d.getMonth()+1+"月"+d.getDate()+"日 "+d.getHours()+":"+String(d.getMinutes()).padStart(2,"0");
  }
  function roundList(rounds,label){
    var ul=el("ul","dlg__list");
    Object.keys(EXAMS).forEach(function(code){
      var mine=rounds.filter(function(r){return r.code===code;});
      if(!mine.length)return;
      var li=el("li");li.appendChild(el("b",null,code.toUpperCase()));
      li.appendChild(document.createTextNode(mine.map(label).join("、")));ul.appendChild(li);
    });
    return ul;
  }
  function round(r){return "第"+r.n+"回 "+r.count+"問"+(r.state.mode==="exam"?"（模試）":"");}

  /* dialogは開くたびに作り、閉じたら捨てる */
  function dialog(title){
    var old=document.getElementById("transferDialog");if(old){old.close();old.remove();}
    var d=el("dialog","dlg"),h=el("h2",null,title);
    d.id="transferDialog";h.id="transferTitle";h.tabIndex=-1;d.setAttribute("aria-labelledby",h.id);d.appendChild(h);
    d.addEventListener("close",function(){d.remove();});
    d.finish=function(buttons,focus){
      var bar=el("div","bar");buttons.forEach(function(b){bar.appendChild(b);});d.appendChild(bar);
      document.body.appendChild(d);d.showModal();(focus||h).focus();d.scrollTop=0;
    };
    return d;
  }
  function button(text,main,fn){var b=el("button","btn"+(main?" btn--main":""),text);b.type="button";b.addEventListener("click",fn);return b;}
  function notice(title,text){
    var d=dialog(title);d.appendChild(el("p",null,text));
    d.finish([button("閉じる",false,function(){d.close();})]);
  }

  function issue(){
    if(!supported()){notice("記録の引き継ぎ",OLD);return;}
    var rows=collect(),now=Date.now(),last={};
    if(!rows.length){notice("記録の引き継ぎ","このブラウザには、引き継ぐ記録がまだありません。");return;}
    rows.forEach(function(r){last[r[0]]=+read(setKey(r[0]))||r[1];});
    encode([Math.floor(now/60000),rows,last]).then(function(code){
      var url=location.origin+location.pathname+"#t="+code,d=dialog("記録の引き継ぎ");
      d.appendChild(el("p",null,"このURLを別のブラウザで開くと、このブラウザの学習記録を読み込めます。"));
      var box=el("textarea","dlg__url");box.readOnly=true;box.rows=3;box.value=url;box.setAttribute("aria-label","引き継ぎURL");
      box.addEventListener("focus",function(){box.select();});d.appendChild(box);
      d.appendChild(el("p","note","期限は"+clock(now+HOURS*3600000)+"（発行から"+HOURS+"時間）。期限はブラウザの時計で見るだけで、安全対策ではありません。URLを知っている人は誰でも記録を読めます。"));d.appendChild(roundList(rows.map(unpack),round));
      var said=el("p","dlg__said");said.setAttribute("role","status");
      function done(ok){said.textContent=ok?"コピーしました。":"コピーできませんでした。URLの欄を長押しして、すべて選んでコピーしてください。";}
      function byHand(){box.focus();box.setSelectionRange(0,url.length);var ok=false;try{ok=document.execCommand("copy");}catch(e){}done(ok);}
      // Safariは押した直後のcopyしか許さないので、URLは先に作り終えておく
      var copy=button("URLをコピー",true,function(){
        if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(function(){done(true);},byHand);
        else byHand();
      }),list=[copy];
      if(navigator.share)list.push(button("共有",false,function(){navigator.share({title:"Claude認定試験 対策室の学習記録",url:url}).catch(function(){});}));
      list.push(button("閉じる",false,function(){d.close();}));
      d.finish([said].concat(list));
    }).catch(function(){notice("記録の引き継ぎ","URLを作れませんでした。ページを再読み込みして、もう一度試してください。");});
  }

  function store(data){
    var items=data.rounds.map(function(r){return[stateKey(r.code,r.n),JSON.stringify(r.state)];}),before=[];
    Object.keys(data.last).forEach(function(code){items.push([setKey(code),String(data.last[code])]);});
    try{
      items.forEach(function(x){before.push([x[0],window.localStorage.getItem(x[0])]);window.localStorage.setItem(x[0],x[1]);});
      return true;
    }catch(e){
      before.forEach(function(x){try{if(x[1]===null)window.localStorage.removeItem(x[0]);else window.localStorage.setItem(x[0],x[1]);}catch(e2){}});
      return false;
    }
  }
  // 開いている演習が古い記録を書き戻さないよう、practice.jsの保存を止めてから読み直す
  function reload(){window.dispatchEvent(new Event("claude-cert-import"));location.reload();}
  function receive(data){
    var d=dialog("記録を読み込みますか"),over=0,list;
    d.appendChild(el("p",null,clock(data.at)+"に発行された記録です。"));
    list=roundList(data.rounds,function(r){var hit=!!saved(r.code,r.n);if(hit)over++;return round(r)+(hit?"【上書き】":"");});
    d.appendChild(el("p",null,over?"【上書き】の回は、このブラウザの今の記録が消え、元に戻せません。ほかの回はそのまま残ります。":"このブラウザに今ある記録は消えません。"));d.appendChild(list);
    var cancel=button("キャンセル",false,function(){d.close();});
    d.finish([button("読み込む",true,function(){
      d.close();
      if(!store(data)){notice("読み込めませんでした","このブラウザに記録を保存できません。プライベートブラウズや空き容量を確かめてください。記録は変えていません。");return;}
      if(channel)channel.postMessage("import");
      reload();
    }),cancel],cancel);
  }
  function check(){
    var m=/^#t=(.*)$/.exec(location.hash);
    if(!m)return;
    history.replaceState(history.state,"",location.pathname+location.search);
    decode(m[1]).then(receive).catch(function(e){notice("読み込めませんでした",e&&e.shown?e.message:BROKEN);});
  }

  try{channel=new BroadcastChannel("naojun-claude-cert");channel.onmessage=reload;}catch(e){}
  Array.prototype.forEach.call(document.querySelectorAll("[data-transfer]"),function(b){b.hidden=false;b.addEventListener("click",issue);});
  window.addEventListener("hashchange",check);
  check();
})();

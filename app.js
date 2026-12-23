/* ===== 여기만 고치면 제한시간, 문장을 바꿀 수 있어요 ===== */
const LIMIT = 15; // 제한시간(초)
const SETS = [
 ["Peter packed pink pens for Paul's party.","Betty bought big blue bags before breakfast.","Both brought back better black backpacks."],
 ["She sells six shiny shells by the shore.","Sam saw Sheila's small sushi shop.","Surely Sheila should sell Sam some sushi."],
 ["Larry rarely loses really large rulers.","Lily's little red lorry rolled left along the long road.","Rory really loves Lily's little yellow lorry."],
 ["Three thin thieves thought about Thursday.","They threw thirty-three things through the theater.","Then the three thieves thanked their thoughtful father."],
 ["Six slick swans swiftly swam south.","Fresh fried fish fills five flat flasks.","Which Swiss witch switched the six Swiss wristwatches?"]
];
/* ======================================================== */
const $=id=>document.getElementById(id), m=$("m"), KEY="the-eyes-rank";
let offline="",progress="",state="home",cur=-1,tick=0,ranks=[],ac,model=null,loadErr="",mic=null,round=null,busy=false;
try{ranks=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(ranks))}catch(e){}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ---- 채점 ---- */
// 소리가 같은 단어는 같은 단어로 봄
const SAME={which:"witch",through:"threw",their:"there",sheila:"sheilas",lily:"lilys",paul:"pauls"};
const norm=w=>{w=w.toLowerCase().replace(/[^a-z]/g,"");return SAME[w]||w};
const split=s=>s.split(/[\s-]+/).filter(Boolean);
const heardWords=t=>t.replace(/wrist watches/g,"wristwatches").replace(/\[unk\]/g," ").split(/\s+/).map(norm).filter(Boolean);
const SMALL=new Set(["the","they","by","for"]);
// 끝소리(-s, -ed)만 다른 건 인정함. sells와 shells처럼 다른 단어로 바꾼 건 인정하지 않음
const stem=w=>w.length>4?w.replace(/(ed|es|s)$/,""):w;
const same=(a,h)=>stem(a)===stem(h);
function grade(target,heard){ // 순서대로 맞은 단어 찾기 (LCS)
 const a=target.map(norm),n=a.length,k=heard.length,d=Array.from({length:n+1},()=>new Uint16Array(k+1));
 for(let i=n-1;i>=0;i--)for(let j=k-1;j>=0;j--)d[i][j]=same(a[i],heard[j])?d[i+1][j+1]+1:Math.max(d[i+1][j],d[i][j+1]);
 const hit=Array(n).fill(false);for(let i=0,j=0;i<n&&j<k;)if(same(a[i],heard[j])&&d[i][j]===d[i+1][j+1]+1){hit[i]=true;i++;j++}else if(d[i+1][j]>=d[i][j+1])i++;else j++;
 // 약하게 발음되는 짧은 단어는 앞뒤가 맞으면 인정
 return hit.map((h,i)=>h||(SMALL.has(a[i])&&(i===0||hit[i-1])&&i<n-1&&hit[i+1]));
}
const TARGETS=SETS.map(x=>x.flatMap(split));
// 다섯 문제를 모두 같은 기준으로 채점해서 가장 많이 맞은 문제를 고름
function judge(heard){return TARGETS.map((t,i)=>{const hit=grade(t,heard),c=hit.filter(Boolean).length;return{i,hit,c,p:c/t.length}}).reduce((a,b)=>b.p>a.p?b:a)}
// 점수도 조금 후하게: 절반 맞으면 약 62점, 70% 맞으면 약 78점, 다 맞으면 100점. 28%보다 적게 맞으면 딴말로 보고 0점
// 딴말 거르기: 들은 말의 30% 이상이 문장과 맞거나, 문장처럼 이어서 맞은 곳이 6군데 이상이어야 점수를 줌
const points=(b,heard)=>{const run=b.hit.filter((v,i)=>v&&b.hit[i+1]).length;return b.p<.28||(b.c/heard<.3&&run<6)?0:Math.round(Math.pow(b.p,.7)*100)};
// 다섯 문제의 문장과 단어를 함께 알려줘서, 한국식 발음도 가장 가까운 단어로 알아듣게 함
const CLEAN=SETS.flat().map(x=>x.toLowerCase().replace(/-/g," ").replace(/[^a-z' ]/g,""));
const GRAMMAR=JSON.stringify([...CLEAN,...new Set(CLEAN.join(" ").split(" ").concat("wrist","watches","sheila","lily"))]);

/* ---- 화면 ---- */
function beep(f,d=.15){try{if(!ac)return;
 const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.setValueAtTime(.25,ac.currentTime);
 g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}
const MIC='<svg viewBox="0 0 100 100"><rect x="36" y="12" width="28" height="46" rx="14" fill="#f0428f" stroke="#18205c" stroke-width="5"/><path d="M24 44v4a26 26 0 0 0 52 0v-4M50 74v14M34 88h32" fill="none" stroke="#18205c" stroke-width="6" stroke-linecap="round"/></svg>';
// 위 칸(제목, 내용, 사진)과 아래 칸(제목, 내용)
function view(s,o){clearInterval(tick);state=s;document.body.dataset.s=s;
 $("t1").textContent=o.t1;$("c1").innerHTML=o.c1;$("ph").innerHTML=o.ph;$("t2").textContent=o.t2;$("c2").innerHTML=o.c2;$("f").textContent=o.f||""}
const text=hit=>{let i=0;return `<div class="text">${SETS[cur].map(x=>`<p>${x.replace(/[^\s-]+/g,w=>`<span class="${hit[i++]?"hit":"miss"}">${w}</span>`)}</p>`).join("")}</div>`};
function on(id,fn){$(id).onclick=fn}
function drop(){if(round){round.dead=true;try{round.rec.remove()}catch(e){}round=null}}
function home(){
 drop();busy=false;
 view("home",{t1:"종이를 뽑고 읽어 보세요!",c1:`<p class="sub">시간은 딱 ${LIMIT}초! 컴퓨터가 듣고 점수를 매겨요.</p><button class="big pink" id="go">시작</button><p class="note" id="load" role="status"></p>`,ph:MIC,
 t2:"순위 TOP 10",c2:`<ol id="rank"></ol><p id="none" class="sub">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</p><button id="clear">기록 지우기</button>`,f:offline});
 ranks.slice(0,10).forEach((r,i)=>{const li=document.createElement("li"),n=document.createElement("span"),p=document.createElement("b");n.textContent=`${i+1}. ${r.n}`;p.textContent=r.p+"점";li.append(n,p);$("rank").append(li)});
 $("none").hidden=ranks.length>0;$("clear").hidden=!ranks.length;
 on("go",start);on("clear",()=>{if(confirm("기록을 모두 지울까요?")){ranks=[];save();home()}});loadMsg();
}
function loadMsg(){if(state!=="home")return;$("go").disabled=!model;$("load").textContent=model?"":loadErr||progress||"음성 인식 준비 중이에요. 잠깐만 기다려 주세요..."}
// 마이크 소리(44.1k/48k)를 음성 인식용 16k로 바꿈. 고음을 먼저 걸러서 소리가 깨지지 않게 함
function resampler(rate){
 const N=64,step=rate/16000,fc=7200/rate,h=Array.from({length:N},(_,i)=>{const x=i-(N-1)/2;return 2*fc*(x?Math.sin(2*Math.PI*fc*x)/(2*Math.PI*fc*x):1)*(.54-.46*Math.cos(2*Math.PI*i/(N-1)))});
 let tail=new Float32Array(N),pos=0;
 const at=(b,k)=>{let v=0;for(let i=0;i<N;i++)v+=h[i]*b[k+i];return v};
 return d=>{const b=new Float32Array(tail.length+d.length);b.set(tail);b.set(d,tail.length);const out=[];
  while(pos+N+1<b.length){const k=Math.floor(pos),f=pos-k;out.push(at(b,k)*(1-f)+at(b,k+1)*f);pos+=step}
  const cut=Math.min(b.length,Math.floor(pos));tail=b.slice(cut);pos-=cut;return new Float32Array(out)};
}
function closeMic(){if(mic){mic.stream.getTracks().forEach(t=>t.stop());mic.src.disconnect();mic.p.disconnect();mic=null}}
async function openMic(){
 const t=mic&&mic.stream.getAudioTracks()[0];
 if(t&&t.readyState==="live"&&!t.muted&&ac.state==="running")return;
 closeMic();
 try{if(navigator.audioSession)navigator.audioSession.type="play-and-record"}catch(e){}
 // 아이패드에서는 기본 마이크 설정이 목소리를 가장 크게 잡음
 const stream=await navigator.mediaDevices.getUserMedia({audio:true});
 // 소리 장치는 마이크를 켠 다음에 새로 만들어야 아이패드에서 소리가 제대로 들어옴
 const old=ac;ac=new AudioContext();if(old)old.close().catch(()=>{});
 const src=ac.createMediaStreamSource(stream),p=ac.createScriptProcessor(4096,1,1),conv=resampler(ac.sampleRate);
 mic={stream,src,p,frames:0};const me=mic;
 p.onaudioprocess=e=>{me.frames++;const d=conv(e.inputBuffer.getChannelData(0)),r=round;if(!r||!r.listen||!d.length)return;let s=0;for(const x of d)s+=x*x;
  const v=Math.sqrt(s/d.length);r.peak=Math.max(r.peak,v);if($("lv"))$("lv").style.width=Math.min(100,v*500)+"%";
  // 작은 목소리는 키워서 들음
  r.level=Math.max(v,(r.level||.02)*.97);const g=Math.min(12,Math.max(1,.08/r.level));if(g>1)for(let i=0;i<d.length;i++)d[i]=Math.max(-1,Math.min(1,d[i]*g));
  r.sent++;r.rec.acceptWaveformFloat(d,16000)};
 src.connect(p);p.connect(ac.destination);
 for(let i=0;i<30&&!me.frames;i++){ac.resume().catch(()=>{});await wait(100)}
 if(!me.frames){closeMic();const e=new Error("audio");e.name="소리 장치가 안 켜짐";throw e}
}
async function start(){
 if(busy||!model)return;busy=true;$("load").textContent="마이크를 켜는 중이에요. 허용을 눌러 주세요.";
 try{await openMic()}catch(e){busy=false;if(state==="home")$("load").textContent=e.name==="NotAllowedError"?"마이크가 막혀 있어요. 앱을 껐다 켠 뒤 허용을 누르거나, 아이패드 설정에서 마이크를 허용해 주세요.":e.name==="NotFoundError"?"연결된 마이크가 없어요. 마이크를 확인하고 다시 눌러 주세요.":"마이크를 켜지 못했어요. 시작을 한 번 더 눌러 주세요. ("+e.name+")";return}
 if(state!=="home")return;
 let n=3;view("count",{t1:"준비하세요!",c1:`<div id="time">3</div>`,ph:MIC,t2:"읽는 방법",c2:`<p class="sub">종이에 적힌 세 문장을 처음부터 끝까지 또박또박 읽어 주세요.</p>`});beep(440);
 const r=round={rec:new model.KaldiRecognizer(16000,GRAMMAR),done:"",part:"",sent:0,got:0,peak:0,listen:false,dead:false,fin:null};
 r.rec.on("result",e=>{r.got++;r.done+=" "+(e.result.text||"");r.part="";heard(r)});
 r.rec.on("partialresult",e=>{r.got++;r.part=e.result.partial||"";heard(r)});
 tick=setInterval(()=>{if(--n){$("time").textContent=n;beep(440)}else{beep(880,.2);run(r)}},1000);
}
function heard(r){if(r.dead)return;
 if(r.fin&&r.got>r.sent)return r.fin();
 if(state==="run")$("cnt").textContent=heardWords(r.done+" "+r.part).length;
}
function run(r){
 view("run",{t1:"지금 읽으세요!",c1:`<div id="time">${LIMIT.toFixed(1)}</div><div id="bar"><div id="fill"></div></div>`,ph:MIC,
 t2:"듣고 있어요",c2:`<p class="sub">알아들은 단어 <b id="cnt">0</b>개</p><div class="lvl"><span>마이크 소리</span><div id="meter"><div id="lv"></div></div></div>`,f:`${LIMIT}초가 되면 자동으로 멈춰요`});
 r.t0=performance.now();r.listen=true;
 tick=setInterval(()=>{const left=LIMIT-(performance.now()-r.t0)/1000;if(left<=0)return finish(r);
  $("time").textContent=(Math.ceil(left*10)/10).toFixed(1);$("fill").style.width=left/LIMIT*100+"%";document.body.classList.toggle("low",left<=5)},50);
}
async function finish(r){
 document.body.classList.remove("low");
 view("grading",{t1:"그만!",c1:`<p class="sub">점수를 매기고 있어요...</p>`,ph:MIC,t2:"잠깐만요",c2:""});
 await wait(130);if(r.dead)return;r.listen=false; // 15초 안에 녹음된 마지막 소리 조각까지만 받음
 beep(220,.6);
 await new Promise(ok=>{r.fin=ok;r.rec.retrieveFinalResult();setTimeout(ok,6000)});if(r.dead)return;
 const h=heardWords(r.done+" "+r.part),b=judge(h),score=points(b,h.length);cur=b.i;
 const said=h.slice(0,14).join(" ");drop();result(score,b.hit,score?"":r.peak<.005?"마이크에 소리가 거의 안 들어왔어요. 마이크를 확인해 주세요.":"다섯 문장 중 어느 것인지 알아듣지 못했어요. 마이크 가까이에서 크게 읽어 주세요."+(said?`<br>들린 말: ${said}`:""));
}
function result(score,hit,warn){
 busy=false;
 view("end",{t1:`내 점수는 ${score}점!`,c1:warn?`<p class="sub">${warn}</p>`:text(hit),ph:`<div class="score">${score}<small>점</small></div>`,
 t2:score?"이름을 남겨 주세요":"다음 도전자를 기다려요",c2:(score?`<form id="form"><input id="name" maxlength="12" placeholder="닉네임" aria-label="닉네임" autocomplete="off"><button class="big blue">순위에 저장</button></form>`:"")+`<button class="big" id="next">다음 사람</button>`,
 f:score?`${cur+1}번 문장 / 파란색: 맞은 단어, 분홍 밑줄: 못 알아들은 단어`:""});
 on("next",home);
 [523,659,784].forEach((f,i)=>setTimeout(beep,i*130,f,.3));
 if(score){$("form").onsubmit=e=>{e.preventDefault();ranks.push({n:$("name").value.trim()||"익명",p:score});ranks.sort((a,b)=>b.p-a.p);save();home()}}
}
on("homeBtn",()=>{document.body.classList.remove("low");home()});
on("full",()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());
document.addEventListener("click",e=>{const b=e.target.closest("button");if(b&&b.isConnected)b.blur()});
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"){document.body.classList.remove("low");return home()}
 if(e.target.tagName==="INPUT"||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code==="Space"){e.preventDefault();({home:start,end:home})[state]?.()}
});
home();
// 다른 앱에 다녀오면 마이크가 끊기므로 처음 화면으로 돌아가 다시 켬
document.addEventListener("visibilitychange",()=>{if(!document.hidden)return;closeMic();if(state!=="end"){document.body.classList.remove("low");home()}});
if(!document.documentElement.requestFullscreen||matchMedia("(display-mode: standalone)").matches||navigator.standalone)$("full").hidden=true;
/* ---- 파일 받기, 음성 인식 켜기 ---- */
const MODEL_SIZE=41184862;
const CACHE="the-eyes-v3",PARTS=["model-1.bin","model-2.bin"],SHELL=["./","app.js","engine.js","manifest.json","icon.png"];

function fail(msg){if(model)return;loadErr=msg;loadMsg()}
async function store(){try{return await caches.open(CACHE)}catch(e){return null}}
async function getPart(c,name,add){
 const old=c&&await c.match(name);if(old){const b=await old.blob();add(b.size);return b}
 const res=await fetch(name);if(!res.ok)throw Error("download "+res.status);
 const rd=res.body.getReader(),bufs=[];for(;;){const {done,value}=await rd.read();if(done)break;bufs.push(value);add(value.length)}
 const b=new Blob(bufs);if(c)try{await c.put(name,new Response(b,{headers:{"content-type":"application/octet-stream"}}))}catch(e){}
 return b;
}
async function boot(){
 if(!navigator.mediaDevices?.getUserMedia)return fail("이 화면에서는 마이크를 쓸 수 없어요. 사파리로 열어 주세요.");
 const c=await store();let got=0,parts;
 try{parts=await Promise.all(PARTS.map(n=>getPart(c,n,k=>{got+=k;progress=`게임을 받는 중이에요... ${Math.min(100,Math.round(got/MODEL_SIZE*100))}%`;loadMsg()})))}
 catch(e){return fail("게임을 다 받지 못했어요. 와이파이를 확인하고 다시 열어 주세요.")}
 progress="";loadMsg();
 try{const v=new Vosk.Model(new Blob(parts),-1);
  await new Promise((ok,no)=>{v.on("load",e=>e.result?ok():no(Error("load")));v.on("error",e=>no(Error(e.error)));setTimeout(()=>no(Error("시간 초과")),120000)});
  model=v;loadMsg();
 }catch(e){return fail("음성 인식을 켜지 못했어요. 다른 앱을 닫고 다시 열어 주세요. ("+String(e.message||e).slice(0,80)+")")}
 // 와이파이 없이 열 수 있는지 실제로 확인한 뒤에만 완료라고 표시
 try{await navigator.serviceWorker.register("sw.js");await navigator.serviceWorker.ready;navigator.storage?.persist?.();
  const all=await Promise.all([...SHELL,...PARTS].map(n=>c.match(n)));offline=all.every(Boolean)?"v3 오프라인 준비 완료! 이제 와이파이가 없어도 돼요.":"아직 오프라인 준비가 안 됐어요. 와이파이를 켜고 다시 열어 주세요."}
 catch(e){offline="오프라인 저장이 안 됐어요. 와이파이가 있어야 열려요."}
 if(state==="home")$("f").textContent=offline;
}
boot();

/* Bloom standalone: replaces the claude.ai capabilities with browser features
   and a small server endpoint (/api/ask). Loaded before the app. */
(function(){
"use strict";
const PASS_KEY="bloom-pass";

/* ---------- voice (text to speech) ---------- */
function makeTTS(){
  const syn=window.speechSynthesis;if(!syn||!window.SpeechSynthesisUtterance)return null;
  let listeners=[],job=0,cur=null;
  const emit=state=>listeners.forEach(f=>{try{f({state})}catch(e){}});
  const pickVoice=()=>{const vs=syn.getVoices().filter(v=>/^en(-|_|$)/i.test(v.lang));
    return vs.find(v=>/natural|neural|google us|samantha|aria|jenny/i.test(v.name))||vs.find(v=>/en-US/i.test(v.lang))||vs[0]||null};
  if(syn.onvoiceschanged!==undefined)syn.onvoiceschanged=()=>{};
  const chunks=t=>{const out=[];String(t).replace(/\s+/g," ").trim().split(/(?<=[.!?;:])\s+/).forEach(s=>{
    while(s.length>220){let i=s.lastIndexOf(" ",220);if(i<60)i=220;out.push(s.slice(0,i));s=s.slice(i).trim()}if(s)out.push(s)});return out};
  function speak(text,opts){
    const my=++job;if(cur){const c=cur;cur=null;c.reject({code:"replaced"})}syn.cancel();
    return new Promise((resolve,reject)=>{
      cur={resolve,reject};const parts=chunks(text),voice=pickVoice(),rate=(opts&&opts.rate)||1;let i=0;
      const next=()=>{if(my!==job)return;if(i>=parts.length){cur=null;emit("idle");resolve();return}
        const u=new SpeechSynthesisUtterance(parts[i++]);u.lang=voice?voice.lang:"en-US";if(voice)u.voice=voice;u.rate=rate;
        u.onend=next;u.onerror=e=>{if(my!==job)return;cur=null;emit("idle");
          (e.error==="interrupted"||e.error==="canceled")?reject({code:"stopped"}):reject({code:"other",message:e.error})};
        syn.speak(u)};
      emit("speaking");next()})}
  return {speak,
    stop(){job++;if(cur){const c=cur;cur=null;c.reject({code:"stopped"})}syn.cancel();emit("idle");return Promise.resolve()},
    pause(){syn.pause();emit("paused")},resume(){syn.resume();emit("speaking")},
    onState(f){listeners.push(f)}};
}

/* ---------- microphone (speech to text) ----------
   Records the chosen mic, shows a live level, then writes the words with Whisper,
   a speech model that runs inside this browser (asr/). Works in any modern browser,
   needs no Google service. The browser's own recogniser, where there is one, only
   adds live words while you speak. */
const MOBILE=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const MIC_KEY="bloom-mic";
const ASR={worker:null,state:"idle",pct:0,wait:{},seq:0,loadP:null,
  get(){if(this.worker)return this.worker;
    const w=new Worker(new URL("asr/asr-worker.js",document.baseURI),{type:"module"});this.worker=w;
    w.onmessage=e=>{const m=e.data||{};
      if(m.type==="progress"){this.pct=m.pct;pill.loadPct(m.pct)}
      else if(m.type==="loaded"){this.state="ready";const f=this.onLoaded;this.onLoaded=null;f&&f()}
      else if(m.id!=null&&this.wait[m.id]){const p=this.wait[m.id];delete this.wait[m.id];m.type==="result"?p.res(m.text):p.rej(m.message)}
      else if(m.type==="error"&&this.onLoadErr){const f=this.onLoadErr;this.onLoadErr=null;f(m.message)}};
    w.onerror=e=>{const all=this.wait;this.wait={};Object.values(all).forEach(p=>p.rej("worker"));this.worker=null;this.loadP=null;this.state="idle";
      if(this.onLoadErr){const f=this.onLoadErr;this.onLoadErr=null;f("worker")}};
    return w},
  load(){if(this.loadP)return this.loadP;this.state="loading";
    this.loadP=new Promise((res,rej)=>{this.onLoaded=res;this.onLoadErr=m=>{this.loadP=null;this.state="idle";rej(m)};this.get().postMessage({type:"load"})});return this.loadP},
  run(audio){return this.load().then(()=>new Promise((res,rej)=>{const id=++this.seq;this.wait[id]={res,rej};this.get().postMessage({type:"run",id,audio},[audio.buffer])}))}};
window.BloomASR=ASR;

/* the small bar that shows which mic is listening and how loud it hears you */
const pill=(()=>{let el,sel,bar,txt,tmr,t0;
  function make(){if(el)return;el=document.createElement("div");el.id="micpill";el.setAttribute("role","status");
    el.style.cssText="position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99998;max-width:94vw;width:440px;background:#fff7fa;color:#5a2440;border:1px solid #f0bfd2;border-radius:16px;box-shadow:0 8px 30px rgba(90,36,64,.18);padding:10px 14px;font:14px/1.4 system-ui,sans-serif;display:none";
    el.innerHTML='<div style="display:flex;gap:10px;align-items:center"><span aria-hidden="true">🎙</span><div style="flex:1;height:10px;background:#f3d9e4;border-radius:6px;overflow:hidden"><div id="micbar" style="height:100%;width:0;background:#d6336c;transition:width .08s"></div></div><span id="mictime" style="font-variant-numeric:tabular-nums;min-width:38px;text-align:right">0:00</span></div><div id="mictxt" style="margin-top:6px"></div><label style="display:flex;gap:6px;align-items:center;margin-top:6px;font-size:13px">Mic: <select id="micsel" style="flex:1;min-width:0;padding:4px;border-radius:8px;border:1px solid #e2b3c6;background:#fff;color:#5a2440"></select></label>';
    document.body.appendChild(el);sel=el.querySelector("#micsel");bar=el.querySelector("#micbar");txt=el.querySelector("#mictxt")}
  return {
    show(devs,cur,onPick){make();el.style.display="block";el.querySelector("#micsel").parentNode.style.display="flex";
      sel.innerHTML=devs.map((d,i)=>`<option value="${d.deviceId}">${(d.label||("Microphone "+(i+1))).replace(/[<>&"]/g,"")}</option>`).join("");
      if(cur)sel.value=cur;sel.onchange=()=>onPick(sel.value);
      txt.textContent="I'm recording. Speak, then press Stop.";t0=Date.now();clearInterval(tmr);
      tmr=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000);el.querySelector("#mictime").textContent=Math.floor(s/60)+":"+String(s%60).padStart(2,"0")},250)},
    level(v){if(bar)bar.style.width=Math.min(100,Math.round(v*100))+"%"},
    say(t){make();el.style.display="block";txt.textContent=t},
    work(t){make();clearInterval(tmr);el.style.display="block";el.querySelector("#micsel").parentNode.style.display="none";if(bar)bar.style.width="0";txt.textContent=t},
    loadPct(p){if(el&&el.style.display==="block"&&ASR.state==="loading"&&!sel.offsetParent)txt.textContent="Getting Valentina's ears ready (first time only, about 110 MB): "+p+"%"},
    hide(){clearInterval(tmr);if(el)el.style.display="none"}}})();

async function micList(){try{return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audioinput")}catch(e){return[]}}
function micGet(){try{return localStorage.getItem(MIC_KEY)||""}catch(e){return""}}
function micSet(id){try{localStorage.setItem(MIC_KEY,id)}catch(e){}}
async function openMic(id){
  const base={echoCancellation:true,noiseSuppression:true,autoGainControl:true};
  if(id){try{return await navigator.mediaDevices.getUserMedia({audio:Object.assign({deviceId:{exact:id}},base)})}catch(e){if(e&&e.name==="NotAllowedError")throw e}}
  return navigator.mediaDevices.getUserMedia({audio:base})}
window.BloomMic={constraints:()=>{const id=micGet();return id?{audio:{deviceId:{exact:id}}}:{audio:true}}};

async function toMono16k(blob){
  const buf=await blob.arrayBuffer();const AC=window.AudioContext||window.webkitAudioContext;
  const dec=(ac,b)=>new Promise((res,rej)=>{const p=ac.decodeAudioData(b,res,rej);if(p&&p.then)p.then(res,rej)});
  let data=null;
  try{const ac=new AC({sampleRate:16000});try{const ab=await dec(ac,buf.slice(0));if(ab.sampleRate===16000)data=ab.getChannelData(0).slice(0)}finally{try{ac.close()}catch(e){}}}catch(e){}
  if(!data){const ac=new AC();let ab;try{ab=await dec(ac,buf.slice(0))}finally{try{ac.close()}catch(e){}}
    const len=Math.max(1,Math.ceil(ab.duration*16000));const OC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    const oc=new OC(1,len,16000);const src=oc.createBufferSource();src.buffer=ab;src.connect(oc.destination);src.start();
    data=(await oc.startRendering()).getChannelData(0).slice(0)}
  return trimSilence(data)}
/* cut the silence before and after the voice: Whisper invents words ("thank you for watching") in long silences */
function trimSilence(a){const W=320,n=Math.floor(a.length/W);if(n<4)return a;const e=new Float32Array(n);let mx=0;
  for(let i=0;i<n;i++){let s=0;for(let j=i*W;j<(i+1)*W;j++)s+=a[j]*a[j];e[i]=Math.sqrt(s/W);if(e[i]>mx)mx=e[i]}
  const th=Math.max(0.006,mx*0.08);let f=0,l=n-1;while(f<n&&e[f]<th)f++;while(l>f&&e[l]<th)l--;if(f>=n)return a;
  const pad=8;return a.slice(Math.max(0,(f-pad)*W),Math.min(a.length,(l+1+pad)*W))}
ASR.toMono=(b)=>toMono16k(b);
/* Whisper sometimes invents a stock phrase ("thank you for watching") on short or clipped audio.
   Spot it, and try again with a little silence around the voice; the browser's own words are the last resort. */
const HALL=/^(thank(s| you)( so much)? for watching|thanks for watching|please subscribe|subscribe|you|thank you|bye|okay|\.+)[.!]*$/i;
const nWords=t=>String(t||"").split(/\s+/).filter(Boolean).length;
async function bestText(audio,me){
  const sec=me.metered?Math.max(0.5,(me.voiced||0)*0.08):0.5,bad=t=>!t||HALL.test(t.trim())||(sec>2.5&&nWords(t)<sec*0.5);
  const pad=n=>{const z=new Float32Array(audio.length+2*n);z.set(audio,n);return z};
  const tries=[()=>audio.slice(0),()=>pad(8000),()=>pad(16000)];let best="";
  for(const mk of tries){const t=cleanASR(await ASR.run(mk()));if(!bad(t))return t;if(t&&!HALL.test(t.trim())&&nWords(t)>nWords(best))best=t}
  const sr=cleanASR(me.srText||"");if(sr&&nWords(sr)>=nWords(best))return sr;
  return best}
const cleanASR=t=>String(t||"").replace(/\[[^\]]*\]|\([^)]*\)/g," ").replace(/\s+/g," ").trim();

function makeDictation(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder)return null;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  let cur=null,H={p:[],f:[],s:[]},stopWait=[];
  const fire=(k,a)=>H[k].forEach(f=>{try{f(a)}catch(e){}});
  const api={records:true,lastBlob:null};
  function liveWords(me){
    // live preview only (desktop Chrome/Edge/Safari); the real words come from Whisper at the end
    if(!SR||MOBILE)return;try{const r=new SR();me.sr=r;r.lang="en-US";r.continuous=true;r.interimResults=true;let fin="";
      r.onresult=e=>{let part="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim();if(e.results[i].isFinal)fin+=(fin?" ":"")+t;else part+=(part?" ":"")+t}
        const all=(fin+" "+part).trim();me.srText=all;if(all&&cur===me)fire("p",{text:all})};
      r.onerror=()=>{};r.onend=()=>{if(cur===me&&!me.stopping){try{r.start()}catch(e){}}};r.start()}catch(e){}}
  async function begin(me,id){
    const stream=await openMic(id);me.stream=stream;
    const tr=stream.getAudioTracks()[0];const used=tr&&tr.getSettings?tr.getSettings().deviceId:"";
    let mr;try{mr=new MediaRecorder(stream)}catch(e){stream.getTracks().forEach(t=>t.stop());throw{code:"other",message:"recorder"}}
    me.mr=mr;me.chunks=[];me.t0=me.t0||Date.now();mr.ondataavailable=e=>{if(e.data&&e.data.size)me.chunks.push(e.data)};mr.start(250);
    try{const ac=me.ac;if(!ac)throw 0;if(ac.state!=="running")ac.resume().catch(()=>{});const src=ac.createMediaStreamSource(stream),an=ac.createAnalyser();an.fftSize=1024;src.connect(an);
      const d=new Float32Array(an.fftSize);let quiet=0;const t0=Date.now();
      me.meter=setInterval(()=>{an.getFloatTimeDomainData(d);let s=0;for(let i=0;i<d.length;i++)s+=d[i]*d[i];const rms=Math.sqrt(s/d.length);
        me.peak=Math.max(me.peak||0,rms);pill.level(Math.min(1,rms*6));
        if(rms>0.004){me.voiced=(me.voiced||0)+1;quiet=0}else quiet++;
        if(ac.state==="running")me.metered=true;
        if(Date.now()-t0>3500&&ac.state==="running"&&!(me.voiced>2)&&!me.warned){me.warned=1;pill.say("I can't hear anything from this mic. Pick your headset mic below, or speak closer.")}
        if(me.voiced>2&&me.warned===1){me.warned=2;pill.say("I can hear you now. Speak, then press Stop.")}},80)}catch(e){}
    const devs=await micList();
    pill.show(devs,used||id,async nid=>{micSet(nid);if(cur!==me)return;
      // switch mic while recording: restart cleanly on the new one
      clearInterval(me.meter);try{me.mr.onstop=null;me.mr.stop()}catch(e){}me.stream.getTracks().forEach(t=>t.stop());
      me.peak=0;me.voiced=0;me.warned=0;try{await begin(me,nid)}catch(e){pill.say("That mic didn't open. Pick another one.")}});
    if(used&&used!==micGet()&&!id)micSet(used)}
  api.start=function(){
    if(cur)return Promise.reject({code:"busy"});
    const me={};cur=me;
    try{const AC=window.AudioContext||window.webkitAudioContext;me.ac=new AC();me.ac.resume().catch(()=>{})}catch(e){}
    return begin(me,micGet()).then(()=>{liveWords(me);fire("s",{state:"listening"});ASR.load().catch(()=>{})},
      e=>{cur=null;pill.hide();try{me.ac&&me.ac.close()}catch(x){}const n=e&&e.name;
        throw n==="NotAllowedError"||n==="SecurityError"?{code:"not_granted"}:n==="NotFoundError"||n==="OverconstrainedError"?{code:"no_mic"}:n==="NotReadableError"?{code:"no_mic"}:(e&&e.code?e:{code:"other",message:String(e)})})};
  api.stop=function(){
    const me=cur;if(!me)return Promise.resolve();if(me.stopping)return new Promise(r=>stopWait.push(r));me.stopping=true;
    return new Promise(done=>{stopWait.push(done);
      const finish=(reason,text)=>{if(text){fire("f",{text})}
        cur=null;pill.hide();fire("s",{state:"idle",reason});const w=stopWait;stopWait=[];w.forEach(f=>f())};
      try{me.sr&&me.sr.stop()}catch(e){}
      clearInterval(me.meter);
      const after=async()=>{me.stream.getTracks().forEach(t=>t.stop());try{me.ac&&me.ac.close()}catch(e){}
        const blob=new Blob(me.chunks,{type:(me.mr&&me.mr.mimeType)||"audio/webm"});api.lastBlob=me.chunks.length?blob:null;
        me.secs=(Date.now()-(me.t0||Date.now()))/1000;
        if(!me.chunks.length||me.secs<0.6||(me.metered&&(me.peak||0)<0.002)){finish("no_speech","");return}
        pill.work(ASR.state==="ready"?"Writing down what you said…":"Getting Valentina's ears ready (first time only, about 110 MB)…");
        const tw=setTimeout(()=>{if(ASR.state==="ready")pill.work("Still writing… long talks take a little while.")},12000);
        try{const audio=await toMono16k(blob);pill.work("Writing down what you said…");
          const text=await bestText(audio,me);clearTimeout(tw);finish(text?"stopped":"no_speech",text)}
        catch(e){clearTimeout(tw);console.warn("Bloom ASR:",e);pill.hide();finish("asr_failed","")}};
      if(me.mr&&me.mr.state!=="inactive"){me.mr.onstop=after;try{me.mr.stop()}catch(e){after()}}else after()})};
  api.onPartial=f=>H.p.push(f);api.onFinal=f=>H.f.push(f);api.onState=f=>H.s.push(f);
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&cur&&!cur.stopping)api.stop()});
  return api;
}

/* ---------- AI ----------
   1. the site's own /api/ask server, if it has one
   2. Google's free AI (Gemini) with the learner's own free key, saved only on this device
   3. on-device AI (WebLLM, needs WebGPU: Chrome/Edge on a computer), if she picks it
   4. otherwise {code:"none"}, and the page uses the free LanguageTool checker instead */
async function askServer(prompt,opts){
  for(let attempt=0;attempt<2;attempt++){
    let pass="";try{pass=localStorage.getItem(PASS_KEY)||""}catch(e){}
    let r;try{r=await fetch("/api/ask",{method:"POST",headers:{"content-type":"application/json","x-bloom-pass":pass},
      body:JSON.stringify({prompt:String(prompt),tier:(opts&&opts.modelTier)||"default"})})}
    catch(e){throw{code:"other",message:"network"}}
    if(r.status===401&&attempt===0){const p=window.prompt("Enter the Bloom password to use the AI tutor:");
      if(!p)throw{code:"not_granted"};try{localStorage.setItem(PASS_KEY,p.trim())}catch(e){}continue}
    if(r.status===401)throw{code:"not_granted"};
    if(r.status===429)throw{code:"rate_limited"};
    let j={};try{j=await r.json()}catch(e){}
    if(!r.ok)throw{code:j.code||"other",message:j.error||String(r.status)};
    return {text:String(j.text||"")};
  }
}
const serverReady=fetch("/api/ask",{method:"GET"}).then(r=>r.status===405).catch(()=>false);

const LS={get:k=>{try{return localStorage.getItem(k)||""}catch(e){return""}},set:(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}}};
const GKEY="bloom-gemini-key",GMODEL="bloom-gemini-model",AIMODE="bloom-ai-mode";
const LOCAL={engine:null,loading:null,failed:false};
function ui(){let el=document.getElementById("lai");if(el)return el;
  el=document.createElement("div");el.id="lai";el.setAttribute("role","dialog");el.setAttribute("aria-label","Valentina's AI");
  el.style.cssText="position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;max-width:94vw;width:460px;max-height:86vh;overflow:auto;background:#fff7fa;color:#5a2440;border:1px solid #f0bfd2;border-radius:16px;box-shadow:0 8px 30px rgba(90,36,64,.18);padding:14px 16px;font:14px/1.45 system-ui,sans-serif;display:none";
  document.body.appendChild(el);return el}
function showProgress(t){const el=ui();el.style.display="block";el.textContent=t}
function hideProgress(){const el=document.getElementById("lai");if(el)el.style.display="none"}
const BTN="padding:9px 14px;border-radius:999px;border:0;background:#d6336c;color:#fff;font-weight:700;cursor:pointer;min-height:40px",
      BTN2="padding:9px 12px;border-radius:999px;border:1px solid #e2b3c6;background:#fff;color:#5a2440;cursor:pointer;min-height:40px";
let setupOpen=null,declined=0;
function aiSetup(force){
  if(setupOpen)return setupOpen;
  setupOpen=new Promise(res=>{const el=ui();el.style.display="block";
    let bg=document.getElementById("laibg");if(!bg){bg=document.createElement("div");bg.id="laibg";bg.style.cssText="position:fixed;inset:0;z-index:99998;background:rgba(40,10,25,.45)";document.body.appendChild(bg)}bg.style.display="block";
    el.style.top="50%";el.style.bottom="auto";el.style.transform="translate(-50%,-50%)";
    const gpu=!!navigator.gpu&&!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    el.innerHTML=`<b style="font-size:16px">Turn on Valentina's AI (free)</b>
    <p dir="rtl" lang="ar" style="margin:6px 0;padding:8px 10px;background:#fde7ef;border-radius:10px">الشرح والتصحيح محتاجين مفتاح مجاني من جوجل. اعمليه مرة واحدة بس: افتحي الرابط تحت، اعملي Create API key، انسخي المفتاح والزقيه هنا ودوسي Save.</p>
    <p style="margin:6px 0">She explains every paragraph, the grammar, and corrects your speaking. It uses Google's free AI with your own free key. Two minutes, once:</p>
    <ol style="margin:0 0 8px 18px;padding:0"><li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:#b0245a;font-weight:700">aistudio.google.com/apikey</a> and sign in with your Google account.</li>
    <li>Press <b>Create API key</b>, then copy the key.</li><li>Paste it here and press Save.</li></ol>
    <label for="gk" style="font-weight:700">Your key</label>
    <input id="gk" type="password" autocomplete="off" spellcheck="false" placeholder="AIza…" style="display:block;width:100%;box-sizing:border-box;margin:4px 0 4px;padding:10px;border-radius:10px;border:1px solid #e2b3c6;font:14px monospace">
    <p id="gmsg" style="margin:0 0 8px;font-size:13px">The key is saved only in this browser, on this device. Don't share it with anyone.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${gpu?`<button id="laiLocal" style="${BTN2}">Use on-device AI (2 GB)</button>`:""}<button id="laiNo" style="${BTN2}">Not now</button><button id="laiSave" style="${BTN}">Save</button></div>`;
    const end=v=>{setupOpen=null;const b=document.getElementById("laibg");if(b)b.style.display="none";el.style.top="";el.style.bottom="18px";el.style.transform="translateX(-50%)";if(v!=="local")el.style.display="none";res(v)};
    el.querySelector("#laiNo").onclick=()=>end(null);
    const lb=el.querySelector("#laiLocal");if(lb)lb.onclick=()=>{LS.set(AIMODE,"local");end("local")};
    el.querySelector("#laiSave").onclick=async()=>{const msg=el.querySelector("#gmsg");
      // keys come in more than one format: take the longest piece without spaces and let Google judge it
      const k=(el.querySelector("#gk").value.replace(/[\u200b-\u200f\u2060\ufeff]/g,"").split(/[\s"'`<>]+/).filter(Boolean).sort((x,y)=>y.length-x.length)[0]||"");
      if(k.length<20||!/^[\x21-\x7e]+$/.test(k)){msg.textContent="That doesn't look like a key. Copy the whole key from Google AI Studio.";return}
      msg.textContent="Checking your key…";
      try{const m=await geminiModel(k,true);LS.set(GKEY,k);LS.set(GMODEL,m);LS.set(AIMODE,"gemini");end("gemini")}
      catch(e){msg.textContent=e&&e.code==="not_granted"?"Google says this key isn't valid. Copy it again from AI Studio.":"I couldn't reach Google. Check your internet and press Save again."}};
    setTimeout(()=>{const i=el.querySelector("#gk");i&&i.focus()},50)});
  return setupOpen}
window.BloomAI={setup:()=>aiSetup(true),forget:()=>{LS.set(GKEY,"");LS.set(GMODEL,"");LS.set(AIMODE,"")},video:(u,p,o)=>geminiVideo(u,p,o),hasKey:()=>!!LS.get(GKEY)};

const GAPI="https://generativelanguage.googleapis.com/v1beta/";
async function geminiModel(key,fresh,lite){
  const slot=lite?GMODEL+"-lite":GMODEL;
  if(!fresh){const m=LS.get(slot);if(m)return m}
  let r;try{r=await fetch(GAPI+"models?pageSize=200",{headers:{"x-goog-api-key":key}})}catch(e){throw{code:"other",message:"network"}}
  if(r.status===400||r.status===401||r.status===403)throw{code:"not_granted"};
  if(!r.ok)throw{code:"other",message:String(r.status)};
  const j=await r.json();const ok=(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes("generateContent")).map(m=>m.name.replace(/^models\//,""));
  const ver=n=>{const x=n.match(/gemini-(\d+(?:\.\d+)?)/);return x?parseFloat(x[1]):0};
  const flash=ok.filter(n=>/^gemini-\d+(\.\d+)?-flash$/.test(n)).sort((a,b)=>ver(b)-ver(a));
  const any=ok.filter(n=>/^gemini-.*flash/.test(n)&&!/lite|image|tts|audio|live|exp/.test(n)).sort((a,b)=>ver(b)-ver(a));
  const lites=ok.filter(n=>/^gemini-\d+(\.\d+)?-flash-lite$/.test(n)).sort((a,b)=>ver(b)-ver(a));
  const main=flash[0]||any[0]||"gemini-2.5-flash",second=lites[0]||flash[1]||any[1]||main;
  LS.set(GMODEL,main);LS.set(GMODEL+"-lite",second);
  return lite?second:main}
const nap=ms=>new Promise(r=>setTimeout(r,ms));
// One call to Gemini with retries: busy or rate-limited → wait and try again, then fall back to a lighter model.
async function gemini(key,parts,cfg,onWait){
  const waits=[1500,4000,9000,15000];let last={code:"other"};
  for(let attempt=0;attempt<=waits.length;attempt++){
    let model;try{model=await geminiModel(key,false,attempt>=2)}catch(e){if(e.code==="not_granted"){LS.set(GKEY,"");LS.set(AIMODE,"");throw{code:"bad_key"}}last=e;await nap(waits[Math.min(attempt,3)]);continue}
    let r;try{r=await fetch(GAPI+"models/"+encodeURIComponent(model)+":generateContent",{method:"POST",
      headers:{"content-type":"application/json","x-goog-api-key":key},
      body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:cfg})})}
    catch(e){last={code:"other",message:"network"};if(attempt<waits.length){onWait&&onWait(attempt);await nap(waits[attempt]);continue}throw last}
    if(r.status===404&&attempt===0){LS.set(GMODEL,"");LS.set(GMODEL+"-lite","");continue}
    if(r.status===400||r.status===401||r.status===403){let j={};try{j=await r.json()}catch(e){}
      const why=JSON.stringify(j);if(/API_KEY|PERMISSION_DENIED|key not valid|API key/i.test(why)){LS.set(GKEY,"");LS.set(AIMODE,"");throw{code:"bad_key"}}
      throw{code:"other",message:why.slice(0,300)}}
    if(r.status===429||r.status>=500){let j={};try{j=await r.json()}catch(e){}
      last={code:r.status===429?"rate_limited":"other",message:String(r.status)};
      const d=JSON.stringify(j).match(/"retryDelay":"(\d+(?:\.\d+)?)s"/);
      if(attempt<waits.length){onWait&&onWait(attempt);await nap(Math.min(30000,d?parseFloat(d[1])*1000:waits[attempt]));continue}
      throw last}
    if(!r.ok)throw{code:"other",message:String(r.status)};
    const j=await r.json();const c=(j.candidates||[])[0]||{};const ps=(c.content||{}).parts||[];
    const text=ps.filter(p=>!p.thought).map(p=>p.text||"").join("");
    if(!text){last={code:"other",message:"empty"};if(attempt<1)continue;throw last}
    return {text,finish:c.finishReason||""}}
  throw last}
async function askGemini(prompt,key){
  return gemini(key,[{text:String(prompt)}],{temperature:0.4,maxOutputTokens:8192,responseMimeType:"application/json"},
    a=>{if(a>=1)showProgress("Google is busy. Valentina is trying again…")}).finally(()=>hideProgress())}
// Watch a YouTube video (or part of it) and answer in plain text.
async function geminiVideo(url,prompt,opt){opt=opt||{};const key=LS.get(GKEY);if(!key)throw{code:"none"};
  const fd={fileData:{fileUri:url,mimeType:"video/*"}};
  const part=opt.start!=null?Object.assign(fd,{videoMetadata:{startOffset:opt.start+"s",endOffset:opt.end+"s"}}):fd;
  return gemini(key,[part,{text:String(prompt)}],{temperature:0.2,maxOutputTokens:opt.max||16384,mediaResolution:"MEDIA_RESOLUTION_LOW"},opt.onWait)}

async function pickModel(){
  const ad=await navigator.gpu.requestAdapter();if(!ad)return null;
  const f16=ad.features&&ad.features.has("shader-f16");
  return f16?"Llama-3.2-3B-Instruct-q4f16_1-MLC":"Llama-3.2-3B-Instruct-q4f32_1-MLC"}
async function localEngine(){
  if(LOCAL.engine)return LOCAL.engine;
  if(!navigator.gpu||LOCAL.failed)throw{code:"none"};
  if(LOCAL.loading)return LOCAL.loading;
  LOCAL.loading=(async()=>{
    try{const model=await pickModel();if(!model)throw{code:"none"};
      const webllm=await import(new URL("web-llm.js",document.baseURI).href);
      const worker=new Worker(new URL("llm-worker.js",document.baseURI),{type:"module"});
      showProgress("Getting Valentina ready…");
      const eng=await webllm.CreateWebWorkerMLCEngine(worker,model,{initProgressCallback:p=>{
        showProgress("Getting Valentina ready (first time only): "+Math.round((p.progress||0)*100)+"%")}});
      hideProgress();LOCAL.engine=eng;return eng}
    catch(e){hideProgress();LOCAL.loading=null;LOCAL.failed=true;LS.set(AIMODE,"");console.warn("Bloom local AI:",e);
      throw{code:"none",message:String(e&&e.message||e)}}})();
  return LOCAL.loading}
async function askLocal(prompt){
  const eng=await localEngine();
  showProgress("Valentina is thinking on your device…");
  try{const r=await eng.chat.completions.create({messages:[{role:"user",content:String(prompt)}],
      temperature:0.4,max_tokens:1500,response_format:{type:"json_object"}});
    return {text:String(r.choices[0].message.content||"")}}
  catch(e){throw{code:"other",message:String(e&&e.message||e)}}
  finally{hideProgress()}}

async function sample(prompt,opts){
  if(await serverReady)return askServer(prompt,opts);
  for(let round=0;round<2;round++){
    const mode=LS.get(AIMODE),key=LS.get(GKEY);
    if(key&&mode!=="local"){try{return await askGemini(prompt,key)}catch(e){if(e&&e.code==="bad_key"&&round===0){const v=await aiSetup(true);if(!v)throw{code:"none"};continue}throw e}}
    if(mode==="local")return askLocal(prompt);
    const v=await aiSetup(false);if(!v)throw{code:"none"}}
  throw{code:"none"}}

/* ---------- free grammar checker (LanguageTool public API, no key) ---------- */
async function ltCheck(text){
  const body=new URLSearchParams({text:String(text).slice(0,15000),language:"en-US",level:"default"});
  const r=await fetch("https://api.languagetool.org/v2/check",{method:"POST",body});
  if(!r.ok)throw{code:r.status===429?"rate_limited":"other"};
  const j=await r.json();let corrected=String(text);const mistakes=[];
  (j.matches||[]).filter(m=>m.replacements&&m.replacements.length).sort((a,b)=>b.offset-a.offset).forEach(m=>{
    const wrong=String(text).substr(m.offset,m.length),right=m.replacements[0].value;
    if(!wrong.trim()||wrong===right)return;
    corrected=corrected.slice(0,m.offset)+right+corrected.slice(m.offset+m.length);
    mistakes.unshift({wrong,right,why:m.shortMessage||m.message||"Check this part."})});
  return {mistakes,corrected}}
window.BloomLT={check:ltCheck};

/* ---------- progress: keep it, back it up, bring it back ---------- */
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
const SECRET=/^(bloom-gemini-key|bloom-pass|bloom-gh-token)$/;
function backupNow(){const data={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^bloom/.test(k)&&!SECRET.test(k))data[k]=localStorage.getItem(k)}
  const blob=new Blob([JSON.stringify({bloomBackup:1,at:new Date().toISOString(),data})],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="bloom-progress-"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);try{localStorage.setItem("bloom-last-backup",String(Date.now()))}catch(e){}}
function restoreFrom(file,msg){const r=new FileReader();r.onload=()=>{try{const j=JSON.parse(r.result);if(!j||!j.bloomBackup||!j.data)throw 0;
    Object.keys(j.data).forEach(k=>{if(/^bloom/.test(k)&&!SECRET.test(k))localStorage.setItem(k,j.data[k])});msg.textContent="Your progress is back. Reloading…";setTimeout(()=>location.reload(),900)}
  catch(e){msg.textContent="That file isn't a Bloom backup."}};r.readAsText(file)}
function progressUI(){if(document.getElementById("bkBtn"))return;
  const b=document.createElement("button");b.id="bkBtn";b.type="button";b.textContent="💾 My progress";b.setAttribute("aria-label","Back up or restore my progress");
  b.style.cssText="position:fixed;left:14px;bottom:14px;z-index:99990;padding:10px 14px;min-height:44px;border-radius:999px;border:1px solid #e2b3c6;background:#fff7fa;color:#5a2440;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(90,36,64,.15)";
  const pn=document.createElement("div");pn.id="bkPanel";pn.setAttribute("role","dialog");pn.setAttribute("aria-label","My progress");
  pn.style.cssText="position:fixed;left:14px;bottom:66px;z-index:99991;width:320px;max-width:90vw;background:#fff7fa;color:#5a2440;border:1px solid #f0bfd2;border-radius:16px;box-shadow:0 8px 30px rgba(90,36,64,.18);padding:14px;font:14px/1.45 system-ui,sans-serif;display:none";
  pn.innerHTML='<b>My progress</b><p style="margin:6px 0 10px">It saves by itself in this browser. Download a backup now and then, so it is safe if the browser is cleared, or to move to another device.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="bkSave" type="button" style="padding:9px 14px;min-height:40px;border-radius:999px;border:0;background:#d6336c;color:#fff;font-weight:700;cursor:pointer">Download backup</button><label style="padding:9px 12px;min-height:40px;box-sizing:border-box;border-radius:999px;border:1px solid #e2b3c6;background:#fff;cursor:pointer">Restore from file<input id="bkFile" type="file" accept=".json,application/json" style="display:none"></label></div><p id="bkMsg" style="margin:8px 0 0;font-size:13px"></p>';
  document.body.appendChild(pn);document.body.appendChild(b);
  const last=()=>{const t=+localStorage.getItem("bloom-last-backup")||0;pn.querySelector("#bkMsg").textContent=t?"Last backup: "+new Date(t).toLocaleDateString():"No backup yet."};
  b.onclick=()=>{const open=pn.style.display==="block";pn.style.display=open?"none":"block";if(!open)last()};
  pn.querySelector("#bkSave").onclick=()=>{backupNow();last()};
  pn.querySelector("#bkFile").onchange=e=>{const f=e.target.files[0];if(f)restoreFrom(f,pn.querySelector("#bkMsg"))}}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",progressUI):progressUI();

const caps={tts:makeTTS(),dictation:makeDictation(),sample};
window.claude={use:name=>new Promise(res=>setTimeout(()=>res(caps[name]||null),0))};
})();

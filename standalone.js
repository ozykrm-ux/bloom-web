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

/* ---------- microphone (speech to text) ---------- */
const MOBILE=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
function makeDictation(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return null;
  let rec=null,want=false,stopWait=[],H={p:[],f:[],s:[]},denied=false;
  const fire=(k,a)=>H[k].forEach(f=>{try{f(a)}catch(e){}});
  function start(){
    if(denied)return Promise.reject({code:"not_granted"});
    if(rec)return Promise.reject({code:"busy"});
    return new Promise((resolve,reject)=>{
      const r=new SR();rec=r;want=true;let started=false,reason="stopped";
      // phones repeat words in continuous mode, so there each phrase is its own short session (restarted below)
      r.lang="en-US";r.continuous=!MOBILE;r.interimResults=true;let lastFinal="";
      r.onstart=()=>{started=true;fire("s",{state:"listening"});resolve()};
      r.onresult=e=>{let part="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim();
        if(e.results[i].isFinal){let x=t;if(MOBILE&&lastFinal&&x.toLowerCase().startsWith(lastFinal.toLowerCase()))x=x.slice(lastFinal.length).trim();lastFinal=t;if(x)fire("f",{text:x})}else part+=(part?" ":"")+t}
        if(part)fire("p",{text:part})};
      r.onerror=e=>{const c=e.error;
        if(c==="not-allowed"||c==="service-not-allowed"){denied=c==="not-allowed";reason="not_granted";if(!started)reject({code:"not_granted"})}
        else if(c==="no-speech"||c==="aborted"){reason=c==="aborted"?"stopped":"no_speech"}
        else{reason="error";if(!started)reject({code:c==="audio-capture"?"no_mic":"other",message:c})}};
      r.onend=()=>{
        // Chrome ends a session after a pause; keep listening until the learner presses Stop
        if(want&&started&&reason!=="not_granted"&&reason!=="error"){lastFinal="";reason="stopped";try{r.start();return}catch(e){}}
        rec=null;want=false;fire("s",{state:"idle",reason});const w=stopWait;stopWait=[];w.forEach(f=>f())};
      try{r.start()}catch(e){rec=null;reject({code:"other",message:String(e)})}
    })}
  return {start,
    stop(){if(!rec)return Promise.resolve();want=false;const p=new Promise(r=>stopWait.push(r));try{rec.stop()}catch(e){}return p},
    onPartial(f){H.p.push(f)},onFinal(f){H.f.push(f)},onState(f){H.s.push(f)}};
}

/* ---------- AI ----------
   1. the site's own /api/ask server, if it has one (Vercel + API key)
   2. otherwise a free model that runs inside this browser (WebLLM, needs WebGPU: Chrome/Edge on a computer)
   3. otherwise {code:"none"}, and the page uses the free LanguageTool checker instead */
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

const LOCAL={engine:null,loading:null,declined:false,failed:false,KEY:"bloom-local-ai"};
function ui(){let el=document.getElementById("lai");if(el)return el;
  el=document.createElement("div");el.id="lai";
  el.style.cssText="position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;max-width:92vw;width:420px;background:#fff7fa;color:#5a2440;border:1px solid #f0bfd2;border-radius:16px;box-shadow:0 8px 30px rgba(90,36,64,.18);padding:14px 16px;font:14px/1.45 system-ui,sans-serif;display:none";
  document.body.appendChild(el);return el}
function askConsent(){return new Promise(res=>{const el=ui();el.style.display="block";
  el.innerHTML=`<b>Turn on Valentina's free AI?</b><p style="margin:6px 0 10px">She runs inside your browser, free, with no account. The first time, about 2 GB downloads once and is saved on this device. Best on a computer with Chrome or Edge.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end"><button id="laiNo" style="padding:8px 12px;border-radius:999px;border:1px solid #e2b3c6;background:#fff;color:#5a2440;cursor:pointer">Not now</button><button id="laiYes" style="padding:8px 14px;border-radius:999px;border:0;background:#d6336c;color:#fff;font-weight:700;cursor:pointer">Turn it on</button></div>`;
  el.querySelector("#laiYes").onclick=()=>{res(true)};el.querySelector("#laiNo").onclick=()=>{el.style.display="none";res(false)}})}
function showProgress(t){const el=ui();el.style.display="block";el.textContent=t}
function hideProgress(){const el=document.getElementById("lai");if(el)el.style.display="none"}
async function pickModel(){
  const ad=await navigator.gpu.requestAdapter();if(!ad)return null;
  const f16=ad.features&&ad.features.has("shader-f16");
  return f16?"Llama-3.2-3B-Instruct-q4f16_1-MLC":"Llama-3.2-3B-Instruct-q4f32_1-MLC"}
async function localEngine(){
  if(LOCAL.engine)return LOCAL.engine;
  if(!navigator.gpu||LOCAL.failed)throw{code:"none"};
  if(LOCAL.loading)return LOCAL.loading;
  let saved="";try{saved=localStorage.getItem(LOCAL.KEY)||""}catch(e){}
  if(saved!=="on"){if(LOCAL.declined)throw{code:"none"};
    const ok=await askConsent();if(!ok){LOCAL.declined=true;throw{code:"none"}}
    try{localStorage.setItem(LOCAL.KEY,"on")}catch(e){}}
  LOCAL.loading=(async()=>{
    try{const model=await pickModel();if(!model)throw{code:"none"};
      const webllm=await import(new URL("web-llm.js",document.baseURI).href);
      const worker=new Worker(new URL("llm-worker.js",document.baseURI),{type:"module"});
      showProgress("Getting Valentina ready…");
      const eng=await webllm.CreateWebWorkerMLCEngine(worker,model,{initProgressCallback:p=>{
        showProgress("Getting Valentina ready (first time only): "+Math.round((p.progress||0)*100)+"%")}});
      hideProgress();LOCAL.engine=eng;return eng}
    catch(e){hideProgress();LOCAL.loading=null;LOCAL.failed=true;console.warn("Bloom local AI:",e);
      showProgress("Valentina's free AI couldn't start on this device. The free grammar checker still works.");setTimeout(hideProgress,6000);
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
  return askLocal(prompt);
}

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

const caps={tts:makeTTS(),dictation:makeDictation(),sample};
window.claude={use:name=>new Promise(res=>setTimeout(()=>res(caps[name]||null),0))};
})();

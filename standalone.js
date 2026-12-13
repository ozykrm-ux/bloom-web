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
function makeDictation(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return null;
  let rec=null,want=false,stopWait=[],H={p:[],f:[],s:[]},denied=false;
  const fire=(k,a)=>H[k].forEach(f=>{try{f(a)}catch(e){}});
  function start(){
    if(denied)return Promise.reject({code:"not_granted"});
    if(rec)return Promise.reject({code:"busy"});
    return new Promise((resolve,reject)=>{
      const r=new SR();rec=r;want=true;let started=false,reason="stopped";
      r.lang="en-US";r.continuous=true;r.interimResults=true;
      r.onstart=()=>{started=true;fire("s",{state:"listening"});resolve()};
      r.onresult=e=>{let part="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim();
        if(e.results[i].isFinal){if(t)fire("f",{text:t})}else part+=(part?" ":"")+t}
        if(part)fire("p",{text:part})};
      r.onerror=e=>{const c=e.error;
        if(c==="not-allowed"||c==="service-not-allowed"){denied=c==="not-allowed";reason="not_granted";if(!started)reject({code:"not_granted"})}
        else if(c==="no-speech"||c==="aborted"){reason=c==="aborted"?"stopped":"no_speech"}
        else{reason="error";if(!started)reject({code:"other",message:c})}};
      r.onend=()=>{
        // Chrome ends a session after a pause; keep listening until the learner presses Stop
        if(want&&started&&reason!=="not_granted"&&reason!=="error"){try{r.start();return}catch(e){}}
        rec=null;want=false;fire("s",{state:"idle",reason});const w=stopWait;stopWait=[];w.forEach(f=>f())};
      try{r.start()}catch(e){rec=null;reject({code:"other",message:String(e)})}
    })}
  return {start,
    stop(){if(!rec)return Promise.resolve();want=false;const p=new Promise(r=>stopWait.push(r));try{rec.stop()}catch(e){}return p},
    onPartial(f){H.p.push(f)},onFinal(f){H.f.push(f)},onState(f){H.s.push(f)}};
}

/* ---------- AI (through this site's /api/ask) ---------- */
async function sample(prompt,opts){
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

// The AI tutor exists only where the site has its /api/ask server (e.g. Vercel). A GET there answers 405.
const aiReady=fetch("/api/ask",{method:"GET"}).then(r=>r.status===405).catch(()=>false);
const caps={tts:makeTTS(),dictation:makeDictation()};
window.claude={use:name=>name==="sample"?aiReady.then(ok=>ok?sample:null):new Promise(res=>setTimeout(()=>res(caps[name]||null),0))};
})();

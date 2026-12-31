/* Bloom · learning layer: cloud save (private GitHub gist), score log, spaced review, Learning Profile.
   Loaded after the main script, so it uses its globals: S, save, panel, say, esc, toast, speak, SPK, petal, micBtn, bindMic, norm, diffWords, ask, aiErr, V, STEPS, today, $. */
(function(){
"use strict";
const B=window.__B;if(!B)return;
const S=B.S,save=B.save,{panel,say,esc,toast,speak,SPK,petal,micBtn,bindMic,norm,diffWords,ask,aiErr,V,STEPS,today,$}=B;
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const DAY=864e5,now=()=>Date.now();
S.log=S.log||[];S.weak=S.weak||{};S.days=S.days||{};S.notes=S.notes||[];S.deck=S.deck||{};
if(S.lastDay)S.days[S.lastDay]=1;Object.keys(S.phr||{}).forEach(d=>S.days[d]=1);

/* ---------- styles ---------- */
const css=document.createElement("style");css.textContent=`
#lpBg{position:fixed;inset:0;z-index:60;background:rgba(30,12,40,.55);display:grid;place-items:center;padding:16px}
#lpBox{background:#fffaf3;color:#3a2050;border-radius:22px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:22px;box-shadow:0 20px 60px rgba(40,10,50,.45);font:15px/1.6 Nunito,system-ui,sans-serif}
#lpBox h3{margin:0 0 8px;font:800 20px Nunito}#lpBox ol{padding-inline-start:22px;margin:8px 0}#lpBox li{margin:6px 0}
#lpBox input{width:100%;box-sizing:border-box;padding:11px 14px;border-radius:12px;border:2px solid #e5d3ee;font:15px monospace;margin:8px 0}
#lpBox .ar{direction:rtl;text-align:right}#lpBox a{color:#c2185b;font-weight:800}
.lp-sk{display:grid;grid-template-columns:120px 1fr 48px;align-items:center;gap:10px;margin:8px 0}
.lp-bar{height:12px;border-radius:99px;background:#f1e4ef;overflow:hidden}.lp-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#f6a5c0,#d8487a)}
.lp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin:10px 0}
.lp-grid div{background:#fff;border-radius:16px;padding:10px 12px;box-shadow:0 2px 10px rgba(120,40,90,.08)}.lp-grid b{display:block;font-size:22px}
.lp-up{color:#2e8b57;font-weight:800}.lp-down{color:#c2185b;font-weight:800}
.orb .lpn{min-width:20px;height:20px;border-radius:99px;background:#d8487a;color:#fff;font-size:12px;display:grid;place-items:center;padding:0 5px}
.lp-cat{margin:10px 0;padding:10px 12px;background:#fff;border-radius:14px}
.lp-cloud{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border-radius:14px;background:#eef6ff;margin:0 0 12px}
`;document.head.appendChild(css);

/* ---------- score log (hooks call this) ---------- */
const STOP=new Set("a an the and or but to of in on at for with is are was were be been am i you he she it we they my your her his its our their me him us them this that these those so do does did not no yes".split(" "));
window.BloomLog=function(k,v,missing){const d=today();S.days[d]=1;S.log.push({t:now(),d,k,v:Math.round(v)});if(S.log.length>3000)S.log=S.log.slice(-3000);
  if(k==="shadow"||k==="talk")(missing||[]).forEach(w=>{w=String(w).toLowerCase();if(w.length>2&&!STOP.has(w))S.weak[w]=(S.weak[w]||0)+1});
  const ws=Object.keys(S.weak);if(ws.length>400)ws.sort((a,b)=>S.weak[a]-S.weak[b]).slice(0,ws.length-400).forEach(w=>delete S.weak[w]);
  save()};

/* ---------- spaced review ---------- */
// cards: words (S.deck) and mistakes (S.notes). Each has n (reviews in a row), iv (days), e (ease), due (ms).
function sched(c,grade){c.e=c.e||2.5;c.iv=c.iv||0;
  if(grade===0){c.n=0;c.iv=0;c.e=Math.max(1.3,c.e-.2);c.due=now()+10*6e4;return}
  if(grade===1){c.e=Math.max(1.3,c.e-.15);c.iv=Math.max(1,c.iv*1.2)}
  else if(grade===2){c.iv=c.n>=2?c.iv*c.e:c.n===1?3:1}
  else{c.e+=.15;c.iv=c.n>=2?c.iv*c.e*1.3:c.n===1?5:3}
  c.n=(c.n||0)+1;c.iv=Math.min(180,Math.round(c.iv*10)/10);c.due=now()+c.iv*DAY;c.last=now()}
const noteKey=m=>m.w+"→"+m.r;
function dueCards(){const t=now(),out=[];
  Object.keys(S.deck).forEach(w=>{if((S.deck[w].due||0)<=t)out.push({type:"word",w,c:S.deck[w]})});
  S.notes.forEach(m=>{if(m.due==null)m.due=(m.t||0)+DAY;if(m.due<=t&&!m.off)out.push({type:"mist",w:noteKey(m),c:m})});
  return out}
function dueCount(){return dueCards().length}
function knownWords(){return Object.keys(S.deck).filter(w=>(S.deck[w].iv||0)>=7||(S.deck[w].n||0)>=3)}

function review(){const cards=dueCards().sort(()=>Math.random()-.5);
  // new mistakes first: they matter most
  cards.sort((a,b)=>(a.c.n||0)-(b.c.n||0));
  const list=cards.slice(0,20);let i=0,right=0;
  const head=()=>`<div class="row" style="margin:0 0 10px"><span class="muted">${Math.min(i+1,list.length)} / ${list.length}</span><span class="muted">${dueCount()} due in all</span></div>`;
  const back=()=>profile();
  if(!list.length){panel("Today's review",say("Nothing to review right now. Every word and mistake is resting until its day comes. Learn a lesson, then come back tomorrow.")+
    `<div class="row"><button class="btn" id="rvP">My learning profile</button></div>`,back);$("rvP").onclick=profile;return}
  const next=()=>{if(i>=list.length){refreshHud();panel("Today's review",say(`Done, darling! ${right} of ${list.length} right. Each one now comes back a little later.`)+
      `<div class="row"><button class="btn ghost" id="rvMore">Review more</button><button class="btn" id="rvP">My learning profile</button></div>`,back);
      $("rvMore").onclick=review;$("rvP").onclick=profile;return}
    const it=list[i];
    if(it.type==="word"){const d=it.c;
      panel("Today's review",head()+say("Say the meaning out loud, then flip. Be honest!")+
       `<div class="flash"><div class="big">${esc(it.w)}</div><div id="back" class="hide"><p>${esc(d.m||"")}</p>${d.ex?`<p class="muted">${esc(d.ex)}</p>`:""}</div></div>
       <div class="row"><button class="spk" id="rvS" aria-label="Listen">${SPK}</button><span style="display:flex;gap:8px;flex-wrap:wrap" id="rvB"><button class="btn" id="rvFlip">Flip</button></span></div>`,back);
      $("rvS").onclick=()=>speak(it.w+". "+(d.ex||""),.9);
      $("rvFlip").onclick=()=>{$("back").classList.remove("hide");
        $("rvB").innerHTML=[["Again",0],["Hard",1],["Good",2],["Easy",3]].map(([l,g])=>`<button class="btn${g?"":" ghost"}" data-g="${g}">${l}</button>`).join("");
        document.querySelectorAll("#rvB [data-g]").forEach(b=>b.onclick=()=>{const g=+b.dataset.g;sched(d,g);if(g)right++;if(g)petal(1,b);else save();
          window.BloomLog("review",g?100:0);i++;next()})}}
    else{const m=it.c;
      panel("Today's review",head()+say("This sentence has a mistake you made. Say or write it correctly.")+
       `<div class="card"><p class="q" style="margin:0"><s>${esc(m.w)}</s></p></div>
       <textarea id="rvT" placeholder="The correct sentence…" style="min-height:70px"></textarea>
       <div class="row">${micBtn("rvMic")}<button class="btn" id="rvC">Check</button></div><div id="rvF"></div>`,back);
      let base="";const ta=$("rvT");
      try{bindMic($("rvMic"),{onStart:()=>{base=ta.value.trim()},onPartial:t=>{ta.value=(base+" "+t).trim()},onFinal:t=>{base=(base+" "+t).trim();ta.value=base}})}catch(e){}
      ta.oninput=()=>{base=ta.value};
      $("rvC").onclick=()=>{const txt=ta.value.trim();if(!txt){toast("Say it or write it first.");return}
        const r=diffWords(m.r,txt),ok=r.pct>=85;
        $("rvF").innerHTML=`<div class="fb ${ok?"good":""}"><b>${ok?"Yes! That's right.":"Not yet. Here is the right way:"}</b>
          <p style="margin:6px 0"><ins>${esc(m.r)}</ins> <button class="spk" id="rvSay" aria-label="Listen">${SPK}</button></p><div class="muted">${esc(m.why||"")}</div></div>
          <div class="row"><span></span><span style="display:flex;gap:8px">${ok?`<button class="btn ghost" id="rvHard">That was hard</button><button class="btn" id="rvGood">Next</button>`:`<button class="btn" id="rvAgain">Next</button>`}</span></div>`;
        $("rvSay").onclick=()=>speak(m.r,.9);$("rvC").disabled=true;
        const go=g=>{sched(m,g);if(g){right++;petal(1,$("rvF"))}else save();window.BloomLog("review",g?100:0);i++;next()};
        if(ok){$("rvGood").onclick=()=>go(2);$("rvHard").onclick=()=>go(1)}else $("rvAgain").onclick=()=>go(0)}}};
  next()}

/* ---------- mistakes → grammar areas ---------- */
const PREP=new Set("in on at to for from with about of by into onto over under between during without through across after before".split(" "));
const CATS=[
 ["articles","Articles (a, an, the)","Use a/an for one thing we meet first, the for a thing we both know."],
 ["preps","Prepositions (in, on, at, to…)","Small words that go with verbs and places. Learn them in chunks: 'good at', 'listen to'."],
 ["tense","Verb tenses","Past for finished actions, present simple for habits, present perfect for life experience."],
 ["agree","He/she + verb (-s)","With he, she, it in the present simple, the verb gets -s: she walks, he has."],
 ["plural","Plurals and countable nouns","One woman, two women. Some words have no plural: advice, information."],
 ["order","Word order","English likes: who + verb + what + where + when."],
 ["qneg","Questions and negatives","Use do/does/did: Do you like…? She doesn't walk…"],
 ["pron","Pronouns","he/she/it, him/her, his/her, and don't drop 'it' or 'I'."],
 ["words","Word choice","Some words translate from Arabic but sound strange in English. Keep the natural phrase."],
 ["spell","Spelling","Look at the word, say it, write it once more."],
 ["other","Other","Mixed small mistakes."]];
function catOf(m){const a=norm(m.w),b=norm(m.r),why=String(m.why||"").toLowerCase();
  const rem=a.filter(x=>!b.includes(x)),add=b.filter(x=>!a.includes(x)),diff=rem.concat(add);
  if(diff.length&&diff.every(x=>x==="a"||x==="an"||x==="the")||/\barticle/.test(why))return"articles";
  if(diff.length&&diff.every(x=>PREP.has(x))||/preposition/.test(why))return"preps";
  if(/third person|he\/she|subject.verb|agreement|singular verb|add -?s\b|needs? -?s\b|verb with -s/.test(why))return"agree";
  if(/tense|past|present|future|perfect|continuous|progressive|-ed\b|verb form|infinitive|gerund|-ing/.test(why))return"tense";
  if(/plural|countable|uncountable/.test(why))return"plural";
  if(/order/.test(why))return"order";
  if(/question|negative|don't|doesn't|didn't|auxiliary|\bdo\b|\bdoes\b/.test(why))return"qneg";
  if(/pronoun|possessive|object|subject/.test(why))return"pron";
  if(/spell|typo/.test(why))return"spell";
  if(/word|natural|meaning|vocabulary|collocation|phrase|translat|arabic|sounds|say/.test(why))return"words";
  return"other"}

/* ---------- Learning Profile ---------- */
const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
function allShadow(){const out=[];Object.values(S.sh||{}).forEach(st=>{Object.values(st.att||{}).forEach(a=>(a.tries||[]).forEach(p=>out.push(p)))});return out}
function allTalk(){const out=[];Object.values(S.sh||{}).forEach(st=>((st.talk||{}).tries||[]).forEach(p=>out.push(p)));return out}
function quizAcc(){let ok=0,n=0;V.forEach(v=>(v.quiz||[]).forEach((q,i)=>{const a=S.ans[v.id+"q"+i];if(a!==undefined){n++;if(a===q[2])ok++}}));
  return n?Math.round(ok/n*100):null}
function trend(k){const xs=S.log.filter(x=>x.k===k);if(xs.length<6)return null;const h=Math.floor(xs.length/2);
  return avg(xs.slice(h).map(x=>x.v))-avg(xs.slice(0,h).map(x=>x.v))}
function spark(k){const by={};S.log.filter(x=>x.k===k).forEach(x=>{(by[x.d]=by[x.d]||[]).push(x.v)});const ds=Object.keys(by).sort().slice(-14);
  if(ds.length<2)return"";const pts=ds.map((d,i)=>[i/(ds.length-1)*100,30-avg(by[d])/100*28]);
  return`<svg viewBox="-2 0 104 32" width="100%" height="34" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#d8487a" stroke-width="2" vector-effect="non-scaling-stroke" points="${pts.map(p=>p.join(",")).join(" ")}"/></svg>`}
function skillRow(label,val,k){const t=k?trend(k):null;
  return`<div class="lp-sk"><b>${label}</b><div><div class="lp-bar"><i style="width:${val||0}%"></i></div>${k?spark(k):""}</div><span>${val==null?"–":val+"%"}${t==null?"":`<br><small class="${t>=0?"lp-up":"lp-down"}">${t>=0?"▲":"▼"} ${Math.abs(t)}</small>`}</span></div>`}
function lessonWords(){const out={};V.forEach(v=>{if((S.done[v.id]||{}).lesson)(v.words||[]).forEach(w=>{if(w&&w[0])out[w[0]]=w[1]||""})});
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!/^bloom-gen-/.test(k))continue;const id=k.slice(10);if(!(S.done[id]||{}).lesson)continue;
    try{const o=JSON.parse(localStorage.getItem(k));(o.words||[]).forEach(w=>{const x=Array.isArray(w)?w:[w.w,w.means||w.m];if(x[0])out[x[0]]=x[1]||""})}catch(e){}}
  return out}

function profile(){const done=Object.keys(S.done),lessons=done.filter(id=>STEPS.every(([s])=>S.done[id][s])).length,steps=done.reduce((n,id)=>n+Object.keys(S.done[id]).length,0);
  const days=Math.max(Object.keys(S.days).length,S.streak||1),words=Object.keys(S.deck),known=knownWords(),lw=lessonWords(),notIn=Object.keys(lw).filter(w=>!S.deck[w]);
  const sh=allShadow(),tk=allTalk(),sp=S.log.filter(x=>x.k==="speak").map(x=>x.v),rv=S.log.filter(x=>x.k==="review").map(x=>x.v);
  const cats={};S.notes.forEach(m=>{const c=catOf(m);(cats[c]=cats[c]||[]).push(m)});
  const order=CATS.filter(c=>cats[c[0]]).sort((a,b)=>cats[b[0]].length-cats[a[0]].length);
  const top=order.filter(c=>c[0]!=="other"&&c[0]!=="spell").slice(0,3);
  const weak=Object.keys(S.weak).filter(w=>S.weak[w]>=2).sort((a,b)=>S.weak[b]-S.weak[a]).slice(0,14);
  const due=dueCount(),max=order.length?cats[order[0][0]].length:1;
  panel("My learning profile",
   cloudBar()+(S.level?`<div class="lp-cloud" style="background:#fff0f5"><span class="lvp lv-${S.level.lvl}" style="font-size:16px;padding:4px 12px">${S.level.lvl}</span><span style="flex:1">My level · tested ${ago(S.level.at)}</span><button class="btn ghost" id="lpPath">My path</button></div>`:`<div class="lp-cloud" style="background:#fff0f5"><span style="font-size:22px">🧭</span><span style="flex:1"><b>Find your level</b> (5 minutes), and your path starts with the lessons that fit you.</span><button class="btn" id="lpPath">Take the test</button></div>`)+
   `<div class="lp-grid"><div><b>${lessons}</b>lessons complete</div><div><b>${steps}</b>stations done</div><div><b>${days}</b>days studied</div><div><b>${S.streak||1}🔥</b>day streak</div></div>`+
   `<div class="card"><div class="row" style="margin:0"><h4 style="margin:0">Today's review</h4><button class="btn" id="lpRv">${due?`Review ${Math.min(20,due)} now`:"All caught up"}</button></div>
     <p class="muted" style="margin:6px 0 0">${due} cards are due: words you saved and mistakes you made. Each comes back just before you would forget it.</p></div>`+
   `<div class="card"><h4>My skills</h4>
     ${skillRow("Shadowing",avg(sh.slice(-40)),"shadow")}${skillRow("Whole talk",avg(tk.slice(-8)),"talk")}${skillRow("Speaking",avg(sp.slice(-6)),"speak")}${skillRow("Understanding",quizAcc(),"quiz")}${skillRow("Memory",avg(rv.slice(-60)),"review")}
     <p class="muted" style="margin:6px 0 0">Shadowing and whole talk: how many words came out clear. Speaking: Valentina's score. Understanding: right answers in Check. Memory: right answers in review. ▲▼ compares your newer tries with your older ones.</p></div>`+
   `<div class="card"><h4>My words</h4><div class="lp-grid"><div><b>${known.length}</b>I know well</div><div><b>${words.length-known.length}</b>still learning</div><div><b>${Object.keys(lw).length}</b>met in my lessons</div></div>
     ${known.length?`<p style="margin:4px 0">${known.slice(0,40).map(w=>`<span class="pill">${esc(w)}</span>`).join(" ")}</p>`:""}
     ${notIn.length?`<div class="row"><span class="muted">${notIn.length} words from finished lessons are not in your review yet.</span><button class="btn ghost" id="lpAdd">Add them</button></div>`:""}</div>`+
   `<div class="card"><h4>Grammar to strengthen</h4>${top.length?top.map((c,i)=>`<p style="margin:6px 0"><b>${i+1}. ${c[1]}</b> <span class="muted">(${cats[c[0]].length} mistake${cats[c[0]].length>1?"s":""})</span><br>${c[2]}</p>`).join("")+
       `<div class="row"><span></span><button class="btn" id="lpPlan">Ask Valentina for a plan</button></div><div id="lpPlanOut"></div>`
     :`<p class="muted">No mistakes saved yet. When you speak and play scenes, your corrections come here and I find the patterns.</p>`}</div>`+
   (order.length?`<div class="card"><h4>My mistakes, by type</h4>${order.map(c=>`<div class="lp-cat"><div class="lp-sk" style="grid-template-columns:1fr 120px 30px;margin:0"><b>${c[1]}</b><div class="lp-bar"><i style="width:${Math.round(cats[c[0]].length/max*100)}%"></i></div><span>${cats[c[0]].length}</span></div>
       ${cats[c[0]].slice(0,2).map(m=>`<div class="muted"><s>${esc(m.w)}</s> → <ins>${esc(m.r)}</ins></div>`).join("")}</div>`).join("")}</div>`:"")+
   `<div class="card"><h4>Words that don't come out clearly</h4>${weak.length?`<p class="muted" style="margin:0 0 6px">The mic missed these words again and again when you shadowed. Listen, then say each one three times.</p>
       <p>${weak.map(w=>`<button class="pill" data-say="${esc(w)}" style="cursor:pointer">🔊 ${esc(w)} <small>×${S.weak[w]}</small></button>`).join(" ")}</p>`
     :`<p class="muted">Shadow a few lines, and the words that are hard to hear in your voice will show here.</p>`}</div>`,null);
  $("lpRv").onclick=review;if($("lpPath"))$("lpPath").onclick=()=>S.level?path():placement();
  if($("lpAdd"))$("lpAdd").onclick=()=>{notIn.forEach(w=>S.deck[w]={m:lw[w],ex:"",n:0,due:0});save();toast(notIn.length+" words added to your review.");refreshHud();profile()};
  document.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>speak(b.dataset.say,.8));
  if($("lpPlan"))$("lpPlan").onclick=async()=>{const out=$("lpPlanOut");out.innerHTML=`<div class="fb">Valentina is reading your mistakes…</div>`;
    const sample=S.notes.slice(0,60).map(m=>`- "${m.w}" → "${m.r}" (${m.why||""})`).join("\n");
    const prompt=`You are Valentina, a warm, honest English teacher. Your student is an Egyptian woman (A2-B1). These are her real mistakes, newest first:
${sample}
Find the 3 patterns that hurt her English most. For each: name the rule, explain it in very simple English (2 sentences), give 2 correct example sentences about elegance, walking or daily life, and 3 short practice sentences with a gap "___" for her to fill (put the answers separately).
JSON only: {"focus":[{"rule":"","explain":"","examples":["",""],"practice":["","",""],"answers":["","",""]}]}`;
    try{const r=await ask(prompt,"default");S.plan={at:now(),focus:r.focus||[]};save();out.innerHTML=planHtml(S.plan)}
    catch(e){out.innerHTML=`<div class="fb">${esc(typeof aiErr==="function"?aiErr(e):"Valentina couldn't answer now. Try again.")}</div>`}};
  if(S.plan&&$("lpPlanOut"))$("lpPlanOut").innerHTML=planHtml(S.plan);
  bindCloud()}
function planHtml(p){return(p.focus||[]).map(f=>`<div class="box lilac" style="margin:10px 0"><b>${esc(f.rule)}</b><p style="margin:4px 0">${esc(f.explain)}</p>
  ${(f.examples||[]).map(x=>`<div>✓ ${esc(x)}</div>`).join("")}<p style="margin:8px 0 2px"><b>Practice:</b></p>${(f.practice||[]).map(x=>`<div>• ${esc(x)}</div>`).join("")}
  <details><summary>Answers</summary>${(f.answers||[]).map(x=>`<div>${esc(x)}</div>`).join("")}</details></div>`).join("")}

/* ---------- cloud save: a private gist on her own GitHub ---------- */
const GH="https://api.github.com",TK="bloom-gh-token",GID="bloom-gist-id",PFILE="bloom-progress.json";
const Cloud={state:"off",at:+LS.get("bloom-sync-at")||0,err:"",timer:null,busy:false,lessonsSig:LS.get("bloom-sync-lsig")||""};
const gh=(path,opt={})=>fetch(GH+path,Object.assign({},opt,{headers:Object.assign({"Authorization":"Bearer "+LS.get(TK),"Accept":"application/vnd.github+json"},opt.body?{"Content-Type":"application/json"}:{})}))
  .then(async r=>{if(r.status===401){const e=new Error("bad_token");e.code="bad_token";throw e}if(!r.ok){const e=new Error("http "+r.status);e.code="http";throw e}return r.status===204?null:r.json()});
function lessonsFiles(){const all={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^bloom-gen-/.test(k))all[k]=localStorage.getItem(k)}
  const keys=Object.keys(all).sort(),files={};let part=1,cur={},size=0;
  keys.forEach(k=>{const n=all[k].length+k.length+8;if(size+n>800000&&size){files["bloom-lessons-"+part+".json"]=cur;part++;cur={};size=0}cur[k]=all[k];size+=n});
  if(size)files["bloom-lessons-"+part+".json"]=cur;
  return{files,sig:keys.length+":"+keys.reduce((n,k)=>n+all[k].length,0)}}
function progressBody(){const o=JSON.parse(JSON.stringify(S));delete o.bd;o.savedAt=now();return JSON.stringify(o)}
function merge(L,R){if(!R||typeof R!=="object")return L;const out=Object.assign({},R,L);
  out.petals=Math.max(L.petals||0,R.petals||0);
  out.done={};new Set([...Object.keys(L.done||{}),...Object.keys(R.done||{})]).forEach(id=>out.done[id]=Object.assign({},(R.done||{})[id],(L.done||{})[id]));
  out.ans=Object.assign({},R.ans,L.ans);out.ach=Object.assign({},R.ach,L.ach);out.days=Object.assign({},R.days,L.days);out.phr=Object.assign({},R.phr,L.phr);
  out.stats={};new Set([...Object.keys(L.stats||{}),...Object.keys(R.stats||{})]).forEach(k=>out.stats[k]=Math.max((L.stats||{})[k]||0,(R.stats||{})[k]||0));
  out.weak={};new Set([...Object.keys(L.weak||{}),...Object.keys(R.weak||{})]).forEach(k=>out.weak[k]=Math.max((L.weak||{})[k]||0,(R.weak||{})[k]||0));
  out.deck={};new Set([...Object.keys(L.deck||{}),...Object.keys(R.deck||{})]).forEach(w=>{const a=(L.deck||{})[w],b=(R.deck||{})[w];out.deck[w]=!a?b:!b?a:((b.last||0)>(a.last||0)?b:a)});
  const nm={};(R.notes||[]).concat(L.notes||[]).forEach(m=>{const k=noteKey(m)+"|"+(m.t||0);const o=nm[k];if(!o||(m.last||0)>=(o.last||0))nm[k]=m});
  out.notes=Object.values(nm).sort((a,b)=>(b.t||0)-(a.t||0)).slice(0,300);
  const lm={};(R.log||[]).concat(L.log||[]).forEach(x=>lm[x.t+x.k]=x);out.log=Object.values(lm).sort((a,b)=>a.t-b.t).slice(-3000);
  out.sh=Object.assign({},R.sh);Object.keys(L.sh||{}).forEach(id=>{const a=L.sh[id],b=(R.sh||{})[id];if(!b){out.sh[id]=a;return}
    const att=Object.assign({},b.att);Object.keys(a.att||{}).forEach(k=>{const x=a.att[k],y=(b.att||{})[k];att[k]=!y||(x.tries||[]).length>=(y.tries||[]).length?x:y});
    out.sh[id]=Object.assign({},b,a,{att,talk:((a.talk||{}).tries||[]).length>=((b.talk||{}).tries||[]).length?a.talk:b.talk})});
  if((R.lastDay||"")>(L.lastDay||"")){out.lastDay=R.lastDay;out.streak=R.streak}
  if(L.arch==null&&R.arch!=null)out.arch=R.arch;if(!L.name&&R.name)out.name=R.name;
  return out}
async function findGist(){const id=LS.get(GID);if(id){try{return await gh("/gists/"+id)}catch(e){if(e.code==="bad_token")throw e}}
  for(let p=1;p<=5;p++){const list=await gh("/gists?per_page=100&page="+p);const g=list.find(x=>x.files&&x.files[PFILE]);if(g){LS.set(GID,g.id);return gh("/gists/"+g.id)}if(list.length<100)break}
  return null}
async function fileText(f){if(!f)return null;if(!f.truncated)return f.content;const r=await fetch(f.raw_url);return r.ok?r.text():null}
async function absorb(g){const before=JSON.stringify(S);let R=null;try{R=JSON.parse(await fileText(g.files[PFILE]))}catch(e){}
  let newLessons=0;for(const name of Object.keys(g.files).filter(n=>/^bloom-lessons-\d+\.json$/.test(n))){
    try{const o=JSON.parse(await fileText(g.files[name]));Object.keys(o).forEach(k=>{if(!LS.get(k)){LS.set(k,o[k]);newLessons++}})}catch(e){}}
  if(R){const M=merge(S,R);Object.keys(S).forEach(k=>delete S[k]);Object.assign(S,M);try{localStorage.setItem("bloom-v1",JSON.stringify(S))}catch(e){}}
  return JSON.stringify(S)!==before||newLessons>0}
async function pull(first){if(!LS.get(TK)||Cloud.busy)return;Cloud.busy=true;setCloud("sync");
  try{const g=await findGist();
    if(!g){await create();return}
    const changed=await absorb(g);
    if(changed){if(first&&!sessionStorage.getItem("bloom-pulled")){sessionStorage.setItem("bloom-pulled","1");location.reload();return}
      $("petals").textContent=S.petals;refreshHud()}
    await write()}
  catch(e){fail(e)}finally{Cloud.busy=false}}
async function create(){const lf=lessonsFiles(),files={[PFILE]:{content:progressBody()}};Object.keys(lf.files).forEach(n=>files[n]={content:JSON.stringify(lf.files[n])});
  const g=await gh("/gists",{method:"POST",body:JSON.stringify({description:"Bloom · my English progress (private)",public:false,files})});
  LS.set(GID,g.id);Cloud.lessonsSig=lf.sig;LS.set("bloom-sync-lsig",lf.sig);done()}
async function push(){if(!LS.get(TK)||!LS.get(GID))return;if(Cloud.busy){clearTimeout(Cloud.timer);Cloud.timer=setTimeout(push,4000);return}Cloud.busy=true;setCloud("sync");
  try{const g=await gh("/gists/"+LS.get(GID));if(await absorb(g)){$("petals").textContent=S.petals;refreshHud()}await write()}
  catch(e){if(e&&e.code==="http"&&/404/.test(e.message)){LS.set(GID,null);Cloud.busy=false;return pull(false)}fail(e)}finally{Cloud.busy=false}}
async function write(){const files={[PFILE]:{content:progressBody()}};const lf=lessonsFiles();
  if(lf.sig!==Cloud.lessonsSig){Object.keys(lf.files).forEach(n=>files[n]={content:JSON.stringify(lf.files[n])})}
  await gh("/gists/"+LS.get(GID),{method:"PATCH",body:JSON.stringify({files})});
  if(lf.sig!==Cloud.lessonsSig){Cloud.lessonsSig=lf.sig;LS.set("bloom-sync-lsig",lf.sig)}
  done()}
function done(){Cloud.at=now();LS.set("bloom-sync-at",String(Cloud.at));Cloud.err="";setCloud("ok")}
function fail(e){if(e&&e.code==="bad_token"){LS.set(TK,null);Cloud.err="GitHub said the key is not valid any more. Turn cloud save on again.";setCloud("off");toast("Cloud save stopped: the GitHub key isn't valid any more.");return}
  Cloud.err=navigator.onLine===false?"You're offline. I'll save when you're back.":"Couldn't reach GitHub. I'll try again soon.";setCloud("err")}
function setCloud(s){Cloud.state=s;const el=$("lpCloud");if(el)el.outerHTML=cloudBar(),bindCloud();refreshHud()}
function ago(t){if(!t)return"never";const m=Math.round((now()-t)/6e4);return m<1?"just now":m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" days ago"}
function cloudBar(){const on=!!LS.get(TK);
  return`<div class="lp-cloud" id="lpCloud"><span style="font-size:22px">${on?(Cloud.state==="err"?"⚠️":"☁️"):"🌧️"}</span><span style="flex:1">${on?
    (Cloud.state==="sync"?"Saving to your GitHub…":Cloud.state==="err"?esc(Cloud.err):"Saved to your GitHub · "+ago(Cloud.at)+". Open Bloom on any device and your progress is there.")
    :`<b>Cloud save is off.</b> If this browser clears its data, your progress is lost.${Cloud.err?"<br>"+esc(Cloud.err):""}`}</span>
    ${on?`<button class="btn ghost" id="lpSyncNow">Sync now</button>`:`<button class="btn" id="lpCloudOn">Turn on cloud save</button>`}</div>`}
function bindCloud(){if($("lpCloudOn"))$("lpCloudOn").onclick=cloudSetup;if($("lpSyncNow"))$("lpSyncNow").onclick=()=>pull(false)}
function cloudSetup(){const bg=document.createElement("div");bg.id="lpBg";
  bg.innerHTML=`<div id="lpBox" role="dialog" aria-modal="true" aria-labelledby="lpH"><h3 id="lpH">☁️ Cloud save</h3>
  <div class="ar">تقدمك هيتحفظ في ملف خاص (Gist سري) على حساب GitHub بتاعك، ويرجع لوحده على أي جهاز أو متصفح. محتاجين مفتاح مرة واحدة بس:
  <ol><li>افتحي <a href="https://github.com/settings/tokens/new?scopes=gist&description=Bloom%20cloud%20save" target="_blank" rel="noopener">الصفحة دي</a> (هتلاقي <b>gist</b> متعلم عليه لوحده).</li>
  <li>في <b>Expiration</b> اختاري <b>No expiration</b>.</li><li>انزلي تحت واضغطي <b>Generate token</b>.</li><li>انسخي الكود اللي بيبدأ بـ <b>ghp_</b> والزقيه هنا.</li></ol>
  المفتاح ده بيفتح الـ Gists بس، مش باقي حسابك، وبيفضل في المتصفح ده بس.</div>
  <input id="lpTok" placeholder="ghp_…" autocomplete="off" spellcheck="false" aria-label="GitHub key"><div id="lpMsg" class="muted"></div>
  <div class="row" style="margin-top:10px"><button class="btn ghost" id="lpNo">Not now</button><button class="btn" id="lpOk">Save</button></div></div>`;
  document.body.appendChild(bg);const close=()=>bg.remove();$("lpNo").onclick=close;bg.onclick=e=>{if(e.target===bg)close()};$("lpTok").focus();
  $("lpOk").onclick=async()=>{const raw=$("lpTok").value;const tok=(raw.match(/[^\s"'`<>]+/g)||[]).sort((a,b)=>b.length-a.length)[0]||"";
    if(tok.length<20){$("lpMsg").textContent="That doesn't look like a GitHub key. Copy the whole code that starts with ghp_.";return}
    $("lpMsg").textContent="Checking with GitHub…";$("lpOk").disabled=true;
    try{const r=await fetch(GH+"/user",{headers:{"Authorization":"Bearer "+tok,"Accept":"application/vnd.github+json"}});
      if(r.status===401){$("lpMsg").textContent="GitHub says this key isn't valid. Make a new one and copy all of it.";$("lpOk").disabled=false;return}
      const sc=r.headers.get("x-oauth-scopes");if(sc!=null&&sc!==""&&!/\bgist\b/.test(sc)){$("lpMsg").textContent="This key can't save gists. Make a new one with the gist box ticked.";$("lpOk").disabled=false;return}
      if(!r.ok)throw new Error("http");
      LS.set(TK,tok);Cloud.err="";close();toast("Cloud save is on ☁️");await pull(false);if($("lpCloud"))profile()}
    catch(e){$("lpMsg").textContent="I couldn't reach GitHub. Check the internet and try again.";$("lpOk").disabled=false}}}
window.BloomCloud={setup:cloudSetup,pull:()=>pull(false),push:()=>push(),off:()=>{LS.set(TK,null);LS.set(GID,null);setCloud("off")}};

// every save also goes to the cloud, a few seconds later
B.hookSave(()=>{if(LS.get(TK)){clearTimeout(Cloud.timer);Cloud.timer=setTimeout(()=>push(),4000)}refreshHudSoon()});
document.addEventListener("visibilitychange",()=>{if(!LS.get(TK))return;
  if(document.visibilityState==="hidden"&&Cloud.timer){clearTimeout(Cloud.timer);Cloud.timer=null;
    try{fetch(GH+"/gists/"+LS.get(GID),{method:"PATCH",keepalive:true,headers:{"Authorization":"Bearer "+LS.get(TK),"Accept":"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({files:{[PFILE]:{content:progressBody()}}})})}catch(e){}}
  else if(document.visibilityState==="visible"&&now()-Cloud.at>120000)pull(false)});
window.addEventListener("online",()=>{if(LS.get(TK))push()});


/* ---------- levels: placement test and paths ---------- */
const LEVELS=["A1","A2","B1","B2","C1"],LVINFO={A1:"Beginner",A2:"Elementary",B1:"Intermediate",B2:"Upper intermediate",C1:"Advanced"};
const lvlOf=id=>((window.BLOOM_LEVELS||{})[id]||["B1",9])[0],diffOf=id=>((window.BLOOM_LEVELS||{})[id]||["B1",9])[1];
window.BloomLvlPill=id=>`<span class="lvp lv-${lvlOf(id)}">${lvlOf(id)}</span>`;
const css2=document.createElement("style");css2.textContent=`
.lvp{display:inline-block;font:800 11px Nunito;padding:1px 7px;border-radius:99px;margin-inline-start:6px;vertical-align:middle;color:#fff;background:#b9a3d6}
.lv-A1,.lv-A2{background:#5fb48a}.lv-B1{background:#e0a03a}.lv-B2{background:#d8487a}.lv-C1{background:#7b4bb7}
.pt-opts{display:grid;gap:8px;margin:10px 0}.pt-opts button{text-align:start;padding:12px 14px;border-radius:14px;border:2px solid #eadcf0;background:#fff;font:600 15px Nunito;color:#3a2050;cursor:pointer}
.pt-opts button:hover{border-color:#d8487a}.pt-dots{display:flex;gap:6px;margin:6px 0 12px}.pt-dots i{width:10px;height:10px;border-radius:50%;background:#eadcf0}.pt-dots i.on{background:#d8487a}
.lv-big{font:800 54px/1 'Cormorant Garamond',Georgia,serif;color:#c2185b}
`;document.head.appendChild(css2);
const BANK={
 A1:[["She ___ a teacher.",["is","are","am","be"],0],["I ___ coffee every morning.",["drinks","drink","drinking","am drink"],1],["There ___ two chairs in the room.",["is","be","are","has"],2],["___ you like tea?",["Does","Are","Is","Do"],3],["The opposite of \"big\" is…",["small","tall","long","old"],0]],
 A2:[["Yesterday I ___ to the market.",["go","gone","went","going"],2],["She is ___ than her sister.",["taller","more tall","tallest","most tall"],0],["I have lived here ___ 2019.",["for","from","at","since"],3],["We ___ dinner when the phone rang.",["had","were having","have","are having"],1],["\"Polite\" means…",["very angry","kind and respectful when you speak and act","very tired","not interested"],1]],
 B1:[["If it rains tomorrow, we ___ at home.",["will stay","stay","would stay","stayed"],0],["I'm not used to ___ in heels.",["walk","walked","walking","be walk"],2],["This dress ___ in Italy.",["made","has make","is making","was made"],3],["She asked me where ___.",["did I live","I lived","do I live","I do live"],1],["\"Graceful\" is closest to…",["moving in a smooth, beautiful way","very fast","loud","careless"],0]],
 B2:[["If I ___ about the party, I would have come.",["knew","have known","had known","would know"],2],["She denied ___ the message.",["sending","to send","send","sent"],0],["Hardly ___ the room when everyone stood up.",["she entered","had she entered","she had entered","did she entered"],1],["You ___ have told me earlier. Now it's too late.",["must","can","will","should"],3],["\"Poise\" means…",["a kind of perfume","feeling nervous","calm, confident control of how you hold yourself","walking fast"],2]],
 C1:[["Not only ___ elegant, she was also kind.",["she was","was she","she is","is she"],1],["It's high time we ___ a decision.",["make","will make","made","have made"],2],["The more you practise, ___ it becomes.",["easier","the more easy","more easier","the easier"],3],["She carried herself with such ___ that the room fell silent.",["aplomb","aptitude","apathy","abundance"],0],["Choose the most natural: \"Her charm is ___.\"",["undenied","undeniable","non-deniable","undeniably"],1]]};
const LISTEN={A1:"I like my new shoes.",A2:"She walked slowly into the room.",B1:"I have never been to a formal dinner before.",B2:"If you keep your shoulders back, you will look more confident.",C1:"Her effortless poise left a lasting impression on everyone."};
function placement(){const res={};let li=1,qi=0,ok=0;const back=()=>path();
  panel("Find my level",say("Let's find your level, darling. About 5 minutes: grammar and words, then listening, then speaking. Don't guess wildly: if you don't know, choose \"I don't know\".")+
    `<div class="card"><p style="margin:0">You'll answer 5 questions at a time. Do well and the next 5 are harder. Then you'll hear two sentences and say one out loud.</p></div><div class="row"><span></span><button class="btn" id="ptGo">Start</button></div>`,back);
  $("ptGo").onclick=()=>ask1();
  const ask1=()=>{const L=LEVELS[li],q=BANK[L][qi];
    panel("Find my level",`<div class="pt-dots">${BANK[L].map((_,k)=>`<i class="${k<qi?"on":""}"></i>`).join("")}</div><p class="muted" style="margin:0">Part 1 · grammar and words</p><p class="q" style="font-size:19px">${esc(q[0])}</p>
      <div class="pt-opts">${q[1].map((o,j)=>`<button data-j="${j}">${esc(o)}</button>`).join("")}<button data-j="-1" style="color:#8a6f9e">I don't know</button></div>`,back);
    document.querySelectorAll(".pt-opts button").forEach(b=>b.onclick=()=>{if(+b.dataset.j===q[2])ok++;qi++;
      if(qi<5)return ask1();
      res[L]=ok;const pass=ok>=4;qi=0;ok=0;
      if(pass&&li<4&&res[LEVELS[li+1]]==null){li++;return ask1()}
      if(!pass&&li===1&&res.A1==null){li=0;return ask1()}
      let lvl="A1";LEVELS.forEach(x=>{if(res[x]>=4&&LEVELS.indexOf(x)>=LEVELS.indexOf(lvl))lvl=x});
      if(res.A1!=null&&res.A1<4&&!(res.A2>=4))lvl="A1";
      listen(lvl,res)})}}
function listen(lvl,res){const i=LEVELS.indexOf(lvl),items=[LISTEN[lvl],LISTEN[LEVELS[Math.min(4,i+1)]]].filter((x,k,a)=>a.indexOf(x)===k);let k=0;const sc=[];
  const one=()=>{if(k>=items.length)return speakTest(lvl,res,avg(sc));const s=items[k];let plays=0;
    panel("Find my level",`<p class="muted" style="margin:0">Part 2 · listening (${k+1}/${items.length})</p>`+say("Press play, listen, then write exactly what you heard. You can listen 3 times.")+
      `<div class="row"><button class="btn" id="ptPlay">▶ Play</button><span class="muted" id="ptLeft">3 plays left</span></div><textarea id="ptT" placeholder="Write what you heard…" style="min-height:70px"></textarea>
      <div class="row"><button class="btn ghost" id="ptSkip">Skip</button><button class="btn" id="ptNext">Next</button></div>`,()=>path());
    $("ptPlay").onclick=()=>{if(plays>=3)return;plays++;speak(s,.95);$("ptLeft").textContent=(3-plays)+" plays left";if(plays>=3)$("ptPlay").disabled=true};
    $("ptSkip").onclick=()=>{sc.push(0);k++;one()};
    $("ptNext").onclick=()=>{const t=$("ptT").value.trim();if(!t){toast("Write what you heard first, or press Skip.");return}sc.push(diffWords(s,t).pct);k++;one()}};
  one()}
function speakTest(lvl,res,lis){const s=LISTEN[lvl];
  panel("Find my level",`<p class="muted" style="margin:0">Part 3 · speaking</p>`+say("Press Speak and read this sentence out loud, clearly, at a normal speed. Then press Finish.")+
    `<div class="card"><p class="q" style="margin:0;font-size:19px">${esc(s)}</p></div><textarea id="ptS" placeholder="The mic writes what it hears…" style="min-height:60px"></textarea>
    <div class="row">${micBtn("ptMic")}<span style="display:flex;gap:8px"><button class="btn ghost" id="ptNoMic">Skip</button><button class="btn" id="ptFin">Finish</button></span></div>`,()=>path());
  const ta=$("ptS");let base="";try{bindMic($("ptMic"),{onStart:()=>{base=ta.value.trim()},onPartial:t=>{ta.value=(base+" "+t).trim()},onFinal:t=>{base=(base+" "+t).trim();ta.value=base}})}catch(e){}
  const fin=sp=>{S.level={lvl,res,listen:lis,speak:sp,at:now()};window.BloomLog("placement",LEVELS.indexOf(lvl)*25);save();result()};
  $("ptNoMic").onclick=()=>fin(null);$("ptFin").onclick=()=>{const t=ta.value.trim();if(!t){toast("Press Speak and read the sentence first, or press Skip.");return}fin(diffWords(s,t).pct)}}
function result(){const L=S.level,i=LEVELS.indexOf(L.lvl),count=Object.keys(window.BLOOM_LEVELS||{}).filter(id=>lvlOf(id)===L.lvl).length;
  const skillNote=(v,name)=>v==null?"":v>=80?`Your ${name} is strong for this level.`:v>=50?`Your ${name} needs a little more practice.`:`Your ${name} is behind your grammar. Shadow more.`;
  panel("Your level",`<div style="text-align:center;margin:6px 0 14px"><div class="lv-big">${L.lvl}</div><b>${LVINFO[L.lvl]}</b></div>`+
    say(`Here is your starting point. From now on Valentina explains things at ${L.lvl} level, and your path shows the lessons that fit you first.`)+
    `<div class="card">${skillRow("Listening",L.listen)}${L.speak!=null?skillRow("Speaking",L.speak):""}
      <p class="muted" style="margin:6px 0 0">${esc(skillNote(L.listen,"listening"))} ${esc(skillNote(L.speak,"speaking"))}</p></div>`+
    `<div class="card"><p style="margin:0">Grammar and words: ${LEVELS.filter(x=>L.res[x]!=null).map(x=>`${x} ${L.res[x]}/5`).join(" · ")}</p>
     <p class="muted" style="margin:6px 0 0">${count} of your lessons are at ${L.lvl}.${L.lvl==="A1"?" None of your videos are truly A1 (native speakers use many words), so start with the A2 lessons and take them slowly.":""} Take the test again in a month to see how far you've come.</p></div>
    <div class="row"><span></span><button class="btn" id="ptPath">See my path</button></div>`,()=>path());
  $("ptPath").onclick=()=>path()}
async function allLessons(){const out=[];V.forEach(v=>out.push({v,land:"The Flower Garden",k:null}));
  const lands=(window.__bloom||{}).LAND||{};for(const k of Object.keys(lands)){try{const list=await window.__bloom.loadLand(k);list.forEach(v=>{if(!v.ref)out.push({v,land:lands[k].title.split(" · ")[0],k})})}catch(e){}}
  return out}
const pr=v=>STEPS.filter(([s])=>(S.done[v.id]||{})[s]).length/STEPS.length;
async function path(tab){const me=S.level&&S.level.lvl;if(typeof tab!=="string")tab=null;tab=tab||(me==="A1"?"A2":me)||"B1";
  panel("My path",say("One moment…"),null);const all=await allLessons();
  const by={};LEVELS.forEach(x=>by[x]=[]);all.forEach(o=>by[lvlOf(o.v.id)].push(o));LEVELS.forEach(x=>by[x].sort((a,b)=>diffOf(a.v.id)-diffOf(b.v.id)));
  const start=me==="A1"?"A2":me||"B1",seq=LEVELS.slice(LEVELS.indexOf(start)).flatMap(x=>by[x]);
  const next=seq.find(o=>pr(o.v)>0&&pr(o.v)<1)||seq.find(o=>pr(o.v)<1);
  const row=o=>`<button class="vid${pr(o.v)>=1?" done":""}" data-id="${o.v.id}"><span class="n">${o.v.n||"•"}</span><span style="flex:1"><b>${esc(o.v.t)}</b>${window.BloomLvlPill(o.v.id)}<div class="muted" style="font-size:12px">${esc(o.land)}</div><div class="bar"><i style="width:${Math.round(pr(o.v)*100)}%"></i></div></span></button>`;
  const doneAt=x=>by[x].filter(o=>pr(o.v)>=1).length;
  panel("My path",
    (me?`<div class="lp-cloud" style="background:#fff0f5"><span class="lvp lv-${me}" style="font-size:16px;padding:4px 12px">${me}</span><span style="flex:1">Your level: <b>${LVINFO[me]}</b> · tested ${ago(S.level.at)}</span><button class="btn ghost" id="ptAgain">Take the test again</button></div>`
       :`<div class="card lilac"><h4 style="margin:0 0 4px">Find your level first</h4><p class="muted" style="margin:0 0 8px">5 minutes. Then your path starts with the lessons that fit you.</p><button class="btn" id="ptStart">Take the level test</button></div>`)+
    (next?`<div class="card"><p class="muted" style="margin:0">Next for you</p>${row(next)}</div>`:"")+
    `<div class="seg" style="flex-wrap:wrap">${LEVELS.map(x=>`<button data-t="${x}" aria-pressed="${x===tab}">${x} · ${doneAt(x)}/${by[x].length}</button>`).join("")}</div>`+
    (tab==="A1"?`<div class="box lilac">None of your videos are A1: native speakers talk fast and use many words. Start with A2, and Valentina explains each lesson in very simple English.</div>`:"")+
    `<div>${by[tab].map(row).join("")}</div><p class="muted" style="font-size:12px">Levels are estimated from how many less-common words each video uses. Easiest first.</p>`,null);
  document.querySelectorAll(".seg [data-t]").forEach(b=>b.onclick=()=>path(b.dataset.t));
  document.querySelectorAll(".vid[data-id]").forEach(b=>b.onclick=()=>{const o=all.find(x=>x.v.id===b.dataset.id);if(o)window.__bloom.lesson(o.v)});
  if($("ptAgain"))$("ptAgain").onclick=placement;if($("ptStart"))$("ptStart").onclick=placement}
window.BloomPath={open:path,test:placement};


/* ---------- My videos: any YouTube link becomes a lesson ---------- */
const MYK="bloom-gen-_myvids",BL=window.__bloom||{};
const myList=()=>{try{return JSON.parse(LS.get(MYK)||"[]")}catch(e){return[]}};
function ytId(u){u=String(u||"").trim();const m=u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/)||u.match(/^([A-Za-z0-9_-]{11})$/);return m?m[1]:null}
function mineLand(){if(!BL.LAND)return null;const items=myList();
  const L=BL.LAND.mine=BL.LAND.mine||{title:"My Videos",pre:"Mine",by:"",speaker:"the speaker in the video",
    hi:"Your own videos. Paste any YouTube link above, and I watch it and turn it into a full lesson with all 7 stations."};
  const old={};(L.list||[]).forEach(v=>old[v.id]=v);
  L.list=items.map((x,i)=>{const v=old[x.id]||Object.assign({},x,{land:"mine",lab:"Mine "+(i+1),n:i+1});try{const c=JSON.parse(LS.get("bloom-gen-"+x.id)||"null");if(c)Object.assign(v,c)}catch(e){}return v});
  items.forEach(x=>{if(x.level)(window.BLOOM_LEVELS=window.BLOOM_LEVELS||{})[x.id]=[x.level,9]});
  return L}
mineLand();
const words=s=>String(s).split(/\s+/).filter(Boolean);
async function addVideo(url,say1){const id=ytId(url);if(!id)throw new Error("That doesn't look like a YouTube link.");
  if(myList().some(x=>x.yt===id))throw new Error("This video is already in My Videos.");
  if(!(window.BloomAI&&BloomAI.hasKey())){await BloomAI.setup();if(!BloomAI.hasKey())throw new Error("Turn on Valentina's AI first (free Google key), then try again.")}
  let title="My video",author="";
  try{const r=await fetch("https://www.youtube.com/oembed?url="+encodeURIComponent("https://www.youtube.com/watch?v="+id)+"&format=json");if(r.ok){const j=await r.json();title=j.title||title;author=j.author_name||""}}catch(e){}
  const vurl="https://www.youtube.com/watch?v="+id,SEG=600,parts=[];let level="";
  for(let k=0;k<9;k++){say1(`Watching the video… ${k*10}–${k*10+10} min`);
    const prompt=`Transcribe all the speech in ${k?"this part of ":""}the video, word for word, in English. Add correct punctuation and start a new paragraph when the topic changes. No timestamps, no speaker names, no notes or comments.
If the speech is not in English, reply only: [NOT ENGLISH]
If nobody speaks in this part, or the video has already ended, reply only: [END]
${k===0?"After the transcript, on a new last line, write LEVEL: and the CEFR level (A2, B1, B2 or C1) a learner needs to follow this speech.":""}`;
    let r;try{r=await BloomAI.video(vurl,prompt,{start:k*SEG,end:(k+1)*SEG,max:16384,onWait:()=>say1("Google is busy. Waiting a moment…")})}
    catch(e){if(k>0)break;
      if(e&&e.code==="bad_key")throw new Error("Google says the AI key isn't valid. Press the button again to add a new one.");
      if(e&&e.code==="rate_limited")throw new Error("Google's free limit is used up for now. Try again in a few minutes.");
      throw new Error("Google couldn't watch this video. It must be public and not age-restricted. "+(e&&e.message?"("+String(e.message).slice(0,120)+")":""))}
    let t=r.text.trim();
    if(/^\[NOT ENGLISH\]/.test(t))throw new Error("This video isn't in English.");
    if(/^\[END\]/.test(t)||(k>0&&words(t).length<25))break;
    const lv=t.match(/\n\s*LEVEL:\s*(A1|A2|B1|B2|C1)\s*$/i);if(lv){level=lv[1].toUpperCase();t=t.slice(0,lv.index).trim()}
    t=t.replace(/\[END\]\s*$/,"").trim();parts.push(t);
    if(/\[END\]/.test(r.text)||words(t).length<200&&k===0&&r.finish!=="MAX_TOKENS")break}
  const all=words(parts.join("\n\n"));if(all.length<60)throw new Error("I couldn't hear enough speech in this video to make a lesson.");
  const raw=[];for(let i=0;i<all.length;i+=650)raw.push(all.slice(i,i+650).join(" "));
  const item={id:"m_"+id,yt:id,t:title,by:author||"the speaker",speaker:author?author+", the creator of this video":"the speaker in the video",sub:true,raw,level:level||"",added:now()};
  const list=myList();list.push(item);LS.set(MYK,JSON.stringify(list));save();
  return item}
async function myVideos(){mineLand();await BL.land("mine");if(!$("pbody")||$("myAdd"))return;
  const box=document.createElement("div");box.className="card lilac";box.innerHTML=`<h4 style="margin:0 0 6px">＋ Add a YouTube video</h4>
   <div class="row" style="margin:0;gap:8px"><input id="myUrl" placeholder="Paste a YouTube link…" style="flex:1;padding:10px 14px;border-radius:12px;border:2px solid #eadcf0;font:15px Nunito"><button class="btn" id="myAdd">Make a lesson</button></div>
   <p class="muted" id="myMsg" style="margin:6px 0 0">Any public video in English. Valentina watches it with your free Google key, writes the full script, then builds the 7 stations. Up to 90 minutes.</p>`;
  $("pbody").insertBefore(box,$("pbody").firstChild);
  const go=async()=>{const u=$("myUrl").value;$("myAdd").disabled=true;
    try{const it=await addVideo(u,t=>{if($("myMsg"))$("myMsg").textContent=t});mineLand();toast("Script ready: "+it.t);
      const v=BL.LAND.mine.list.find(x=>x.id===it.id);await myVideos();if(v)BL.lesson(v)}
    catch(e){if($("myMsg")){$("myMsg").textContent=e.message||String(e);$("myMsg").style.color="#c2185b"}}
    if($("myAdd"))$("myAdd").disabled=false};
  $("myAdd").onclick=go;$("myUrl").onkeydown=e=>{if(e.key==="Enter")go()}}
window.BloomMine={open:myVideos,add:addVideo,ytId};

/* ---------- HUD buttons ---------- */
function addHud(){const hud=$("hud"),j=$("journalBtn");if(!hud||!j||$("lpBtn"))return;
  const b=document.createElement("button");b.className="orb icon";b.id="lpBtn";b.setAttribute("aria-label","My learning profile and today's review");b.title="My learning profile · today's review";
  b.innerHTML=`🌱<span class="lpn hide" id="lpDue"></span>`;b.onclick=profile;hud.insertBefore(b,j);const c=document.createElement("button");c.className="orb icon";c.id="ptBtn";c.setAttribute("aria-label","My path and level");c.title="My path · level";c.innerHTML=`🧭`;c.onclick=()=>path();hud.insertBefore(c,b);const m=document.createElement("button");m.className="orb icon";m.id="myBtn";m.setAttribute("aria-label","My videos: turn a YouTube video into a lesson");m.title="My videos · YouTube → lesson";m.innerHTML=`🎬`;m.onclick=()=>myVideos();hud.insertBefore(m,c)}
let hudT=null;function refreshHudSoon(){clearTimeout(hudT);hudT=setTimeout(refreshHud,300)}
function refreshHud(){const d=$("lpDue");if(!d)return;const n=dueCount();d.textContent=n>99?"99+":n;d.classList.toggle("hide",!n);
  const b=$("lpBtn");if(b)b.style.outline=LS.get(TK)?"":"2px dashed rgba(216,72,122,.55)"}
addHud();refreshHud();
window.BloomProfile={open:profile,review};
if(LS.get(TK))setTimeout(()=>pull(true),1200);
else if(!LS.get("bloom-cloud-asked")&&(Object.keys(S.done).length||S.petals>5)){LS.set("bloom-cloud-asked","1");setTimeout(()=>toast("Tip: tap 🌱 and turn on cloud save, so your progress is never lost."),6000)}
})();

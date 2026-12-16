/* Bloom: speech to text inside the browser (Whisper base, runs on this device). */
import {AutoProcessor,AutoTokenizer,WhisperForConditionalGeneration,AutomaticSpeechRecognitionPipeline,env} from "./transformers.min.js";
const here=new URL("./",self.location.href).href;
env.allowLocalModels=false;env.allowRemoteModels=true;
env.remoteHost=here+"models/";env.remotePathTemplate="{model}/";
env.useBrowserCache=true;
env.backends.onnx.wasm.wasmPaths=here;env.backends.onnx.wasm.numThreads=1;
let ready=null;
function load(){
  if(ready)return ready;
  const M="Xenova/whisper-base",files={};
  const O={dtype:"q8",device:"wasm",progress_callback:p=>{
    if(p&&p.file&&p.total){files[p.file]=[p.loaded||0,p.total];let a=0,b=0;for(const k in files){a+=files[k][0];b+=files[k][1]}
      self.postMessage({type:"progress",pct:b?Math.round(a*100/b):0})}}};
  ready=Promise.all([AutoProcessor.from_pretrained(M,O),AutoTokenizer.from_pretrained(M,O),WhisperForConditionalGeneration.from_pretrained(M,O)])
    .then(([processor,tokenizer,model])=>new AutomaticSpeechRecognitionPipeline({task:"automatic-speech-recognition",model,tokenizer,processor}))
    .catch(e=>{ready=null;throw e});
  return ready}
self.onmessage=async e=>{const m=e.data||{};
  try{
    if(m.type==="load"){await load();self.postMessage({type:"loaded"});return}
    if(m.type==="run"){const asr=await load();
      const r=await asr(m.audio,{language:"english",task:"transcribe",chunk_length_s:30,stride_length_s:5});
      self.postMessage({type:"result",id:m.id,text:String(r&&r.text||"")})}
  }catch(err){self.postMessage({type:"error",id:m.id,message:String(err&&err.message||err)})}};

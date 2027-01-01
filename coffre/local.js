/* Tout reste sur l'appareil : invocations et photos sont rangées dans IndexedDB. Rien n'est envoyé. */
(()=>{
const code=e=>({code:e?.name==='QuotaExceededError'?'quota_exceeded':e?.code&&typeof e.code==='string'?e.code:'unavailable'});
let dbp;const base=()=>dbp??=new Promise((ok,no)=>{const q=indexedDB.open('coffre-invocations',1);q.onupgradeneeded=()=>{q.result.createObjectStore('docs');q.result.createObjectStore('photos')};q.onsuccess=()=>{q.result.onclose=()=>dbp=null;ok(q.result)};q.onerror=()=>{dbp=null;no(q.error)}});
/* fait(magasin) lit ou écrit ; la promesse finit quand la transaction est vraiment enregistrée. */
async function tx(store,mode,fait){try{const d=await base();return await new Promise((ok,no)=>{const t=d.transaction(store,mode);let out,er;const res=v=>out=v,stop=e=>{er=e;t.abort()};t.oncomplete=()=>ok(out);t.onabort=()=>no(er||t.error);t.onerror=()=>{};fait(t.objectStore(store),res,stop)})}catch(e){throw code(e)}}
const subs=new Set(),canal='BroadcastChannel'in window?new BroadcastChannel('coffre-invocations'):null,dire=()=>subs.forEach(f=>f()),change=()=>{dire();canal?.postMessage(1)};if(canal)canal.onmessage=dire;
const meta={fromCache:false,hasPendingWrites:false},snap=(id,v)=>({id,exists:v!==undefined,data:()=>v,metadata:meta});
const lire=p=>tx('docs','readonly',(s,res)=>{const q=s.get(p);q.onsuccess=()=>res(q.result)});
function suivre(get,f,err){let on=true,run=0;const go=async()=>{const n=++run;try{const v=await get();if(on&&n===run)f(v)}catch(e){if(on)err?.(e)}};subs.add(go);go();return()=>{on=false;subs.delete(go)}}
const doc=p=>{const id=p.split('/').pop();return{id,
  get:async()=>snap(id,await lire(p)),
  set:async v=>{await tx('docs','readwrite',s=>s.put(JSON.parse(JSON.stringify(v)),p));change()},
  update:async v=>{await tx('docs','readwrite',(s,res,stop)=>{const q=s.get(p);q.onsuccess=()=>q.result===undefined?stop({code:'invalid_argument'}):s.put({...q.result,...JSON.parse(JSON.stringify(v))},p)});change()},
  delete:async()=>{await tx('docs','readwrite',s=>s.delete(p));change()},
  onSnapshot:(f,err)=>suivre(async()=>snap(id,await lire(p)),f,err)}};
const nom=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
const collection=c=>({doc:i=>doc(c+'/'+(i||nom())),onSnapshot:(f,err)=>suivre(()=>tx('docs','readonly',(s,res)=>{const out=[],q=s.openCursor(IDBKeyRange.bound(c+'/',c+'0',false,true));res(out);q.onsuccess=()=>{const k=q.result;if(k){out.push(snap(k.key.slice(c.length+1),k.value));k.continue()}}}),docs=>f({docs,metadata:meta}),err)});
const assets={upload:async b=>{const id=nom(),d=await b.arrayBuffer();await tx('photos','readwrite',s=>s.put({d,t:b.type},id));return{id}},delete:id=>tx('photos','readwrite',s=>s.delete(id))};
const downloads={save:async({filename,data})=>{
  const type=filename.endsWith('.json')?'application/json':'text/plain',file=new File([data],filename,{type});
  if(/iPhone|iPad|Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1&&navigator.canShare?.({files:[file]}))try{await navigator.share({files:[file]});return}catch(e){if(e?.name==='AbortError')throw{code:'declined'}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
window.socle={poser:async(id,b)=>{const d=await b.arrayBuffer();await tx('photos','readwrite',s=>s.put({d,t:b.type},id))},use:async n=>n==='db'?base().then(()=>({doc,collection}),()=>null):n==='assets'?assets:n==='downloads'?downloads:null,
  photo:async id=>{const v=await tx('photos','readonly',(s,res)=>{const q=s.get(id);q.onsuccess=()=>res(q.result)});if(!v)return{ok:false};const b=new Blob([v.d],{type:v.t});return{ok:true,blob:async()=>b,text:()=>b.text()}}};
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();

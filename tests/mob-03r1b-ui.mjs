import {Virtualizer,observeElementRect,observeElementOffset,elementScroll} from '@tanstack/virtual-core';
const assert=(ok,m)=>{if(!ok)throw Error(m)};
const data=Array.from({length:1000},(_,i)=>({id:'resident_'+(i+3),name:'Research '+i,status:i%3===0?'neighbor':'unassigned'}));
const nextFrame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
let host,selected,unmount=null,v;
function setup(){
 unmount?.();unmount=null;document.body.replaceChildren();selected=null;
 const search=document.createElement('input');search.placeholder='Search';document.body.append(search);
 host=document.createElement('div');host.style.cssText='height:240px;overflow:auto;position:relative;width:100%;';document.body.append(host);
 const controls=document.createElement('div');controls.id='controls';document.body.append(controls);return {search,controls};
}
function row(item,index){
 const b=document.createElement('button');b.textContent=item.name;b.dataset.id=item.id;b.dataset.index=index;b.style.cssText='display:block;width:100%;height:48px;box-sizing:border-box;text-align:left;';b.onclick=()=>{selected=item.id;};return b;
}
function stat(list){list.sort((a,b)=>a-b);return {p50:list[Math.floor(list.length/2)],p95:list[Math.ceil(list.length*.95)-1]};}
async function render(mode,n){
 const {search,controls}=setup();let rows=data.slice(0,n),page=0;let inner;
 const build=()=>{
  host.replaceChildren();
  if(mode==='virtual'){
   inner=document.createElement('div');inner.style.position='relative';host.append(inner);
   const draw=()=>{if(!v||!inner)return;inner.style.height=v.getTotalSize()+'px';inner.replaceChildren(...v.getVirtualItems().map(it=>{const b=row(rows[it.index],it.index);b.style.position='absolute';b.style.top=it.start+'px';return b;}));};
   v=new Virtualizer({count:rows.length,getScrollElement:()=>host,estimateSize:()=>48,overscan:3,scrollToFn:elementScroll,observeElementRect,observeElementOffset,getItemKey:i=>rows[i].id,onChange:draw});unmount=v._didMount();v._willUpdate();draw();
  }else host.append(...(mode==='paged'?rows.slice(page*20,page*20+20):rows).map((x,i)=>row(x,mode==='paged'?page*20+i:i)));
 };
 if(mode==='paged'){const b=document.createElement('button');b.textContent='Next';b.id='next';b.onclick=()=>{page=Math.min(page+1,Math.max(0,Math.ceil(rows.length/20)-1));host.scrollTop=0;build();};controls.append(b);}
 search.oninput=()=>{unmount?.();unmount=null;rows=data.slice(0,n).filter(x=>x.name.includes(search.value));page=0;host.scrollTop=0;build();};
 const start=performance.now();build();host.getBoundingClientRect();const initialMs=performance.now()-start;await nextFrame();
 const dom=host.querySelectorAll('button').length;
 if(mode==='virtual')assert(dom>0&&dom<=20,'virtual rows '+dom);
 if(mode==='paged')assert(dom===Math.min(n,20),'paged rows');
 if(mode==='full')assert(dom===n,'full rows');
 const samples=[];
 for(let i=0;i<12;i++){
  const t=performance.now();search.value=i%2?'':'Research 1';search.dispatchEvent(new Event('input'));host.getBoundingClientRect();samples.push(performance.now()-t);await nextFrame();
 }
 search.value='';search.dispatchEvent(new Event('input'));await nextFrame();
 if(mode==='virtual'){host.scrollTop=48*(n-1);await nextFrame();assert(!!host.querySelector('[data-id="'+data[n-1].id+'"]'),'last virtual row');}
 if(mode==='full'){host.scrollTop=48*(n-1);await nextFrame();}
 assert(document.documentElement.scrollWidth===innerWidth,'horizontal overflow');
 return {mode,n,initialMs,filter:stat(samples),initialDomRows:dom,endDomRows:host.querySelectorAll('button').length,scrollWidth:document.documentElement.scrollWidth};
}
window.mobUi=async(mode,n)=>render(mode,n);
window.mobSelected=()=>selected;
window.mobExpected=n=>data[n-1].id;
window.mobStorage=async()=>{
 const key='mob03r1b-legacy',payload=JSON.stringify({version:1,profile:{id:'resident_3',history:['a','b']}});
 localStorage.setItem(key,payload);
 const db=await new Promise((ok,no)=>{const r=indexedDB.open('mob03r1b-migration',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
 const write=(value,abort=false)=>new Promise((ok,no)=>{const t=db.transaction('state','readwrite');t.objectStore('state').put(value,'candidate');t.oncomplete=()=>ok('committed');t.onabort=()=>ok('aborted');t.onerror=()=>no(t.error);if(abort)t.abort();});
 const read=()=>new Promise((ok,no)=>{const r=db.transaction('state').objectStore('state').get('candidate');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
 assert(await write(payload,true)==='aborted','abort');assert(await read()===undefined,'partial migration');assert(localStorage.getItem(key)===payload,'legacy lost after abort');
 assert(await write(payload)==='committed','commit');assert(await read()===payload,'candidate readback');assert(localStorage.getItem(key)===payload,'legacy lost before switch');
 await write('corrupt');assert(await read()!==payload&&localStorage.getItem(key)===payload,'fallback candidate mismatch');
 db.close();localStorage.removeItem(key);return {abortRetainedLegacy:true,verifiedCommit:true,corruptCandidateFallback:true,scope:'prototype two-store migration; no production migration'};
};

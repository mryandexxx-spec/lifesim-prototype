import {run} from './mob-03r1-probe.mjs';
window.runMobResearch=async()=>{
 const report=await run();
 const payload=JSON.stringify({profiles:Array.from({length:1000},(_,i)=>({id:i,name:'Research '+i,history:'x'.repeat(500)}))});
 const key='mob-03r1-only';
 const start=performance.now();localStorage.setItem(key,payload);if(localStorage.getItem(key)!==payload)throw Error('localStorage parity');
 const localMs=performance.now()-start;
 let quotaCaught=false;try{localStorage.setItem(key,'x'.repeat(12*1024*1024));}catch(e){quotaCaught=e.name==='QuotaExceededError';}
 const preserved=localStorage.getItem(key)===payload;
 if(quotaCaught&&!preserved)throw Error('quota corrupted prior value');localStorage.removeItem(key);
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('mob-03r1-only',1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const idbStart=performance.now();await new Promise((resolve,reject)=>{const tx=db.transaction('records','readwrite');tx.objectStore('records').put(payload,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
 const actual=await new Promise((resolve,reject)=>{const r=db.transaction('records').objectStore('records').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(actual!==payload)throw Error('IDB parity');
 const idbMs=performance.now()-idbStart;await new Promise(resolve=>{const tx=db.transaction('records','readwrite');tx.objectStore('records').put('wrong',key);tx.onabort=resolve;tx.abort();});
 const retained=await new Promise((resolve,reject)=>{const r=db.transaction('records').objectStore('records').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(retained!==payload)throw Error('IDB abort');
 db.close();report.storage={payloadUnits:payload.length,localMs,idbMs,quotaCaught,preserved,abortPreserved:true,scope:'isolated browser origin; not physical iPhone or migration'};
 return report;
};

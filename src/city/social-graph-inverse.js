/** Shared structural graph boundary. Native graph data and explicit history
 * visibility only; no normalization, root, provenance or write capability. */
import {restoreSocialGraph} from '../social-graph.js';
const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const equal=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]))||
 record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&equal(a[k],b[k]));
export function assertCanonicalSocialGraph(graph,now,allowed){
 const retained=new Set();
 for(const pair of Object.values(graph.pairs))for(const event of pair.events){
  if(retained.has(event.seq))throw Error('city3-social-receipt-collision');
  retained.add(event.seq);
 }
 if(!equal(graph,restoreSocialGraph(graph,graph.persons,null,{now,allowed})))throw Error('city3-social-combined-inverse');
}

/** The copied game's verified save boundary owns all deliberate lab exits. */
let handler=null,isReady=null;
export function bindLabNavigation(next,ready){
 if(handler||typeof next!=='function'||typeof ready!=='function')throw new Error('Laboratory navigation already bound');
 handler=next;isReady=ready;
}
export function navigateLab(url){
 if(typeof url!=='string')throw new TypeError('Expected a laboratory destination');
 const next=new URL(url,location.href),lab=new URL('./',import.meta.url),home=new URL('../',lab);
 if(next.origin!==lab.origin||![lab.pathname,lab.pathname+'index.html',home.pathname].includes(next.pathname))
  throw new Error('Unsupported laboratory destination');
 // No playable household can write before the existing bootReadyToSave gate.
 // This also permits leaving a failed adapter import or a rejected save lease.
 if(!handler||!isReady()){location.assign(next.href);return true;}
 return handler(next.href);
}

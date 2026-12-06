/* Generated with one exact Pages assembly. No CacheStorage or root-worker mutation. */
const BUILD=__GFX09_BUILD_JSON__;
const RESOURCES=Object.freeze(__GFX09_RESOURCES_JSON__);
const UPDATE_FILES=new Set(__GFX09_UPDATE_FILES_JSON__);
const SCOPE=new URL('./',self.location.href);
const ROOT=new URL('../',SCOPE);
if(self.registration.scope!==SCOPE.href)throw new Error('Unexpected laboratory service-worker scope');

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
  if(event.data?.type!=='gfx09-handshake'||!event.ports?.[0])return;
  event.ports[0].postMessage({
    type:'gfx09-ready',build:BUILD,scope:SCOPE.href,
    matches:event.data.build===BUILD
  });
});

function rejected(status,message){
  return new Response(message,{
    status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}
  });
}
function relativePath(url){
  if(url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname))return null;
  let path;
  try{path=decodeURIComponent(url.pathname.slice(SCOPE.pathname.length));}catch{return null;}
  if(path===''||path==='index.html')return 'index.html';
  if(path.includes('\\')||path.split('/').some(part=>!part||part==='.'||part==='..'))return null;
  return path;
}
async function respond(request){
  const url=new URL(request.url);
  const path=relativePath(url);
  if(!path)return rejected(403,'Resource outside the laboratory scope');
  if(request.method!=='GET'&&request.method!=='HEAD')return rejected(405,'Laboratory resources are read-only');
  const item=RESOURCES[path];
  if(!item)return rejected(404,'Resource not included in this laboratory build');
  const target=new URL(path.split('/').map(encodeURIComponent).join('/'),item.root?ROOT:SCOPE);
  target.search=url.search;
  // Bootstrap update files must remain readable across an old worker/new Pages
  // deployment. No game import occurs until bootstrap verifies the new build.
  const update=UPDATE_FILES.has(path);
  const options={
    method:'GET',mode:'same-origin',credentials:'same-origin',
    redirect:'error',cache:'no-store'
  };
  if(!update)options.integrity=item.integrity;
  try{
    // fetch() from the service worker bypasses other service workers. The root
    // model-cache worker is never a second interception layer.
    const response=await fetch(target.href,options);
    if(!response.ok||response.type==='opaque'||response.status!==200)
      return rejected(502,'Laboratory source unavailable; reload the page');
    const headers=new Headers(response.headers);
    // Constructing a fresh Response keeps its URL empty. Module import.meta,
    // workers, CSS and other relative references retain the requested lab URL.
    headers.delete('Content-Encoding');
    headers.delete('Content-Length');
    headers.delete('Content-Range');
    headers.set('Cache-Control','no-store');
    headers.set('X-GFX09-Build',BUILD);
    return new Response(request.method==='HEAD'?null:response.body,{
      status:200,statusText:'OK',headers
    });
  }catch{
    return rejected(502,'Laboratory resources changed or are unavailable; reload the page');
  }
}
self.addEventListener('fetch',event=>event.respondWith(respond(event.request)));

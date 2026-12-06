import * as pc from './build/playcanvas.mjs';
import {bankFor,adapt} from './shared_motion.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const canvas=document.querySelector('canvas'),app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:false,alpha:false,preserveDrawingBuffer:true}});
check(pc.version==='2.24.1','pinned renderer');app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);app.setCanvasResolution(pc.RESOLUTION_AUTO);app.graphicsDevice.maxPixelRatio=1;
app.scene.ambientLight=new pc.Color(.64,.64,.64);
const camera=new pc.Entity();camera.addComponent('camera',{clearColor:new pc.Color(.22,.28,.34),fov:40});app.root.addChild(camera);
for(const [r,intensity] of [[[45,35,0],1.2],[[60,220,0],.65]]){const l=new pc.Entity();l.addComponent('light',{type:'directional',intensity});l.setEulerAngles(...r);app.root.addChild(l)}
const motion=await fetch('./runtime/motion-bank-report.json').then(r=>{check(r.ok,'motion receipt');return r.json()});
const bank=await bankFor('male',motion.banks.male);
const clips=['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards','Toyxyz_Action_sit_down','Toyxyz_Action_dance'];
let current=null;const errors=[];window.addEventListener('error',e=>errors.push(String(e.message)));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));canvas.addEventListener('webglcontextlost',()=>errors.push('lost context'));
const rendered=()=>new Promise(ok=>app.once('postrender',()=>app.once('postrender',ok)));
async function load(spec){
 if(current){current.model.destroy();current.asset.unload();app.assets.remove(current.asset);current=null}
 const bytes=await fetch(spec.file).then(r=>{check(r.ok,'configured GLB HTTP');return r.arrayBuffer()});
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 check(bytes.byteLength===spec.bytes&&digest===spec.sha256,'actual model receipt');
 const a=new pc.Asset(spec.file,'container',{url:spec.file,contents:bytes});app.assets.add(a);await new Promise((ok,no)=>{a.ready(ok);a.once('error',no);app.assets.load(a)});
 const model=a.resource.instantiateRenderEntity();app.root.addChild(model);
 const meshes=model.findComponents('render').flatMap(c=>c.meshInstances),bones=meshes[0].skinInstance.bones;
 check(bones.length===104&&meshes.length>=3&&meshes.every(m=>m.skinInstance?.bones?.every((b,i)=>b===bones[i])),'actual shared skin');
 const mapped={...bank,tracks:bank.tracks.map(t=>({...t,channels:t.channels.map(c=>({...c,path:spec.paths[c.bone]}))}))};
 const tracks=adapt(mapped,bones);model.addComponent('anim',{activate:true});
 for(const name of clips){const track=tracks.find(t=>t.name===name);check(track,'missing original clip '+name);model.anim.assignAnimation(name,track,undefined,1,false)}
 current={model,asset:a,bones,digest};return meshes.length;
}
async function sample(clip,angle,fraction=.5){
 const {model,bones}=current,l=model.anim.baseLayer;
 model.setLocalPosition(0,0,0);model.anim.playing=false;l.play(clip);l.activeStateCurrentTime=l.activeStateDuration*fraction;l.update(0);l.pause();
 const root=bones.find(b=>b.name==='root').getPosition();model.setLocalPosition(-root.x,0,-root.z);
 camera.setPosition(Math.sin(angle)*2.65,1.35,Math.cos(angle)*2.65);camera.lookAt(0,1.05,0);
 await rendered();
 const pose=bones.flatMap(b=>Array.from(b.getLocalRotation().toArray()));
 check(pose.every(Number.isFinite)&&!errors.length&&!app.graphicsDevice.gl.isContextLost(),'render integrity '+errors.join(';'));
 const arms=Object.fromEntries(['upperarm01.L','lowerarm01.L','wrist.L','upperarm01.R','lowerarm01.R','wrist.R'].map(n=>{const b=bones.find(b=>b.name===n);check(b,'arm witness '+n);const p=b.getPosition();return [n,[p.x,p.y,p.z]]}));
 return {clip,angle,fraction,pose,arms,time:l.activeStateCurrentTime,sha256:current.digest};
}
app.start();window.w06={load,sample,clips,errors};
// Original lightweight 3D dressing room for CAS, not an image backdrop.
// All geometry is batched by material. No external files or scene-wide post FX.
export function makeDressingRoom(pc,app,stage,backdrop){
 const materials=[],textures=[],batches=[];
 const device=app.graphicsDevice;
 let seed=3819;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const tint=(a)=>new pc.Color(...a);
 function texture(name,size,paint,clamp=false){
  const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);
  const t=new pc.Texture(device,{name,width:size,height:size,format:pc.PIXELFORMAT_RGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:clamp?pc.ADDRESS_CLAMP_TO_EDGE:pc.ADDRESS_REPEAT,addressV:clamp?pc.ADDRESS_CLAMP_TO_EDGE:pc.ADDRESS_REPEAT});t.setSource(c);textures.push(t);return t;
 }
 const wood=texture('Original pale oak',256,(g,s)=>{
  g.fillStyle='#d5bc9b';g.fillRect(0,0,s,s);
  const widths=s/8;
  for(let i=0;i<8;i++){
   const k=205+Math.floor(random()*12);g.fillStyle='rgb('+k+','+(k-23)+','+(k-43)+')';g.fillRect(i*widths,0,widths,s);
   g.fillStyle='#8c725551';g.fillRect(i*widths,0,1,s);
   g.fillStyle='#fff5dc50';g.fillRect(i*widths+1,0,1,s);
   const seam=Math.floor(random()*s);g.fillStyle='#8c725544';g.fillRect(i*widths,seam,widths,1);
   for(let j=0;j<25;j++){g.fillStyle=random()>.5?'#fff5dc22':'#73573d1a';const x=i*widths+random()*widths;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+2,70,x-1,190,x+1,s);g.strokeStyle=g.fillStyle;g.lineWidth=.6;g.stroke()}
  }
 });
 const weave=texture('Original neutral fabric weave',128,(g,s)=>{
  g.fillStyle='#e2d6c1';g.fillRect(0,0,s,s);
  for(let i=0;i<4500;i++){g.fillStyle=random()>.5?'#fff7e23a':'#806d5730';g.fillRect(random()*s,random()*s,1+random(),1)}
  for(let i=0;i<s;i+=3){g.fillStyle='#fff9e720';g.fillRect(0,i,s,1)}
 });
 // A baked, low-frequency diffuse light gradient on plaster geometry, not a
 // scene image. Subtle daylight bands are part of this original material map.
 const plaster=texture('Original cream plaster daylight',256,(g,s)=>{
  const img=g.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
   const u=x/s,v=y/s,bright=18*Math.exp(-((u-.72)**2*6+(v-.25)**2*5));
   const band=(k)=>Math.exp(-(((v-u*.32-k)*25)**2));
   const shade=9*(band(.15)+band(.29))+8*Math.exp(-v*5);
   const a=bright-shade+(random()-.5)*2;
   const i=(y*s+x)*4;
   img.data[i]=222+a;img.data[i+1]=211+a;img.data[i+2]=193+a;img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
 },true);
 const shadowMap=texture('Original soft contact mask',64,(g,s)=>{
  const r=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
  r.addColorStop(0,'rgba(255,255,255,0.64)');r.addColorStop(.28,'rgba(255,255,255,0.43)');
  r.addColorStop(.65,'rgba(255,255,255,0.13)');r.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=r;g.fillRect(0,0,s,s);
 },true);
 function material(name,rgb,map=null){
  const m=new pc.StandardMaterial();m.name=name;m.diffuse=tint(rgb);m.gloss=.12;m.metalness=0;
  if(map)m.diffuseMap=map;
  m.update();materials.push(m);return m;
 }
 const wall=material('Warm cream plaster',[1,1,1],plaster);
 const niche=material('Muted sage alcove',[.49,.57,.46]);
 const oak=material('Pale oak',[1,1,1],wood);
 const linen=material('Warm linen',[1,1,1],weave);
 const fabric=material('Sage throw',[.49,.57,.46]);
 const rug=material('Oatmeal rug',[1,1,1],weave);
 const trim=material('Recessed warm light',[.95,.85,.67]);trim.emissive=tint([.24,.18,.10]);trim.update();
 const shadow=material('Soft foot contact',[.16,.13,.10]);shadow.useLighting=false;shadow.emissive=tint([.16,.13,.10]);shadow.opacityMap=shadowMap;shadow.opacityMapChannel='a';shadow.blendType=pc.BLEND_NORMAL;shadow.depthWrite=false;shadow.update();
 // Face builder uses right-hand winding, flat per-face normals; UVs repeat in metres.
 function batch(name,parent,mat,receives=true){
  const p=[],n=[],uv=[],ix=[];
  function face(points,normal,coords){
   const start=p.length/3;
   for(let i=0;i<points.length;i++){p.push(...points[i]);n.push(...normal);uv.push(...(mat===wall?[(points[i][0]+4)/8,points[i][1]/4.8]:(coords?.[i]??[0,0])))}
   for(let i=1;i<points.length-1;i++)ix.push(start,start+i,start+i+1);
  }
  function quad(a,b,c,d,normal,coords){face([a,b,c,d],normal,coords??[[0,0],[1,0],[1,1],[0,1]])}
  function box(x0,y0,z0,x1,y1,z1){
   quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]);
   quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1]);
   quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]);
   quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0]);
   quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0]);
   quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0]);
  }
  function finish(){
   if(!ix.length)throw Error('empty studio batch '+name);
   const mesh=new pc.Mesh(device);mesh.setPositions(p);mesh.setNormals(n);mesh.setUvs(0,uv);mesh.setIndices(ix);mesh.update();
   const e=new pc.Entity(name);e.addComponent('render',{meshInstances:[new pc.MeshInstance(mesh,mat)],castShadows:false,receiveShadows:receives});parent.addChild(e);
   batches.push({name,triangles:ix.length/3,entity:e});return e;
  }
  return {face,quad,box,finish};
 }
 const floor=batch('Oak floor',stage,oak);
 floor.quad([-9,-.025,9],[9,-.025,9],[9,-.025,-9],[-9,-.025,-9],[0,1,0],[[0,0],[12,0],[12,6],[0,6]]);floor.finish();
 const carpet=batch('Woven oval rug',stage,rug);
 const count=64,rx=1.62,rz=1.18,y=-.012;
 for(let i=0;i<count;i++){const a=i*2*Math.PI/count,b=(i+1)*2*Math.PI/count;
  const x1=rx*Math.cos(a),z1=rz*Math.sin(a),x2=rx*Math.cos(b),z2=rz*Math.sin(b);
  carpet.face([[0,y,0],[x2,y,z2],[x1,y,z1]],[0,1,0],[[7,5],[7+7*x2/rx,5+5*z2/rz],[7+7*x1/rx,5+5*z1/rz]]);
 }carpet.finish();
 // Real recess with a back, front wall, curved return and narrow warm trim.
 // Dimensions use native metres and keep the furnishings away from avatar.
 const cx=-1.85,r=.95,cy=1.63,zFront=-2.65,zBack=-3.14,H=4.8;
 const x0=cx-r,x1=cx+r;
 const shell=batch('Arched plaster facade',backdrop,wall);
 function rect(b,l,bot,right,top,z){b.quad([l,bot,z],[right,bot,z],[right,top,z],[l,top,z],[0,0,1])}
 rect(shell,-9,-.025,x0,H,zFront);rect(shell,x1,-.025,9,H,zFront);
 const arch=[];
 for(let i=0;i<=32;i++){const a=Math.PI-i*Math.PI/32;arch.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])}
 for(let i=0;i<arch.length-1;i++){const [x,y]=arch[i],[xx,yy]=arch[i+1];shell.quad([x,y,zFront],[xx,yy,zFront],[xx,H,zFront],[x,H,zFront],[0,0,1])}
 shell.finish();
 const recess=batch('Sage niche depth',backdrop,niche);
 rect(recess,x0,-.025,x1,H,zBack);
 recess.quad([x0,-.025,zFront],[x0,-.025,zBack],[x0,cy,zBack],[x0,cy,zFront],[1,0,0]);
 recess.quad([x1,-.025,zBack],[x1,-.025,zFront],[x1,cy,zFront],[x1,cy,zBack],[-1,0,0]);
 for(let i=0;i<arch.length-1;i++){const [x,y]=arch[i],[xx,yy]=arch[i+1];const nx=(cx-(x+xx)/2)/r,ny=(cy-(y+yy)/2)/r,len=Math.hypot(nx,ny);
  recess.quad([x,y,zBack],[xx,yy,zBack],[xx,yy,zFront],[x,y,zFront],[nx/len,ny/len,0])}
 recess.finish();
 const glow=batch('Arched inset light',backdrop,trim),th=.039,z=zFront+.002;
 rect(glow,x0-th,.54,x0,cy,z);
 rect(glow,x1,.54,x1+th,cy,z);
 for(let i=0;i<arch.length-1;i++){const [x,y]=arch[i],[xx,yy]=arch[i+1];const outer=(x,y)=>[cx+(x-cx)*(r+th)/r,cy+(y-cy)*(r+th)/r,z];glow.quad([x,y,z],[xx,yy,z],outer(xx,yy),outer(x,y),[0,0,1])}
 glow.finish();
 const bench=batch('Oak window seat and skirting',backdrop,oak);
 bench.box(x0+.045,.005,-3.04,x1-.045,.075,-2.40);
 const panel=(2*r+.05)/3;
 for(let i=0;i<3;i++){const a=x0-.025+i*panel;bench.box(a+.005,.075,-3.06,a+panel-.005,.43,-2.31)}
 bench.box(-9,-.005,zFront+.005,x0-.05,.065,zFront+.055);
 bench.box(x1+.05,-.005,zFront+.005,9,.065,zFront+.055);
 bench.finish();
 // A bevelled seat, pillow and folded throw are small real geometry, not props in a photograph.
 // Build a softened box using cross sections with an octagonal plan.
 function cushion(b,x0,y0,z0,x1,y1,z1,bevel){
  const h=y1-y0,d=Math.min(bevel,h*.45,(x1-x0)*.24,(z1-z0)*.24);
  const ring=(y,inset)=>{const a=x0+inset,c=x1-inset,e=z0+inset,f=z1-inset,k=Math.min(d,(c-a)*.22,(f-e)*.22);return [[a+k,y,f],[c-k,y,f],[c,y,f-k],[c,y,e+k],[c-k,y,e],[a+k,y,e],[a,y,e+k],[a,y,f-k]]};
  const rings=[ring(y0,d*.5),ring(y0+d,0),ring(y1-d,0),ring(y1,d*.5)];
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<8;i++){
   const k=(i+1)%8,a=rings[j][i],c=rings[j][k],e=rings[j+1][k],f=rings[j+1][i];
   const u=c.map((v,k)=>v-a[k]),v=f.map((v,k)=>v-a[k]),normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...normal)||1;b.quad(a,c,e,f,normal.map(v=>v/l))
  }
  b.face(rings[3],[0,1,0],rings[3].map(p=>[(p[0]-x0)/(x1-x0),(p[2]-z0)/(z1-z0)]));
 }
 const seat=batch('Linen seat and pillow',backdrop,linen);
 cushion(seat,x0-.02,.43,-3.04,x1+.02,.56,-2.29,.055);
 cushion(seat,x0+.07,.56,-3.06,x0+.62,.99,-2.72,.14);
 cushion(seat,x0+.45,.56,-3.09,x0+.89,.84,-2.75,.10);seat.finish();
 const textile=batch('Sage folded textile',backdrop,fabric);
 cushion(textile,x0+.75,.565,-2.84,x0+1.24,.59,-2.27,.012);
 cushion(textile,x0+.75,.26,-2.30,x0+1.24,.57,-2.255,.02);textile.finish();
 const contacts=[];
 for(const side of ['L','R']){
  const b=batch('Foot contact '+side,stage,shadow,false);
  b.quad([-.20,-.006,.25],[.20,-.006,.25],[.20,-.006,-.25],[-.20,-.006,-.25],[0,1,0]);
  const e=b.finish();e.enabled=false;contacts.push(e);
 }
 function placeContacts(feet){
  for(let i=0;i<contacts.length;i++){
   const p=feet[i],e=contacts[i];
   e.enabled=!!p&&[p.x,p.y,p.z].every(Number.isFinite);
   if(e.enabled)e.setLocalPosition(p.x,0,p.z+.05);
  }
 }
 return {
  receipt:()=>({variant:'boutique-v2',batches:batches.map(b=>({name:b.name,triangles:b.triangles})),textureCount:textures.length,contacts:contacts.map(e=>({visible:e.enabled,position:[e.getPosition().x,e.getPosition().y,e.getPosition().z]}))}),
  placeContacts,
  // Caller first destroys the owning stage. Mesh instances release their meshes.
  release(){for(const m of materials.splice(0))m.destroy();for(const t of textures.splice(0))t.destroy();batches.length=0}
 };
}

/** Read-only presentation helpers. No queues, clock, rewards or saved UI state. */
export const SOCIAL_TOPIC_GROUPS=Object.freeze([
 {id:'everyday',label:'На каждый день',icon:'chat',topics:['daily','hobbies','humor']},
 {id:'care',label:'Поддержка и планы',icon:'care',topics:['support','plans','conflict']},
 {id:'life',label:'Жизнь и цели',icon:'spark',topics:['career','dreams','money']},
 {id:'people',label:'Люди и отношения',icon:'people',topics:['family','relationships','gossip']},
 {id:'world',label:'Опыт и взгляды',icon:'book',topics:['memories','philosophy','sports']}
]);
export const SOCIAL_CATEGORIES=Object.freeze([
 {id:'talk',label:'Общение',icon:'chat'}, {id:'friendship',label:'Дружба',icon:'people'},
 {id:'romance',label:'Романтика',icon:'heart'}, {id:'conflict',label:'Разногласия',icon:'care'},
 {id:'shared',label:'Вместе',icon:'game'}, {id:'boundaries',label:'Границы',icon:'shield'}
]);
export function socialActionCategory(action){
 if(/^(boundary|expectation)\./.test(action.id))return 'boundaries';
 return action.category==='acquaintance'?'talk':action.category;
}
const intersects=(a,b)=>a.x<b.x+b.w+6&&a.x+a.w+6>b.x&&a.y<b.y+b.h+6&&a.y+a.h+6>b.y;
/** Ordered arcs, then compact groups. Coordinates always derive from live head. */
export function spatialSocialLayout(anchor,{width,height,top=82,bottom=160},count,avoid=[]){
 if(!anchor||anchor.visible===false||anchor.x<0||anchor.x>width||anchor.y<top||anchor.y>height-bottom)return [];
 const w=86,h=68,minX=10,maxX=width-w-10,minY=top,maxY=height-bottom-h;
 const valid=boxes=>boxes.every((r,i)=>r.x>=minX&&r.x<=maxX&&r.y>=minY&&r.y<=maxY&&!avoid.some(b=>intersects(r,b))&&!boxes.slice(0,i).some(b=>intersects(r,b)));
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 for(const sign of [anchor.x<width/2?1:-1,anchor.x<width/2?-1:1]){
  const offsets=[[0,-102],[sign*96,-70],[sign*114,8],[sign*100,86],[0,112]];
  let boxes=offsets.slice(0,count).map(([x,y])=>({x:Math.max(minX,Math.min(maxX,anchor.x+x-w/2)),y:anchor.y+y-h/2,w,h}));
  const shift=Math.max(0,minY-Math.min(...boxes.map(b=>b.y)));boxes=boxes.map(b=>({...b,y:b.y+shift}));
  const excess=Math.max(0,Math.max(...boxes.map(b=>b.y))-maxY);boxes=boxes.map(b=>({...b,y:b.y-excess}));
  if(count<=5&&valid(boxes))return boxes;
 }
 // Try coherent side groups and 3+2 groups above/below the real silhouettes.
 const candidates=[];
 for(const columns of [2,3,1])for(const side of [1,-1]){
  const rows=Math.ceil(count/columns),span=columns*(w+8)-8,total=rows*(h+6)-6;
  if(span>width-20||total>height-bottom-top)continue;
  const xs=[anchor.x+(side===1?52:-52-span),anchor.x-span/2];
  for(const rawX of xs){const x=clamp(rawX,minX,width-span-10);
   for(let y=minY;y+total<=height-bottom;y+=8){
    const boxes=Array.from({length:count},(_,i)=>({x:x+(i%columns)*(w+8),y:y+Math.floor(i/columns)*(h+6),w,h}));
    if(valid(boxes)){const centre={x:x+span/2,y:y+total/2};candidates.push({boxes,score:Math.hypot(centre.x-anchor.x,centre.y-anchor.y)+columns*3});}
   }
  }
 }
 candidates.sort((a,b)=>a.score-b.score);
 if(candidates.length)return candidates[0].boxes;
 return [];
}
export function sameSocialPair(state,actorId,targetId){return state.actor===actorId&&state.target===targetId&&actorId!==targetId;}
/** Fit actual participant bodies into the world area left by the dialogue UI. */
export function socialCameraFrame(a,b,{width,height,fov=41,footY=0,top=150,bottom=height*.56-8}){
 const pitch=28,radians=pitch*Math.PI/180,tangent=Math.tan(fov*Math.PI/360);
 const span=Math.hypot(a.x-b.x,a.z-b.z),bodyHeight=Math.max(1.7,Math.max(a.y,b.y)-footY);
 const usableHeight=Math.max(100,bottom-top),usableWidth=Math.max(100,width-40);
 const horizontalDistance=(span+1.4)/(2*tangent*(width/height)*(usableWidth/width));
 const verticalDistance=(bodyHeight+.5)*Math.cos(radians)/(2*tangent*(usableHeight/height));
 const distance=Math.max(5.5,horizontalDistance,verticalDistance);
 const bodyCentre=footY+bodyHeight/2,screenCentre=(top+bottom)/2;
 const verticalShift=(height/2-screenCentre)/height*(2*tangent*distance)/Math.cos(radians);
 return {centerX:(a.x+b.x)/2,centerZ:(a.z+b.z)/2,centerY:bodyCentre-verticalShift,pitch,distance,yaw:Math.atan2(b.x-a.x,b.z-a.z)*180/Math.PI+90};
}

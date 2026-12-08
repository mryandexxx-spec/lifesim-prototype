import {readFileSync,writeFileSync} from 'node:fs';
import {loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {residentCollisionFree} from '../src/resident-activity-runtime.js';
import {queueAddressedShared} from '../src/resident-social-runtime.js';
import {planSharedTv,liveAddressedTv} from '../src/tv-together.js';
import {enqueueAction} from '../src/action-queue.js';
import {isWalkable} from '../src/navigation.js';
import {buyMarketItem} from '../src/furniture-shop.js';
import {sportsFixtures} from '../src/sports-league.js';
const copy=x=>JSON.parse(JSON.stringify(x)),seed=JSON.parse(readFileSync(process.argv[2],'utf8'));
let base=loadHousehold(copy(seed.root));
for(const id of seed.ids.slice(0,2)){const p=proposeResidentAdmission(base,id);if(!p.ok)throw Error(p.reason);base=p.root;}
const ids=['alex','mira',...seed.ids.slice(0,2)],fixtures=[];
for(const [index,[a,b]] of [['alex','mira'],['mira','alex'],['resident_3','resident_4'],['resident_4','alex']].entries()){
 let r=loadHousehold(copy(base));r.paused=false;
 for(const id of ids){const p=getActor(r,id);p.autonomy.enabled=false;p.action=null;r.actionQueues.byResident[id]=[];Object.assign(p.needs,{energy:95,hunger:95,bladder:95,hygiene:95,fun:40,social:95});p.mind.mood.value=90;}
 // Initial fixture positions only. Arrival is always native queued movement.
 for(const id of [...ids.filter(id=>![a,b].includes(id)),a,b]){const points=[a,b].includes(id)?[[-.8,.5],[0,-1.4],[-1.2,1.3],[2.5,2.9]]:Array.from({length:16},(_,i)=>[-4.3+(i%4)*.45,-3.5+Math.floor(i/4)*.55]).concat([[-.5,3.2],[-4,0],[.5,3.2],[-2,3.2]]);const p=points.map(([x,z])=>({x,z})).find(p=>isWalkable(p.x,p.z,r.world)&&residentCollisionFree(r,id,p));if(!p)throw Error('spawn '+id);getActor(r,id).position=p;}
 const match=sportsFixtures(r.sportsWorld)[0];if(index%2)r.minutes=match.kickoff+20;
 for(const id of ids)getActor(r,id).minutes=r.minutes;
 const extra=buyMarketItem(r.world.furniture,r.shop,'legacy.tv',{x:9,z:0,yaw:0},{residents:ids.map(id=>getActor(r,id).position),construction:r.world.construction,outdoors:r.world.outdoors});if(!extra.ok)throw Error('unrelated TV '+extra.reason);r.world.furniture=extra.world;r.shop=extra.shop;
 const tvId='home-tv-1',legacy=index<2;
 const receipt=legacy?enqueueAction(r.actionQueues,a,{type:'shared',targetId:b,mode:'leisure',choiceId:'tv',targetInstanceId:tvId,...(index%2?{sportsMatchId:match.id}:{})}):queueAddressedShared(r,a,b,'leisure','tv',tvId);
 if(!receipt)throw Error('native queue '+a);
 const plan=planSharedTv(r,a,tvId,{partner:b});if(!plan||Object.values(plan.places).filter(p=>p.seatId).length!==1)throw Error('one seat '+a+JSON.stringify(plan));
 let preflight={scope:'native-admission-and-path',plan};
 if(!legacy){const q=loadHousehold(copy(r));let walking=false,using=false,done=false;for(let i=0;i<1200;i++){tickHousehold(q,.1);walking||=q.additionalSocial?.phase==='walking';using||=Boolean(liveAddressedTv(q));if(using&&!q.additionalSocial){done=true;break;}}preflight={...preflight,walking,using,done};if(!walking||!using||!done)throw Error('addressed route '+a+JSON.stringify(preflight));}
 r.paused=true;fixtures.push({key:a+'-'+b,id:a,peer:b,ids:[a,b],tvId,otherTvId:extra.instanceId,seatId:'home-sofa-1',yaw:0,legacy,width:index%2?320:390,height:index%2?568:844,exit:index%2?'cancel':'complete',root:r,preflight});console.log('SHARED_PREFLIGHT',a,JSON.stringify(preflight));
}
writeFileSync(process.argv[3],JSON.stringify({key:seed.key,tour:seed.tour,fixtures}));

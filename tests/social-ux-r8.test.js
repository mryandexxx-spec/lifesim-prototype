import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SOCIAL_TOPIC_GROUPS,SOCIAL_CATEGORIES,socialActionCategory,spatialSocialLayout,sameSocialPair} from '../src/social-ux-model.js';
import {CONVERSATION_TOPICS} from '../src/conversation-engine.js';
import {BRANCH_ACTIONS} from '../src/social-graph.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Social R8: each current native topic and branch has a reachable group',()=>{
 const ids=SOCIAL_TOPIC_GROUPS.flatMap(g=>g.topics);
 assert.equal(new Set(ids).size,ids.length);assert.deepEqual([...ids].sort(),Object.keys(CONVERSATION_TOPICS).sort());
 for(const [id,a] of Object.entries(BRANCH_ACTIONS))assert.ok(SOCIAL_CATEGORIES.some(c=>c.id===socialActionCategory({id,...a})),id);
});
test('Social R8: menu remains tethered, bounded and outside character silhouettes',()=>{
 let fitted=0;
 for(const [width,height] of [[390,844],[320,568],[844,390]])for(const x of [width*.28,width*.7]){
  const anchor={x,y:height*.40,visible:true},body={x:x-18,y:anchor.y+12,w:36,h:90};
  const boxes=spatialSocialLayout(anchor,{width,height,top:82,bottom:150},5,[body]);
  if(!boxes.length)continue;fitted++;
  for(const a of boxes){assert.ok(a.x>=10&&a.x+a.w<=width-10&&a.y>=82&&a.y+a.h<=height-150);assert.ok(a.x+a.w+6<=body.x||body.x+body.w+6<=a.x||a.y+a.h+6<=body.y||body.y+body.h+6<=a.y);}
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(a.x+a.w+6<=b.x||b.x+b.w+6<=a.x||a.y+a.h+6<=b.y||b.y+b.h+6<=a.y);}
 }
 assert.ok(fitted>=4,'portrait viewports must accommodate all five quick controls');
 assert.deepEqual(spatialSocialLayout({x:-10,y:100,visible:false},{width:390,height:844},5),[]);
 assert.equal(sameSocialPair({actor:'a',target:'b'},'c','b'),false);
});
test('Social R8: gated production adapter uses canonical commands and real animated head',()=>{
 const s=read('../src/game.js'),ui=read('../src/social-ux-ui.js');
 assert.ok(s.includes("get('social')==='r8'"));
 assert.ok(s.includes('mesh.moodHead?.getPosition?.()'));assert.ok(s.includes('a5World?.headPosition(id)'));
 assert.ok(s.includes('camera.camera.worldToScreen(head)'));
 assert.match(s,/function dispatchSocialUX[^]*activeHudResident\(\)!==id[^]*queueLocalConversation\(id,target,request.topicId\)/);
 assert.ok(s.includes('renderNativeConversationPanel(force);'));
 assert.ok(ui.includes('isValid()||blocked()'));assert.ok(ui.includes('state.pending=null;const ok=dispatch'));
 assert.ok(!ui.includes('localStorage'));assert.ok(!ui.includes('Math.random'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {syncResidentPickerWorkStatus} from '../src/resident-hud.js';
import {newHousehold} from '../src/household.js';
import {moodTone,needPresentation} from '../src/mood-presentation.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const game=read('src/game.js');
test('PF-01: pool preview keeps exact cell bounds, fixed four strips, resets for ground and invalid input',()=>{
 const node=()=>({enabled:false,render:{},setPosition(...v){this.pos=v;},setLocalScale(...v){this.scale=v;}});
 const outdoorPaintGhost=node(),poolOutline=node(),poolEdges=Array.from({length:4},node);
 const poolMarks={paint:{fill:'blue',edge:'cyan'},erase:{fill:'orange',edge:'cream'}};
 let mode=true,tool='paint';
 const context={outdoorPaintGhost,poolOutline,poolEdges,poolMarks,outdoorPaintMaterial:'ground',
   outdoorCellAt:x=>x??null,OUTDOOR_GRID_WIDTH:64,poolMode:()=>mode,poolTool:()=>tool};
 const source=game.slice(game.indexOf('  const paintGhostFrom='),game.indexOf('  const previewOutdoorSelection='));
 const paint=vm.runInNewContext(source+';paintGhostFrom',context);
 paint({x:65},{x:195});
 assert.equal(poolOutline.enabled,true);
 assert.deepEqual(outdoorPaintGhost.scale,[1.5,.025,1.5]);
 assert.deepEqual(outdoorPaintGhost.pos,[-7.75,-.465,-10.75]);
 assert.equal(outdoorPaintGhost.render.material,'blue');
 assert.equal(poolEdges.length,4);
 assert.ok(poolEdges.every(e=>e.render.material==='cyan'&&e.scale[0]>0&&e.scale[2]>0));
 tool='erase';paint({x:195},{x:65});assert.equal(outdoorPaintGhost.render.material,'orange');
 assert.ok(poolEdges.every(e=>e.render.material==='cream'));
 paint({x:65},{x:65});assert.ok(poolEdges.every(e=>e.scale[0]>0&&e.scale[2]>0));
 mode=false;paint({x:65},{x:65});assert.equal(poolOutline.enabled,false);
 assert.equal(outdoorPaintGhost.render.material,'ground');
 paint({},{});assert.equal(outdoorPaintGhost.enabled,false);
 assert.match(game,/outdoorPending=null;outdoorPaintGhost\.enabled=false;poolOutline\.enabled=false/);
});
test('PF-01: career HUD keeps canonical label and selected resident, hides absent contract',()=>{
 const workHud={hidden:true,textContent:''};let id='alex';
 const gameState=newHousehold();
 gameState.careerSystem={byResident:{alex:{},mira:{}}};
 const labels={alex:{label:'Ожидает: 2026-11-25 22:00–06:00'},mira:{label:'На работе · до 18:00'}};
 const source=game.slice(game.indexOf('function updateCareerHud(){'),game.indexOf('const residentSwitch='));
 // Execute the real PF-08 picker synchronizer, not a no-op mock.
 const button=()=>({dataset:{},attrs:{},getAttribute(key){return this.attrs[key]??null;},setAttribute(key,value){this.attrs[key]=value;}});
 const buttons={'pick-alex':button(),'pick-mira':button()};
 gameState.careerSystem.byResident.mira.currentShift={phase:'working'};
 const update=vm.runInNewContext(source+';updateCareerHud',{workHud,game:gameState,activeHudResident:()=>id,residentWorkStatus:(_,who)=>labels[who],syncResidentPickerWorkStatus,$:key=>buttons[key],r91Hud:null});
 update();assert.equal(workHud.textContent,labels.alex.label);assert.equal(workHud.hidden,false);
 assert.equal(buttons['pick-mira'].dataset.away,'true');
 assert.match(buttons['pick-mira'].getAttribute('aria-label'),/на работе/);
 // Mira returns while Alex is still selected.
 gameState.careerSystem.byResident.mira.currentShift=null;
 update();assert.equal(workHud.textContent,labels.alex.label);
 assert.equal(buttons['pick-mira'].dataset.away,'false');
 assert.equal(buttons['pick-mira'].getAttribute('aria-label'),'Выбрать Мира');
 id='mira';update();assert.equal(workHud.textContent,labels.mira.label);
 gameState.careerSystem.byResident.mira.currentShift={incident:{choiceId:null}};
 update();assert.match(workHud.textContent,/Рабочая ситуация/);
 id='resident_4';update();assert.equal(workHud.hidden,true);assert.equal(workHud.textContent,'');
 assert.match(game,/\$\('dashboard'\)\.append\(workHud\)/);
 assert.match(read('styles.css'),/#dashboard \.career-work-hud\{[^}]*grid-column:1\/-1;[^}]*white-space:normal/);
});

// R9.1 executes the live HUD binding against arbitrary resident IDs; waiting
// profiles never enter the active roster, and changing presentation is read-only.
test('R9.1: active household, actual six need values, own mood and no saved mutation',()=>{
 const source=game.slice(game.indexOf('function updateCareerHud(){'),game.indexOf('const residentSwitch='));
 const NEEDS=['hunger','energy','hygiene','fun','social','bladder'];
 const ids=['alex','mira','resident_3','resident_4'];
 const names={alex:'Алекс',mira:'Мира',resident_3:'Леон',resident_4:'Вера'};
 const actors=Object.fromEntries([...ids,'waiting_5'].map((id,i)=>[id,{mind:{mood:{value:15+i*19}},needs:Object.fromEntries(NEEDS.map((k,j)=>[k,5+i*12+j*7]))}]));
 const root={actors,careerSystem:{byResident:{resident_4:{currentShift:{incident:{choiceId:null}}}}}};
 const workHud={},rows=[],life=[];let selected='resident_4',residents=ids.slice();
 const update=vm.runInNewContext(source+';updateCareerHud',{
  workHud,game:root,activeHudResident:()=>selected,residentWorkStatus:(_,id)=>id==='resident_4'?{label:'На работе'}:null,
  syncResidentPickerWorkStatus:()=>{},$:()=>null,residentIdsForSimulation:()=>residents,
  getActor:(g,id)=>g.actors[id],residentDisplayName:(_,id)=>names[id],NEEDS,moodTone,needPresentation,
  r91Hud:{renderResidents:v=>rows.push(JSON.parse(JSON.stringify(v))),renderLife:v=>life.push(JSON.parse(JSON.stringify(v)))}
 });
 const before=JSON.stringify(root);update();
 assert.deepEqual(rows[0].map(r=>r.id),ids);assert.deepEqual(rows[0].filter(r=>r.selected).map(r=>r.id),['resident_4']);
 assert.equal(rows[0][0].tone,moodTone(15).color);assert.equal(rows[0][3].tone,moodTone(72).color);
 assert.equal(life[0].name,'Вера');assert.deepEqual(life[0].mood,moodTone(72));
 assert.deepEqual(life[0].needs,Object.fromEntries(NEEDS.map(k=>[k,needPresentation(actors.resident_4.needs[k])])));
 assert.match(workHud.textContent,/Рабочая ситуация/);
 // The source of membership shrinks after a real lifecycle command; the HUD
 // must not use legacy ID fallbacks or read the removed actor's needs.
 residents=['resident_3'];selected='resident_3';update();
 assert.deepEqual(rows[1].map(r=>r.id),['resident_3']);assert.equal(life[1].name,'Леон');assert.equal(workHud.hidden,true);
 assert.deepEqual(life[1].needs,Object.fromEntries(NEEDS.map(k=>[k,needPresentation(actors.resident_3.needs[k])])));
 assert.equal(JSON.stringify(root),before);
});

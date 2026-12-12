/** Shared by the native planner, queue, clock and HUD. Amounts are for
 * the complete active phase, before the ordinary minute decay. */
import {POOL_GRID_WIDTH as W} from './pool-topology.js';
export const POOL_ACTIVITIES=Object.freeze({
 swim:{label:'Плавать',active:'Плавает',minutes:45,effects:{fun:16,energy:-6,hygiene:-1.5}},
 train:{label:'Тренироваться',active:'Тренируется',minutes:45,effects:{fun:10,energy:-14,hunger:-4,hygiene:-3}},
 float:{label:'Лежать на воде',active:'Лежит на воде',minutes:30,effects:{fun:10,energy:2,hygiene:-.5}},
 rest:{label:'Отдыхать в воде',active:'Отдыхает в воде',minutes:30,effects:{fun:6,energy:3,hygiene:-.5}},
 chat:{label:'Общаться в бассейне',active:'Общается в бассейне',minutes:30,effects:{fun:8,energy:-1,hygiene:-.5}}
});
for(const p of Object.values(POOL_ACTIVITIES)){Object.freeze(p.effects);Object.freeze(p)}
export const newPoolMode=id=>['train','float','rest','chat'].includes(id);
export const stationary=a=>['float','rest','chat'].includes(a?.poolMode);
export const poolProfile=a=>POOL_ACTIVITIES[a?.poolMode||'swim'];
export const poolThreshold=id=>id==='train'?{energy:55,bladder:35}:{energy:30,bladder:25};
export const poolAxis=cells=>cells[2]===cells[0]+2?1:W;
export const slotFootprint=(cells,mode)=>{
 if(mode!=='float')return cells;
 const axis=poolAxis(cells);
 return [...new Set(cells.flatMap(c=>[c-axis,c,c+axis]))];
};
export function rimYaw(wet,a){
 for(const [x,y,j,yaw] of [[a-W-1,a-W,-W,0],[a-1,a,W,180],[a-W-1,a-1,-1,90],[a-W,a,1,-90]])
  if(!wet.has(x+j)&&!wet.has(y+j))return yaw;
 return null;
}
export function holdYaw(pool,a){
 if(a.poolMode==='float')return poolAxis(a.slotCells)===1?90:0;
 if(a.poolMode==='rest')return rimYaw(new Set(pool.cells),a.slotAnchor);
 const from=a.slotAnchor,to=a.waterPair.otherAnchor;
 return Math.atan2(to%W-from%W,Math.floor(to/W)-Math.floor(from/W))*180/Math.PI;
}

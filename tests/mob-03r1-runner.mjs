import {run} from './mob-03r1-probe.mjs';
import {webkit} from 'playwright';
import {mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
const dir='artifacts/mob-03r1';
await mkdir(dir,{recursive:true});
const save=async(name,value)=>{await writeFile(dir+'/'+name+'.json',JSON.stringify(value,null,2));console.log(name,JSON.stringify(value));};
const source=await readdir('src');const inventory=[];
for(const name of source.filter(x=>/\.(js|mjs)$/.test(x))){const lines=(await readFile('src/'+name,'utf8')).split('\n');for(let i=0;i<lines.length;i++)if(/\b(?:npc|neighbor|neighbour|personId|interviewerId|registerPerson|characterDirectory|byResident|residentIdsForSimulation|HOUSEHOLD_IDS|LEGACY_RESIDENT_IDS)\b/i.test(lines[i]))inventory.push({file:name,line:i+1,text:lines[i].trim().slice(0,240)});}
await writeFile(dir+'/source-inventory.json',JSON.stringify(inventory,null,2));
console.log('lexical candidate references',inventory.length,'files',new Set(inventory.map(x=>x.file)).size);
await save('node',await run());
const browser=await webkit.launch();
try{const page=await browser.newPage({viewport:{width:320,height:568}});await page.goto('http://127.0.0.1:8765/artifacts/mob-03r1/index.html');await page.waitForFunction(()=>typeof window.runMobResearch==='function');await save('webkit',await page.evaluate(()=>window.runMobResearch()));}finally{await browser.close();}

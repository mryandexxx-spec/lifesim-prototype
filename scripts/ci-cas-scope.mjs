// CI-CAS-01: independent browser lanes, no evidence reuse across commits.
import {readFileSync,appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const CAS_SCOPES=Object.freeze(["admission","locomotion","overlays","kitchen","care","final","seat"]);
const all=()=>[...CAS_SCOPES];
const oldTrigger=p=>/^(?:src\/(?:a5-admission\.mjs|appearance-recipe\.mjs|cas-create-ui\.js|character-library\.js|resident-population\.js)|scripts\/(?:stage-cas-runtime\.py|patch-playcanvas-skin\.mjs)|tests\/a5-.*|licenses\/cas-a5(?:\/.*)?|\.github\/workflows\/cas-a5-world\.yml)$/.test(p);
const wardrobe=p=>/^(?:src\/cas-wardrobe-catalog\.mjs|scripts\/(?:stage-cas-wardrobe(?:-batch-assets)?\.py|cas-wardrobe-(?:items\.py|compose\.mjs|(?:lower-)?qualification\.mjs|derive\.py|seat\.mjs)|cas-footwear-compose\.mjs)|tests\/(?:test_cas_wardrobe_(?:items|transport)\.py|cas-studio-wardrobe-transport\.test\.js)|assets\/(?:cas-footwear-v1|cas-wardrobe-(?:batch|template)-[^/]+)\/.*)$/.test(p);
const specific=p=>wardrobe(p)||oldTrigger(p)||/^(?:a5-preview\/|src\/(?:a5-|cas-runtime-|resident-activity-runtime\.js$|resident-registry\.js$)|scripts\/(?:cas-pages-layout\.py$|ci-cas-scope\.mjs$)|tests\/ci-cas-scope\.test\.js$)/.test(p);
const shared=/^(?:src\/(?:game|household|simulation|navigation|action-queue)\.js|index\.html|styles\.css|sw\.js|package(?:-lock)?\.json)$/;
export function planCasScopes(paths,{milestone=false,knownBase=true}={}){
 if(!knownBase)return all(); // never silently skip after a failed diff
 if(!Array.isArray(paths)||paths.some(p=>typeof p!=='string'))throw new TypeError('Invalid changed paths');
 const cas=paths.filter(specific);
 if(!cas.length)return [];
 if(milestone)return all(); // exact candidate still gets every original scenario at the release/domain gate
 const lanes=new Set();
 const add=(...ids)=>ids.forEach(id=>lanes.add(id));
 for(const p of cas){
  if(/^(?:src\/(?:a5-admission\.mjs|cas-create-ui\.js|character-library\.js|resident-population\.js|resident-registry\.js)|tests\/(?:a5-admission|a5-appearance-library)\.test\.js)$/.test(p)){add('admission');continue;}
  if(p==='src/resident-activity-runtime.js'){add('admission','locomotion','overlays','kitchen','care','final','seat');continue;}
  if(/^tests\/a5-seat-(?:browser\.py|seed\.mjs)$/.test(p)){add('seat');continue;}
  if(/^tests\/a5-f3c-(?:outdoors|pool)\.test\.js$/.test(p)){add('overlays','final');continue;}
  if(p==='tests/a5-f3b-utility.test.js'){add('kitchen','care');continue;}
  if(/^tests\/a5-.*(?:locomotion|walking).*\.test\.js$/.test(p)){add('locomotion');continue;}
  // Unknown shared rendering, recipes, seed generation, assets, license,
  // planner or workflow changes must exercise every lane, including admission.
  return all();
 }
 // Generic hubs can affect every CAS action once CAS work is involved.
 if(paths.some(p=>shared.test(p)))return all();
 return CAS_SCOPES.filter(id=>lanes.has(id));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [file,milestone,known]=process.argv.slice(2);
 if(!file||!['true','false'].includes(milestone)||!['true','false'].includes(known)||!process.env.GITHUB_OUTPUT)throw new Error('Invalid CAS planner invocation');
 const paths=readFileSync(file,'utf8').split('\0').filter(Boolean);
 const scopes=planCasScopes(paths,{milestone:milestone==='true',knownBase:known==='true'});
 appendFileSync(process.env.GITHUB_OUTPUT,'required='+(scopes.length>0)+'\nscopes='+JSON.stringify(scopes)+'\n');
 console.log('CAS_SCOPE_PLAN '+JSON.stringify({milestone,known,scopes}));
}



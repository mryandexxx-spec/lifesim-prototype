import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Owned renderer integration, not every consumer of the large game entry.
// A shared game.js edit must carry its directly linked feature test (R4).
const owned=new Set([
 'src/graphics-runtime.mjs','src/graphics-settings.mjs','src/graphics-settings.css',
 'src/cas-portrait-capture.mjs','src/cas-studio-host.mjs','src/cas-studio-preview.mjs',
 'tests/graphics-runtime.test.js','tests/graphics-settings.test.js',
 'tests/gfx-09-main-integration.test.js','tests/gfx-09-main-browser.mjs',
 'scripts/ci-gfx09-main.mjs','tests/ci-gfx09-main.test.js'
]);
export function graphicsMainAffected(files){
 return files.some(file=>owned.has(String(file).replace(/\\/g,'/').replace(/^\.\//,'')));
}
export function graphicsMainPlan(files){return {required:graphicsMainAffected(files)};}
function main(){
 const base=process.argv[2];let required=true,changed=null;
 if(/^[0-9a-f]{40}$/.test(base??'')){
  try{
   execFileSync('git',['cat-file','-e',base+'^{commit}'],{stdio:'pipe'});
   changed=execFileSync('git',['diff','--name-only','-z',base,'HEAD'],{encoding:'utf8'}).split('\0').filter(Boolean);
   required=graphicsMainAffected(changed);
  }catch{/* An unavailable exact comparison must not silently skip a gate. */}
 }
 console.log('GFX09 ordinary-entry affected scope',JSON.stringify({required,changed}));
 if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'required='+required+'\n');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();


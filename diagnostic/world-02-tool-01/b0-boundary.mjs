import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
const root=fileURLToPath(new URL('../../',import.meta.url)),here=fileURLToPath(new URL('./',import.meta.url));
const city=resolve(root,'src/city'),files=readdirSync(city).filter(x=>x.endsWith('.js')).map(x=>resolve(city,x));
const parse=(file,text)=>ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const banned=new Set(['localStorage','sessionStorage','document','window','navigator','fetch','eval','Function','BUILD_LOT','HOUSEHOLD_IDS']);
function check(file,text){
 const sf=parse(file,text),bad=[];
 assert.equal(sf.parseDiagnostics.length,0);
 function visit(n){
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)){
   const spec=n.moduleSpecifier;if(spec&&(!ts.isStringLiteral(spec)||!/^\.\/[-a-z]+\.js$/.test(spec.text)||!files.includes(resolve(city,spec.text))))bad.push('external-import');
  }
  if(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword)bad.push('dynamic-import');
  if(ts.isIdentifier(n)&&banned.has(n.text))bad.push(n.text);
  if(ts.isIdentifier(n)&&['alex','mira'].includes(n.text.toLowerCase()))bad.push('legacy-actor');
  if(ts.isStringLiteralLike(n)&&['alex','mira'].includes(n.text.toLowerCase()))bad.push('legacy-actor');
  ts.forEachChild(n,visit);
 }
 visit(sf);return bad;
}
for(const f of files)assert.deepEqual(check(f,readFileSync(f,'utf8')),[],relative(root,f));
assert.ok(check('bad.js',"import {BUILD_LOT} from '../construction.js'; localStorage.setItem('x','y');").includes('external-import'));
assert.ok(check('bad.js',"const a='alex';").includes('legacy-actor'));
const run=(bin,args)=>{const r=spawnSync(bin,args,{cwd:root,encoding:'utf8',timeout:45000,maxBuffer:8*1024*1024});if(r.error)throw r.error;return r;};
const ast=resolve(here,'node_modules/@ast-grep/cli-linux-x64-gnu/ast-grep');
const probe=run(ast,['run','--pattern','$ROOT.world','--lang','javascript','--json','src/city']);
assert.ok([0,1].includes(probe.status),probe.stderr);const matches=probe.stdout.trim()?JSON.parse(probe.stdout):[];assert.equal(matches.length,0);
const dep=resolve(here,'node_modules/.bin/depcruise');
const graph=run(dep,['--config',relative(root,resolve(here,'b0-graph.cjs')),'--output-type','json','src/city']);
assert.equal(graph.status,0,graph.stderr+' '+graph.stdout.slice(0,2000));
const j=JSON.parse(graph.stdout);assert.equal(j.modules.length,files.length);
assert.ok(j.modules.every(m=>m.source.startsWith('src/city/')&&m.dependencies.every(d=>!d.circular&&!d.couldNotResolve&&d.resolved.startsWith('src/city/'))));
console.log('WORLD_B0_ARCHITECTURE '+JSON.stringify({files:files.length,typescriptNegative:true,astGrepWorldMatches:matches.length,dependencyCycles:0,externalImports:0}));

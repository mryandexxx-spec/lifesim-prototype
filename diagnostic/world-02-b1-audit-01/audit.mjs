import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import ts from 'typescript';
const root=fileURLToPath(new URL('../../',import.meta.url)),here=fileURLToPath(new URL('./',import.meta.url));
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const registry=readFileSync(resolve(root,'src/resident-registry.js'),'utf8');
const readSet=name=>{
 const m=registry.match(new RegExp('const '+name+'=new Set\\(\\[([\\s\\S]*?)\\]\\)'));
 assert.ok(m,name);return [...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
};
const actor=readSet('ACTOR_FIELDS'),shared=readSet('SHARED_FIELDS'),control=readSet('CONTROL_FIELDS');
const clock=['version','minutes','speed','paused'];
const fields=new Set([...actor,...shared,...control,...clock,'activeDwellingId','people','linksByResident']);
assert.ok(actor.includes('needs')&&shared.includes('world')&&shared.includes('familyPlans')&&control.includes('selectedSim'));
const namedRoot=/^(?:root|game|state|household|candidate|next|r|alias)$/;
const commandNames=new Set(['recordFinanceChange','payHouseholdBill','proposeHomeDelivery','settleHomeDeliveries','proposePantryDelivery','projectArtSale','projectArtAdmission','projectArtCancellation','projectArtCompletion','settleGardenAction','enqueueAction','parkQueuedHead','retryBlockedAction','dispatchActionQueues','progressCareerWork','progressCareerRecruitment','prepareIndependentResidenceCommand','commitIndependentResidenceCommand','commitIndependentCheckpoint','prepareRegistryCommand','commitRegistryCommand','cancelAddressedSocial','progressPhoneCalls','startPhoneCall','settleFamilyMeals','advanceHouseholdRuntime','writeGameCandidate','save']);
const ownerFiles=new Set(['resident-registry','resident-membership','population-directory','household','resident-activity-runtime','resident-social-runtime','action-queue','finance-ledger','career-state','career-work','career-recruitment','household-bills','household-clock','marketplace-home','kitchen','gifts-leisure','gardening','garden-psychology','garden-autonomy','pool-autonomy','family-plans','phone-calls','art-market','sports-shared-watch','social-graph','life-aspirations','life-biography','life-stories','life-chains','life-opportunities','recurring-tasks','notification-history','independent-migration-stage','resident-eviction','resident-population','character-library','game']);
const line=(sf,n)=>sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1;
function key(n){
 if(ts.isPropertyAccessExpression(n))return n.name.text;
 if(ts.isElementAccessExpression(n)&&n.argumentExpression&&ts.isStringLiteralLike(n.argumentExpression))return n.argumentExpression.text;
 return null;
}
function mode(n){
 let q=n,p=q.parent;
 while(p&&(ts.isPropertyAccessExpression(p)||ts.isElementAccessExpression(p))&&p.expression===q){q=p;p=q.parent;}
 if(p&&ts.isBinaryExpression(p)&&p.left===q&&p.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&p.operatorToken.kind<=ts.SyntaxKind.LastAssignment)return 'write';
 if(p&&(ts.isPrefixUnaryExpression(p)||ts.isPostfixUnaryExpression(p))&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(p.operator))return 'write';
 if(p&&ts.isDeleteExpression(p))return 'write';
 if(p&&ts.isCallExpression(p)&&p.expression===q)return 'call';
 return 'read';
}
function extract(sf){
 const hits=[],unknown=[],calls=[];
 const imported=new Map();
 for(const n of sf.statements)if(ts.isImportDeclaration(n)&&n.importClause?.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)){
  for(const e of n.importClause.namedBindings.elements)imported.set(e.name.text,(e.propertyName??e.name).text);
 }
 function visit(n){
  if(ts.isPropertyAccessExpression(n)||ts.isElementAccessExpression(n)){
   const k=key(n),base=n.expression.getText(sf);
   if(fields.has(k)&&namedRoot.test(base))hits.push({line:line(sf,n),field:k,base,form:ts.isElementAccessExpression(n)?'computed':n.questionDotToken?'optional':'dot',mode:mode(n)});
   if(ts.isElementAccessExpression(n)&&k===null&&namedRoot.test(base))unknown.push({line:line(sf,n),base,expression:n.getText(sf).slice(0,100)});
  }
  if(ts.isVariableDeclaration(n)&&ts.isObjectBindingPattern(n.name)&&n.initializer&&namedRoot.test(n.initializer.getText(sf))){
   for(const e of n.name.elements){const k=e.propertyName??e.name;
    if((ts.isIdentifier(k)||ts.isStringLiteralLike(k))&&fields.has(k.text))hits.push({line:line(sf,e),field:k.text,base:n.initializer.getText(sf),form:'destructure',mode:'read'});}
  }
  if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)){
   const local=n.expression.text,name=imported.get(local)??local;
   if(commandNames.has(name))calls.push({line:line(sf,n),name,imported:imported.has(local)});
  }
  ts.forEachChild(n,visit);
 }
 visit(sf);return {hits,unknown,calls};
}
const fixture="// root.world\nconst s='root.shop';\nfunction f(root,k){\n root.world;\n root?.shop;\n root['kitchen'];\n root.world.outdoors.x=1;\n const {inventory}=root;\n root[k];\n function g(root){root.world;}\n}\n";
const found=extract(ts.createSourceFile('fixture.js',fixture,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS));
assert.deepEqual(found.hits.map(x=>[x.line,x.form,x.mode]),[[4,'dot','read'],[5,'optional','read'],[6,'computed','read'],[7,'dot','write'],[8,'destructure','read'],[10,'dot','read']]);
assert.deepEqual(found.unknown.map(x=>x.line),[9]);
print('fixture',{hits:found.hits.length,dynamic:found.unknown.length,shadow:'both syntax candidates, not proven same owner',commentsAndStringsExcluded:true});
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(resolve(d,e.name)):/\.m?js$/.test(e.name)?[resolve(d,e.name)]:[]);
const index=Object.fromEntries([...fields].map(f=>[f,{read:0,write:0,call:0,files:new Set(),writes:[]}]));
const dynamic=[],callMap={},focus=[];
const files=walk(resolve(root,'src')).sort();
for(const file of files){
 const rel=relative(root,file).replaceAll('\\','/'),source=readFileSync(file,'utf8');
 const sf=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 assert.equal(sf.parseDiagnostics.length,0,rel);
 const {hits,unknown,calls}=extract(sf),isFocus=ownerFiles.has(rel.split('/').at(-1).replace(/\.m?js$/,''));
 for(const h of hits){const entry=index[h.field];entry[h.mode]++;entry.files.add(rel);if(h.mode==='write'&&isFocus)entry.writes.push(rel+':'+h.line);}
 for(const u of unknown)dynamic.push({file:rel,...u});
 for(const c of calls){(callMap[c.name]??=[]).push({file:rel,line:c.line,imported:c.imported});}
 if(isFocus)focus.push({file:rel,fields:[...new Set(hits.map(h=>h.field))].sort(),writes:hits.filter(h=>h.mode==='write').length,dynamic:unknown.length,calls:calls.length});
}
for(const [field,row] of Object.entries(index))print('field',{field,reads:row.read,writes:row.write,callCandidates:row.call,files:row.files.size,writeAnchors:row.writes.slice(0,12),omittedWriteAnchors:Math.max(0,row.writes.length-12)});
for(const r of focus)print('module',r);
for(const [name,rows] of Object.entries(callMap).sort())print('command',{name,count:rows.length,anchors:rows.slice(0,24),omitted:Math.max(0,rows.length-24)});
for(const u of dynamic)print('dynamic',u);
assert.equal(Object.keys(index).length,fields.size);
assert.ok(index.world.write>0&&index.shop.write>0&&callMap.recordFinanceChange?.length>0&&callMap.advanceHouseholdRuntime?.length>0);
const run=(bin,args)=>{const x=spawnSync(bin,args,{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:32*1024*1024});if(x.error)throw x.error;assert.equal(x.status,0,x.stderr+'\n'+x.stdout.slice(0,500));return x.stdout;};
const ast=resolve(here,'node_modules/@ast-grep/cli-linux-x64-gnu/ast-grep');
const astRows=JSON.parse(run(ast,['run','--pattern','$ROOT.world','--lang','javascript','--json','src']));
assert.ok(astRows.some(x=>x.file.endsWith('game.js')));
print('ast-grep',{worldDotMatches:astRows.length,scope:'cross-check syntax only'});
const dep=resolve(here,'node_modules/.bin/depcruise');
const graph=JSON.parse(run(dep,['--no-config','--output-type','json','src']));
assert.ok(graph.modules.length>100);
const incoming={},unresolved=[];
for(const m of graph.modules)for(const d of m.dependencies??[]){
 if(d.couldNotResolve)unresolved.push({from:m.source,to:d.module});
 if(d.resolved?.startsWith('src/')&&ownerFiles.has(d.resolved.split('/').at(-1).replace(/\.m?js$/,'')))(incoming[d.resolved]??=[]).push(m.source);
}
for(const [file,callers] of Object.entries(incoming).sort())print('incoming',{file,count:callers.length,callers:callers.slice(0,24),omitted:Math.max(0,callers.length-24)});
print('unresolved-imports',{rows:unresolved});
print('result',{files:files.length,actorFields:actor.length,sharedFields:shared.length,controlFields:control.length,inventoryFields:fields.size,focusModules:focus.length,dynamic:dynamic.length,graphModules:graph.modules.length,unresolvedImports:unresolved.length,ownershipProof:false,productionChanges:false});

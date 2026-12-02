import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,relative,dirname,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import ts from 'typescript';
const root=fileURLToPath(new URL('../../',import.meta.url)),here=fileURLToPath(new URL('./',import.meta.url));
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const fields=new Set(['world','shop','financialHistory','actionQueues','kitchen','socialGraph','careerSystem','homeMarket','householdBills','phoneCalls','familyPlans','inventory','minutes','activeDwellingId']);
const namedRoot=/^(?:root|game|state|household|candidate|next|alias)$/;
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(resolve(dir,e.name)):/\.m?js$/.test(e.name)?[resolve(dir,e.name)]:[]);}
const line=(sf,n)=>sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1;
function field(n){
 if(ts.isPropertyAccessExpression(n))return n.name.text;
 if(ts.isElementAccessExpression(n)&&n.argumentExpression&&ts.isStringLiteralLike(n.argumentExpression))return n.argumentExpression.text;
 return null;
}
function accessMode(n){
 let q=n,p=q.parent;
 while(p&&(ts.isPropertyAccessExpression(p)||ts.isElementAccessExpression(p))&&p.expression===q){q=p;p=q.parent;}
 if(p&&ts.isBinaryExpression(p)&&p.left===q&&p.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&p.operatorToken.kind<=ts.SyntaxKind.LastAssignment)return 'assignment';
 if(p&&(ts.isPrefixUnaryExpression(p)||ts.isPostfixUnaryExpression(p))&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(p.operator))return 'assignment';
 if(p&&ts.isDeleteExpression(p))return 'assignment';
 if(p&&ts.isCallExpression(p)&&p.expression===q)return 'call-candidate';
 return 'read-candidate';
}
function extract(sf){
 const hits=[],unknown=[];
 function visit(n){
  if(ts.isPropertyAccessExpression(n)||ts.isElementAccessExpression(n)){
   const key=field(n),base=n.expression.getText(sf);
   if(fields.has(key))hits.push({line:line(sf,n),field:key,base,form:ts.isElementAccessExpression(n)?'computed-literal':n.questionDotToken?'optional':'dot',mode:accessMode(n),node:n});
   else if(ts.isElementAccessExpression(n)&&key===null&&namedRoot.test(base))unknown.push({line:line(sf,n),base});
  }
  if(ts.isVariableDeclaration(n)&&ts.isObjectBindingPattern(n.name)&&n.initializer){
   for(const e of n.name.elements){const k=e.propertyName??e.name;
    if((ts.isIdentifier(k)||ts.isStringLiteralLike(k))&&fields.has(k.text))hits.push({line:line(sf,e),field:k.text,base:n.initializer.getText(sf),form:'destructure',mode:'read-candidate',node:e});
   }
  }
  ts.forEachChild(n,visit);
 }
 visit(sf);return {hits,unknown};
}
const fixture=resolve(here,'fixture.js');
const program=ts.createProgram([fixture],{allowJs:true,noEmit:true,target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext});
const sf=program.getSourceFile(fixture),checker=program.getTypeChecker();
const expected=[[4,'dot','read-candidate'],[5,'optional','read-candidate'],[6,'computed-literal','read-candidate'],[7,'dot','assignment'],[8,'dot','assignment'],[9,'dot','call-candidate'],[10,'destructure','read-candidate'],[12,'dot','read-candidate'],[14,'dot','read-candidate']];
const found=extract(sf);
assert.deepEqual(found.hits.map(x=>[x.line,x.form,x.mode]),expected);
assert.deepEqual(found.unknown.map(x=>x.line),[13]);
const first=found.hits.find(x=>x.line===4).node;
const shadow=found.hits.find(x=>x.line===14).node;
const alias=found.hits.find(x=>x.line===12).node;
const symbol=checker.getSymbolAtLocation(first.expression);
assert.ok(symbol);
assert.notEqual(symbol,checker.getSymbolAtLocation(shadow.expression));
const aliasSymbol=checker.getSymbolAtLocation(alias.expression);
assert.notEqual(symbol,aliasSymbol);
assert.equal(checker.getSymbolAtLocation(aliasSymbol.valueDeclaration.initializer),symbol);
print('typescript-fixture',{expected:expected.length,actual:found.hits.length,dynamicUnresolved:found.unknown.length,shadowDistinguished:true,localAliasInitializerLinked:true});
const ast=resolve(here,'node_modules/@ast-grep/cli-linux-x64-gnu/ast-grep');
const dep=resolve(here,'node_modules/.bin/depcruise');
function run(bin,args,{allowFailure=false}={}){
 const x=spawnSync(bin,args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,timeout:60000});
 if(x.error)throw x.error;
 if(!allowFailure)assert.equal(x.status,0,x.stderr+'\n'+x.stdout.slice(0,2000));
 return x;
}
const version=run(ast,['--version']).stdout.trim();
assert.match(version,/0\.51\.3/);
const astMatches=JSON.parse(run(ast,['run','--pattern','$ROOT.world','--lang','javascript','--json',relative(root,fixture)]).stdout);
const lines=astMatches.map(x=>x.range.start.line+1);
for(const n of [4,7,8,9,12,14])assert.ok(lines.includes(n),'ast-grep missing line '+n);
assert.ok(!lines.includes(1)&&!lines.includes(3));
print('ast-grep-fixture',{version,matchedLines:lines,negativeCommentString:true,limitation:'syntax-only; bracket/destructure need separate rules'});
const t=performance.now();
const files=walk(resolve(root,'src')).sort();
const rows=[];const lexicalEdges=new Set();
for(const file of files){
 const rel=relative(root,file).replaceAll('\\','/'),source=readFileSync(file,'utf8');
 const sf=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 assert.equal(sf.parseDiagnostics.length,0,rel+' parse diagnostics');
 const {hits,unknown}=extract(sf),world=hits.filter(x=>x.field==='world'&&namedRoot.test(x.base)),shop=hits.filter(x=>x.field==='shop'&&namedRoot.test(x.base));
 const lexicalWorld=[...source.matchAll(/\b(?:root|game|state|household|candidate|next)\.world\b/g)].length;
 rows.push({file:rel,lines:source.split('\n').length,accesses:hits.length,world:world.length,shop:shop.length,lexicalWorld,assignments:hits.filter(x=>x.mode==='assignment').length,dynamic:unknown.length,anchors:hits.filter(x=>x.mode==='assignment').slice(0,3).map(({line,field,base})=>({line,field,base}))});
 for(const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](\.{1,2}\/[^'"]+)['"]/g)){
  let target=posix.normalize(posix.join(posix.dirname(rel),m[1].split('?')[0]));if(!posix.extname(target))target+='.js';
  if(target.startsWith('src/')&&existsSync(resolve(root,target)))lexicalEdges.add(rel+' -> '+target);
 }
}
print('typescript-source',{files:files.length,lines:rows.reduce((s,x)=>s+x.lines,0),accesses:rows.reduce((s,x)=>s+x.accesses,0),unresolvedDynamic:rows.reduce((s,x)=>s+x.dynamic,0),ms:Math.round(performance.now()-t),top:rows.sort((a,b)=>b.accesses-a.accesses).slice(0,10)});
const ta=performance.now();
const astActual=JSON.parse(run(ast,['run','--pattern','$ROOT.world','--lang','javascript','--json','src']).stdout);
assert.ok(astActual.some(x=>x.file.endsWith('game.js')));
print('ast-grep-source',{matches:astActual.length,ms:Math.round(performance.now()-ta),scope:'dot structural query, not alias analysis'});
const config=relative(root,resolve(here,'graph.cjs'));
const good=relative(root,resolve(here,'graph/good'));
const bad=relative(root,resolve(here,'graph/bad'));
const goodResult=run(dep,['--config',config,'--output-type','err',good]);
const badResult=run(dep,['--config',config,'--output-type','err',bad],{allowFailure:true});
const badText=badResult.stdout+'\n'+badResult.stderr;
assert.ok(badResult.status>0,badText);
assert.ok(badText.includes('no-fixture-core-to-ui')&&badText.includes('no-fixture-cycle'),badText);
print('dependency-negative',{goodExit:goodResult.status,badExit:badResult.status,forbiddenEdge:true,cycle:true});
const td=performance.now();
const actual=JSON.parse(run(dep,['--config',config,'--output-type','json','src']).stdout);
assert.ok(Array.isArray(actual.modules)&&actual.modules.length>100);
const deps=new Set();
let circular=0,unresolved=0;
for(const m of actual.modules)for(const d of m.dependencies??[]){
 if(d.circular)circular++;
 if(d.couldNotResolve)unresolved++;
 if(m.source.startsWith('src/')&&d.resolved?.startsWith('src/')&&!d.couldNotResolve)deps.add(m.source+' -> '+d.resolved);
}
assert.ok([...deps].some(x=>x.startsWith('src/game.js -> src/household.js')));
const graphOnly=[...deps].filter(x=>!lexicalEdges.has(x)),lexicalOnly=[...lexicalEdges].filter(x=>!deps.has(x));
print('dependency-source',{modules:actual.modules.length,internalEdges:deps.size,lexicalEdges:lexicalEdges.size,circularEdges:circular,unresolved,graphOnly:graphOnly.length,lexicalOnly:lexicalOnly.length,graphOnlySample:graphOnly.slice(0,8),lexicalOnlySample:lexicalOnly.slice(0,8),ms:Math.round(performance.now()-td)});
print('result',{scope:'static diagnostic only',productionChanges:false,fullOwnershipProof:false,CISelectorReplacement:false});

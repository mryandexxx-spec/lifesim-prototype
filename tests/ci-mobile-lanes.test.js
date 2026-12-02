import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MOBILE_LANES,LP03_PROBES,planMobileLanes} from '../scripts/ci-mobile-lanes.mjs';
const wf=readFileSync(new URL('../.github/workflows/ci-targeted.yml',import.meta.url),'utf8');
test('every former mobile flag/domain selects exactly its owned lane, no unrelated work',()=>{
 for(const [lane,rules] of Object.entries(MOBILE_LANES)){
  for(const flag of rules.flags)assert.deepEqual(planMobileLanes({[flag]:'true',r4_domains:'["mobile"]'},LP03_PROBES[0]).map(r=>r.lane),[lane]);
  for(const domain of rules.domains)assert.deepEqual(planMobileLanes({r4_domains:JSON.stringify(['mobile',domain])}).map(r=>r.lane),[lane]);
 }
 assert.deepEqual(planMobileLanes({r4_domains:'[]'}),[]);
 assert.deepEqual(planMobileLanes({r4_domains:'["mobile"]',cas_hud:'true'},'',{milestone:false}),[]);
 assert.throws(()=>planMobileLanes({r4_domains:'["mobile"]'}));
 assert.throws(()=>planMobileLanes({lp03_browser:'true'},'unknown'));
});
test('combined real mobile work independently schedules each LP03 probe and other named owners',()=>{
 const rows=planMobileLanes({r4_domains:'["mobile","art_market"]',cas_hud:'true',grill_r1:'true',lp03_browser:'true'},LP03_PROBES.join(' '));
 assert.equal(rows.length,9);assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 assert.deepEqual(rows.filter(r=>r.lane==='lp03_browser').map(r=>r.probe),LP03_PROBES);
 assert.deepEqual(planMobileLanes({},'',{qualification:true}).map(r=>r.id),['c1','c3','cas_hud','grill_r1']);
});
test('mobile lanes preserve browser gates and use pinned preinstalled binaries',()=>{
 const jobs=Object.fromEntries([...wf.matchAll(/^  ([\w-]+):\n([\s\S]*?)(?=^  [\w-]+:\n|(?![\s\S]))/gm)].map(m=>[m[1],m[2]]));
 const mobile=jobs['mobile-domain-qa'];assert.ok(mobile.includes('fail-fast: false'));
 for(const lane of Object.keys(MOBILE_LANES))assert.ok(mobile.includes("matrix.lane == '"+lane+"'"),lane);
 for(const [name,body] of Object.entries(jobs)){
  if(['ci-cd-r1-d-build','ci-lean-game-replay'].includes(name))continue;
  assert.ok(!body.includes('npx playwright install'),name);
  if(body.includes('playwright@1.56.1')){assert.ok(body.includes('mcr.microsoft.com/playwright:v1.56.1-noble'),name);assert.ok(body.includes('node scripts/ci-browser-ready.mjs'),name);}
 }
 assert.ok(mobile.includes('node "$probe"'));assert.ok(mobile.includes('matrix.probe'));
 assert.ok(mobile.includes('matrix.budget'));assert.ok(!mobile.includes('timeout-minutes: 38'));
});

test('setup uses a single version-checked executable witness, not a second installer',()=>{
 const setup=readFileSync(new URL('../scripts/ci-browser-ready.mjs',import.meta.url),'utf8');
 assert.ok(setup.includes("'1.56.1'")&&setup.includes('CI_BROWSER_READY')&&setup.includes('existsSync(executable)'));
 assert.equal((wf.match(/node scripts\/ci-browser-ready\.mjs/g)||[]).length,21);
});

test('container Git trust is exact-path scoped before all migrated test commands',()=>{
 const jobs=Object.fromEntries([...wf.matchAll(/^  ([\w-]+):\n([\s\S]*?)(?=^  [\w-]+:\n|(?![\s\S]))/gm)].map(m=>[m[1],m[2]]));
 const migrated=Object.entries(jobs).filter(([,body])=>body.includes('node scripts/ci-browser-ready.mjs'));
 assert.equal(migrated.length,21);
 for(const [name,body] of migrated){
  const step=body.indexOf("name: Trust only this runner's checked-out repository");
  assert.ok(step>body.lastIndexOf('uses: actions/checkout@v4')&&step<body.indexOf('uses: actions/setup-node@v4'),name);
  assert.ok(body.includes('git config --global --add safe.directory "$GITHUB_WORKSPACE"'),name);
  assert.ok(body.includes('git -C "$GITHUB_WORKSPACE" rev-parse --verify HEAD'),name);
 }
 assert.ok(jobs['care-runtime-browser'].includes('safe.directory "$GITHUB_WORKSPACE/frozen-care-baseline"'));
 assert.doesNotMatch(wf,/safe\.directory\s+["']?\*/);
});

import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {appendFileSync,existsSync,readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=process.env.CI_REPO_ROOT||fileURLToPath(new URL('../',import.meta.url));
const CORE=['tests/browser-startup-graph.test.js','tests/simulation.test.js','tests/household.test.js'];
const isCode=f=>/^(?:src\/|tests\/|scripts\/)/.test(f)||/^(?:index\.html|cas-modular-lab\.html|cas-02-2-lab\.html|cas-alex-wardrobe-lab\.html|cas-resident-footwear-lab\.html|cas-cc0-shoe-fit-lab\.html|cas-cc0-shoe-rig-lab\.html|cas-f2-footwear-lab\.html|cas-f2-c3-lab\.html|styles\.css|sw\.js|package(?:-lock)?\.json)$/.test(f)||f.startsWith('.github/workflows/');
const isUI=f=>f==='src/qsk-11-task-labels.js'||f==='src/qsk-11-toast-ui.js'||f==='src/qsk-11-view-popover.js'||f==='src/qsk-11-home-menu.js'||f==='src/qsk-11-tour-ui.js'||f==='src/qsk-11-time-ui.js'||f==='src/cas-f2-c3-lab.js'||f==='cas-f2-c3-lab.html'||f==='src/cas-f2-footwear-lab.js'||f==='src/cas-cc0-shoe-fit-lab.js'||f==='src/cas-cc0-shoe-rig-lab.js'||f==='src/cas-cc0-shoe-fit-policy.js'||/^(?:index\.html|cas-modular-lab\.html|cas-02-2-lab\.html|cas-resident-footwear-lab\.html|cas-cc0-shoe-fit-lab\.html|cas-cc0-shoe-rig-lab\.html|styles\.css|sw\.js|assets\/)/.test(f)||
  // Changes to the live needs loop or SKU sleep quality require a real WebGL boot.
  /^src\/(?:simulation|need-balance|furniture-products)\.js$/.test(f)||
  /^src\/(?:game\.js|outdoor-character-motion|camera-|mobile-|viewport-|ui|ux|meshy|.*(?:visual|presentation|render|interaction|editor|view|panel|layout|picker|controls|ui)\.js)/.test(f)||
  /^tests\/.*browser.*\.mjs$/.test(f);
const normalize=f=>f.replace(/\\/g,'/').replace(/^\.\//,'');

export function planChanges(files,root=ROOT,{iteration=false,affected=false}={}){
  const changed=[...new Set(files.map(normalize))].sort();
  const docsOnly=f=>f==='README.md'||f.startsWith('docs/')||/^[^/]+\.md$/i.test(f);
  const relevant=changed.some(f=>!docsOnly(f));
  if(!relevant)return {tests:[],release_gate:false,browser:false,cas_inventory:false,cas_baseline:false,cas_soak:false,cas_modular:false,cas_alex:false,cas_styles:false,cas_cc0:false,e5:false,integration_qa:false,fandom_tv:false,fandom_phone:false,fandom_r2a:false,fandom_r2b:false,fandom_r2c:false,changed};
  const allTests=readdirSync(path.join(root,'tests')).filter(f=>f.endsWith('.test.js')).map(f=>'tests/'+f);
  const selected=new Set(CORE);
  const changedSrc=changed.filter(f=>f.startsWith('src/')&&/\.(?:js|mjs)$/.test(f));
  const changedModules=iteration?changed.filter(f=>/^(?:src|scripts|tests)\//.test(f)&&/\.(?:js|mjs)$/.test(f)):changedSrc;
  for(const f of changed)if(allTests.includes(f))selected.add(f);
  const importsCache=new Map();
  const textCache=new Map();
  function sourceText(file){
    if(!textCache.has(file))textCache.set(file,readFileSync(path.join(root,file),'utf8'));
    return textCache.get(file);
  }
  function importsOf(file){
    if(importsCache.has(file))return importsCache.get(file);
    const output=[];
    const abs=path.join(root,file);
    if(existsSync(abs)){
      const source=sourceText(file);
      const expression=/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](\.{1,2}\/[^'"]+)['"]/g;
      for(const match of source.matchAll(expression)){
        const item=match[1].split('?')[0];
        let dependency=path.posix.normalize(path.posix.join(path.posix.dirname(file),item));
        if(!path.posix.extname(dependency))dependency+='.js';
        if(!dependency.startsWith('../')&&existsSync(path.join(root,dependency)))output.push(dependency);
      }
    }
    importsCache.set(file,output);
    return output;
  }
  function closure(file,seen=new Set()){
    if(seen.has(file))return seen;
    seen.add(file);
    // Iteration traverses test helpers, but does not fan out through every production import.
    if(!iteration||!file.startsWith('src/'))for(const dependency of importsOf(file))closure(dependency,seen);
    return seen;
  }
  // A shared entry point has many unrelated consumers. In iteration only, a changed
  // feature suite must directly reference/import that hub before its incidental
  // consumers are deferred. Core, named, explicit and changed suites remain.
  const sharedHubs=['src/game.js','src/household.js','src/simulation.js',...(affected?['src/resident-activity-runtime.js']:[])];
  const authored=changed.filter(f=>allTests.includes(f)&&!/^tests\/ci-/.test(f));
  const scopedHubs=iteration?sharedHubs.filter(hub=>changedSrc.includes(hub)&&existsSync(path.join(root,hub))&&authored.some(f=>{
    const deps=closure(f);return deps.has(hub)||[...deps].some(d=>/^(?:tests|scripts)\//.test(d)&&existsSync(path.join(root,d))&&sourceText(d).includes(hub));
  })):[];
  const directModules=changedModules.filter(f=>!scopedHubs.includes(f));
  const covered=new Set(scopedHubs);
  for(const file of allTests){
    const deps=closure(file);
    // Legacy tests also read live source as text or run it through VM. Retain
    // exact literal source references in every transitive test helper.
    for(const dep of deps){
      if(!directModules.length)break;
      if(!/^(?:tests|scripts)\//.test(dep)||!existsSync(path.join(root,dep)))continue;
      const source=sourceText(dep);
      for(const changedPath of directModules){
        if(source.includes(changedPath)||deps.has(changedPath)){
          covered.add(changedPath);selected.add(file);
        }
      }
      // Opaque readers may assemble paths dynamically. When not statically
      // attributable, keep the suite in the conservative reader union.
      if(!iteration&&changedSrc.length&&/\b(?:readFileSync|readFile|createReadStream|runInNewContext|runInContext|vm\.Script)\b/.test(source)&&!/(?:src\/)[\w.-]+\.(?:js|mjs)/.test(source))selected.add(file);
    }
    if(directModules.some(source=>deps.has(source)))selected.add(file);
    for(const source of changedSrc){
      const stem=path.posix.basename(source).replace(/\.m?js$/,'').replace(/-(?:ui|visual|engine|runtime|state|core)$/,'');
      if(stem.length>=5&&file.toLowerCase().includes(stem.toLowerCase()))selected.add(file);
    }
  }
  const extra=[
    [/^(?:src\/(?:wash-workspace\.mjs|a5-kitchen-motion\.mjs|meshy-furniture-policy\.js)|assets\/furniture\/meshy-room-v2\/(?:sink\.farm\.q-a1-72ded944\.(?:glb|NOTICE\.txt)|thumbnails\/sink\.farm\.q-a1-72ded944\.png)|tests\/(?:wash-workspace\.test\.js|sink-farm-contact\.test\.js|wash-retail-browser\.py)|\.github\/workflows\/pages\.yml|sw\.js|index\.html)$/,['tests/wash-workspace.test.js','tests/sink-farm-contact.test.js','tests/life-dish-r1.test.js','tests/f4g-kitchen.test.js','tests/native-cooking-base.test.js']],
    // Fitted stone bytes, deployment identity and browser QA are not ESM imports.
    [/^(?:assets\/furniture\/meshy-room-v3\/(?:prep\.stone\.q-a1-6d5ea218\.(?:glb|NOTICE\.txt)|thumbnails\/prep\.stone\.q-a1-6d5ea218\.png|manifest\.json)|src\/(?:meshy-room-v3-data\.js|prep-worktop-profile\.mjs)|tests\/(?:prep-stone-contact\.test\.js|prep-oak-b1-browser-setup\.py|prep-worktop-(?:browser\.py|observer\.mjs))|\.github\/workflows\/pages\.yml|sw\.js|index\.html)$/,['tests/prep-stone-contact.test.js','tests/meshy-v2-integration.test.js','tests/meshy-v3-integration.test.js']],
    [/^(?:src\/(?:prep-board-visual|prep-worktop-profile|a5-kitchen-motion)\.mjs|tests\/fitted-prep-routing\.test\.js)$/,['tests/fitted-prep-routing.test.js']],
    // Exact modern stove contact is an asset/QA dependency, not a production import.
    [/^(?:assets\/furniture\/meshy-room-v2\/(?:kitchen_stove\.glb|thumbnails\/stove\.modern\.b2-[a-f0-9]{8}\.png)|tests\/modern-stove-(?:contact-geometry\.mjs|thumbnail\.py))$/,['tests/modern-stove-contact.test.js']],
    // Exact cookware bytes and Pages inventory are not source-import dependencies.
    [/^(?:assets\/props\/(?:(?:copper-pot-a1-f8886e25|copper-spoon-a1-73510947)\.glb|copper-cookware\.NOTICE\.txt)|\.github\/workflows\/pages\.yml|sw\.js|index\.html)$/,['tests/copper-cookware.test.js']],
    // F1 source-text contracts do not import the live modules they inspect.
    [/^(?:index\.html|styles\.css|\.github\/workflows\/pages\.yml|src\/(?:household|game|window-mount|qsk-11-home-menu|toilet-interaction)\.js)$/,['tests/furniture-f1-integration.test.js']],
    // Extracted live queue labels need UI/touch regression even when game.js itself is unchanged.
    [/^src\/qsk-11-task-labels\.js$/,['tests/qsk-01-social-queue.test.js','tests/qsk-08-touch-ux.test.js','tests/ui-nonblocking.test.js','tests/qsk-11-task-labels.test.js']],
    [/^src\/qsk-11-toast-ui\.js$/,['tests/qsk-11-toast-ui.test.js','tests/ui-nonblocking.test.js','tests/qsk-08-touch-ux.test.js','tests/qsk-01-social-queue.test.js','tests/q1-q4-regression.test.js']],
    [/^src\/qsk-11-view-popover\.js$/,['tests/qsk-11-view-popover.test.js','tests/ui-nonblocking.test.js','tests/qsk-08-touch-ux.test.js','tests/qsk-01-social-queue.test.js','tests/q1-q4-regression.test.js','tests/ui4-integration.test.js','tests/ui7-integration.test.js']],
    [/^src\/qsk-11-home-menu\.js$/,['tests/qsk-11-home-menu.test.js','tests/ui-nonblocking.test.js','tests/qsk-08-touch-ux.test.js','tests/ui4-integration.test.js','tests/ui7-integration.test.js','tests/q1-q4-regression.test.js','tests/parcel-editor.test.js']],
    // Legacy source-text UI assertions span menu entry, bootstrap and Safari cache.
    [/^(?:index\.html|src\/game\.js)$/,['tests/ui4-integration.test.js','tests/ui7-integration.test.js','tests/qsk-11-toast-ui.test.js','tests/qsk-11-view-popover.test.js']],
    // Live storage boundary is inspected as source, not imported by the Node suite.
    [/^src\/game\.js$/,['tests/cas-01-population-save.test.js']],
    // HUD layout contract executes a live source binding and inspects markup/CSS.
    [/^(?:src\/(?:game|hud-panel|ui-layout)\.js|index\.html|styles\.css)$/,['tests/hud-panel.test.js']],
    // PF-01 extracts live game.js HUD and pool helpers rather than importing game.js.
    [/^(?:src\/(?:game|resident-hud|career-work)\.js|index\.html|styles\.css)$/,['tests/pf-01.test.js']],
    // Legacy source-level VM tests extract live UI functions, not ESM imports.
    // They MUST run whenever the resident HUD or career phone is edited.
    [/^src\/(?:game|career-phone-ui)\.js$/,[
      'tests/q1-q4-regression.test.js',
      'tests/ui-live-plan.test.js','tests/ui-nonblocking.test.js']],
    [/^src\/(?:camera-|mobile-gesture|world-interactions)/,['tests/camera-gestures.test.js','tests/ray-picking.test.js']],
    [/^src\/(?:kitchen|ready-food|dining|household)/,['tests/f4g-kitchen.test.js','tests/life-food-r1.test.js']],
    [/^src\/(?:finance-|household-bills)/,['tests/w4a-finance.test.js','tests/w4c-bills.test.js']],
    [/^src\/(?:phone-|career-phone-ui|household|social-graph|social-need)/,['tests/phone-platform-r1.test.js']],
    [/^src\/(?:action-queue|navigation|simulation)/,['tests/manual-priority-queue-stability.test.js','tests/navigation.test.js']],
    [/^(?:index\.html|sw\.js|src\/(?:model-cache|loading-progress|viewport-health|game)\.js)$/,
      ['tests/qsk-02-startup-faults.test.js']],
    [/^(?:index\.html|styles\.css|src\/(?:action-queue|resident-social-runtime|household|social-graph|resident-hud|game)\.js)$/,
      ['tests/qsk-01-social-queue.test.js']],
    [/^src\/(?:pool-|gardening|outdoor-)/,['tests/lot-e2-overlap-recovery.test.js','tests/lot-c3c.test.js']],
    [/^(?:\.github\/workflows\/|scripts\/ci-|tests\/ci-)/,['tests/ci-target.test.js']],
    [/^\.github\/workflows\/pages\.yml$/,['tests/m4-release.test.js']]
  ];
  for(const [pattern,names] of extra)if(changed.some(f=>pattern.test(f)&&!(affected&&scopedHubs.includes(f)&&names.some(n=>['tests/f4g-kitchen.test.js','tests/phone-platform-r1.test.js'].includes(n)))))
    for(const name of names)if(allTests.includes(name))selected.add(name);
  // Structural game.js extraction can invalidate any legacy source contract.
  // Run every Node suite before merging this boundary, not only imported modules.
  if(!iteration&&changed.some(f=>f==='src/qsk-11-home-menu.js'||f==='src/qsk-11-tour-ui.js'||f==='src/qsk-11-time-ui.js'||f==='tests/pf-01.test.js'))for(const file of allTests)selected.add(file);
  // Full release gate uses generated assets, not the pre-generation subset.
  // Shared/unknown source and any deployment/build boundary fail closed.
  const release_gate=changed.some(f=>!docsOnly(f)&&(
    f==='src/game.js'||f==='src/household.js'||f==='src/simulation.js'||
    /^(?:assets\/|scripts\/|\.github\/|[^/]+\.(?:html|css|json|webmanifest|svg)$|sw\.js$)/.test(f)||
    (f.startsWith('src/')&&(!covered.has(f)||!existsSync(path.join(root,f))))||
    (!f.startsWith('src/')&&!f.startsWith('tests/'))));
  const tests=[...selected].filter(f=>allTests.includes(f)).sort();
  const micro_ux=changed.some(f=>
    /^(?:src\/(?:micro-ux|camera-controls)\.js|tests\/micro-ux-r1-browser-smoke\.mjs)$/.test(f));
  const qsk_02=changed.some(f=>
    /^(?:index\.html|sw\.js|src\/(?:model-cache|loading-progress|viewport-health|game)\.js|tests\/qsk-02-startup-faults(?:-browser\.mjs|\.test\.js))$/.test(f));
  const load_truth=changed.some(f=>
    /^(?:src\/loading-progress\.js|tests\/load-truth-r1-browser-smoke\.mjs)$/.test(f));
  const fridge_ux=changed.some(f=>
    /^(?:src\/fridge-ui(?:-dom)?\.js|tests\/fridge-ux-r2-browser-smoke\.mjs)$/.test(f));
  const grill_r1=changed.some(f=>
    /^(?:src\/grill-(?:r1|catalog)\.js|tests\/grill-r1-browser-smoke\.mjs)$/.test(f));
  const phone_platform=changed.some(f=>
    /^(?:src\/(?:phone-app-registry|phone-calls|career-phone-ui)\.js|tests\/phone-platform-r1-browser-smoke\.mjs)$/.test(f));
  const fandom_tv=changed.some(f=>
    /^(?:src\/sports-tv\.js|tests\/fandom-r1-c-browser-smoke\.mjs)$/.test(f));
  const fandom_phone=changed.some(f=>
    /^(?:src\/sports-phone-model\.js|tests\/fandom-r1-d-browser-smoke\.mjs)$/.test(f));
  const fandom_r2a=changed.some(f=>
    /^(?:src\/(?:sports-catalog|sports-calendar|sports-tv|sports-phone-model|career-phone-ui)\.js|tests\/fandom-r2-a-browser-smoke\.mjs)$/.test(f));
  const fandom_r2b=changed.some(f=>
    /^(?:src\/(?:sports-identity|furniture-catalog|furniture-products|furniture-procedural-library|furniture-editor|career-phone-ui|game)\.js|tests\/fandom-r2-b-browser-smoke\.mjs)$/.test(f));
  const fandom_r2c=changed.some(f=>
    /^(?:src\/(?:sports-shared-watch|action-queue|household|sports-phone-model|career-phone-ui|game)\.js|tests\/fandom-r2-c-browser-smoke\.mjs)$/.test(f));
  const cas_soak=changed.some(f=>
    /^(?:tests\/cas-01-8-browser-smoke\.mjs|src\/(?:household|resident-activity-runtime|resident-social-runtime|career-work|career-scheduler|finance-ledger|action-queue|game|resident-hud)\.js)$/.test(f));
  const cas_modular=changed.some(f=>
    /^(?:scripts\/build-cas-modular-mannequin\.mjs|tests\/cas-02-1-b-browser-smoke\.mjs|src\/character-lab(?:-config)?\.js|cas-modular-lab\.html|cas-02-2-lab\.html)$/.test(f));
  const cas_alex=changed.some(f=>
    /^(?:scripts\/(?:cas-source-asset-audit|build-cas-alex-wardrobe)\.mjs|tests\/cas-02-1-d-(?:source-audit|wardrobe)\.test\.js|tests\/cas-02-1-d-browser-smoke\.mjs|src\/character-lab(?:-config)?\.js|cas-alex-wardrobe-lab\.html)$/.test(f));
  const cas_styles=changed.some(f=>
    /^(?:scripts\/build-cas-resident-footwear-v2\.mjs|tests\/cas-02-1-e-(?:footwear\.test\.js|browser-smoke\.mjs)|src\/character-lab(?:-config)?\.js|cas-resident-footwear-lab\.html)$/.test(f));
  const cas_cc0=changed.some(f=>
    /^(?:(?:src\/cas-f2-footwear-lab\.js|cas-f2-footwear-lab\.html|tests\/cas-02-1-f2-c2-browser-smoke\.mjs|tests\/cas-02-1-f2-c2-runtime\.test\.js)|(?:scripts\/cas-02-1-f2-real-source-audit\.mjs|tests\/cas-02-1-f2-real-sources\.test\.js)|scripts\/cas-02-1-f0-download-assets\.mjs|scripts\/cas-02-1-f1-split-dress\.mjs|scripts\/cas-02-1-f1-alex-underfoot\.mjs|src\/cas-cc0-shoe-fit-policy\.js|tests\/cas-02-1-f0-(?:sources\.test\.js|browser-smoke\.mjs)|tests\/cas-02-1-f1-(?:shoe-split\.test\.js|ankle-fit\.test\.js|browser-smoke\.mjs)|cas-cc0-shoe-fit-lab\.html|cas-cc0-shoe-rig-lab\.html|src\/cas-cc0-shoe-fit-lab\.js|src\/cas-cc0-shoe-rig-lab\.js)$/.test(f));
  const cas_c3=changed.some(f=> /^(?:cas-f2-(?:c3|c4b)-lab\.html|src\/cas-f2-(?:c3|c4b)-lab\.js|tests\/cas-02-1-f2-(?:c3-|c4[bc]).*|scripts\/cas-(?:c3|c4|c4c)-.*|assets\/characters\/cas-c3\/.*)$/.test(f));
  const cas_hud=changed.some(f=>/^(?:src\/(?:resident-hud|career-phone-ui|game|action-queue|resident-social-runtime|household|social-graph)\.js|index\.html|styles\.css|tests\/(?:cas-01-7-browser-smoke\.mjs|qsk-01-social-queue\.test\.js))$/.test(f));
  const cas_inventory=changed.some(f=>['scripts/cas-00-dependency-inventory.mjs','tests/cas-00-dependency-inventory.test.js'].includes(f));
  const cas_baseline=changed.includes('tests/cas-00-browser-baseline.mjs');
  const career_shifts=changed.some(f=>
    /^(?:src\/career-rank-schedules\.js|tests\/career-shifts-r1-browser-smoke\.mjs)$/.test(f));
  return {tests,scopedHubs,release_gate,cas_inventory,cas_baseline,browser:(iteration&&changedSrc.length>0)||changed.some(isUI)||qsk_02||cas_hud||cas_c3||career_shifts||phone_platform||fandom_tv||fandom_phone||fandom_r2a||fandom_r2b||fandom_r2c||cas_soak,qsk_02,micro_ux,load_truth,fridge_ux,grill_r1,career_shifts,phone_platform,
    fandom_tv,fandom_phone,fandom_r2a,fandom_r2b,fandom_r2c,
    cas_modular,cas_alex,cas_styles,cas_cc0,cas_c3,e5:changed.includes('tests/lot-e5-browser-smoke.mjs'),
    integration_qa:changed.includes('tests/life-integration-qa-browser.mjs'),cas_hud,cas_soak,changed};
}


// R4: one impact scope in draft, domain and ordinary Pages. A shared
// integration entry point is not an owner of every subsystem it imports.
// Keep inexpensive common contracts and require authored directly linked
// evidence for changes to the three broad runtime hubs. Dedicated browser
// gates are selected by subsystem owners or their actual probes, not a phase,
// title, branch, cache-version bump, or incidental import of game.js.
export function classifyIndex(before,after){
  if(typeof before!=='string'||typeof after!=='string')return 'unknown';
  const canonical=s=>s.replace(/(["']\.\/src\/[\w.-]+\.js)\?v=[\w.-]+(?=["'])/g,'$1');
  if(canonical(before)===canonical(after))return 'cache-only';
  const scripts=s=>[...canonical(s).matchAll(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi)].map(m=>m[0]);
  const importmap=s=>/^<script\b[^>]*\btype\s*=\s*["']importmap["']/i.test(s);
  if(JSON.stringify(scripts(before).filter(s=>!importmap(s)))!==JSON.stringify(scripts(after).filter(s=>!importmap(s))))return 'bootstrap';
  return JSON.stringify(scripts(before))===JSON.stringify(scripts(after))?'markup':'module-wiring';
}

const SPECIALTY={
 'ci-lean-game-replay':/^(?:scripts\/ci-lean-fault-replay\.mjs|tests\/ci-lean-route\.test\.js|tests\/ci-lean-browser-smoke\.mjs)$/,
 'care-seam-parity':/^(?:src\/(?:care-context|care-capability|legacy-care-walk|qsk-06-utility-autonomy)\.js|tests\/care-baseline-parity\.test\.js)$/,
 'care-runtime-browser':/^(?:src\/(?:care-context|care-capability|legacy-care-walk|qsk-06-utility-autonomy)\.js|tests\/care-runtime-browser\.mjs)$/,
 'ls06-dialogue':/^tests\/ls-06-dialogue-browser\.mjs$/,
 'gc-08-life-biography':/^(?:src\/life-biography(?:-ui)?\.js|tests\/gc-08-life-biography(?:-browser\.mjs|\.test\.js))$/,
 'gc-07-life-aspirations':/^(?:src\/life-aspirations(?:-ui)?\.js|tests\/gc-07-life-aspirations(?:-browser\.mjs|\.test\.js)|tests\/lp-06-motives-browser\.mjs)$/,
 'gc-06-recurring-tasks':/^(?:src\/recurring-tasks(?:-ui)?\.js|tests\/gc-06-recurring-tasks(?:-browser\.mjs|\.test\.js))$/,
 'gc-05-skill-pacing':/^(?:src\/(?:skills-engine|skill-registry)\.js|tests\/gc-05-skill-compare\.mjs|tests\/gc-05-skill-pacing\.test\.js)$/,
 'gc-05-career-pacing':/^(?:src\/(?:career-progression|career-seniority)\.js|tests\/gc-05-skill-compare\.mjs|tests\/gc-05-career-pacing\.test\.js)$/,
 'gc-03-adaptive-sleep':/^(?:src\/(?:sleep-acceleration|need-balance)\.js|tests\/gc-03-adaptive-(?:sleep\.test\.js|compare\.mjs))$/,
 'gc-03-actual-autonomy':/^(?:src\/sleep-acceleration\.js|tests\/gc-03-adaptive-(?:sleep\.test\.js|compare\.mjs))$/,
 'gc-04-09-c4-ux':/^(?:src\/art-market\.js|tests\/gc-04-09-c4-browser\.mjs)$/,
 'ci-cd-r1-d-build':/^scripts\/ci-cd-r1-d-benchmark\.py$/,
 'ci-cd-r1-d-parity':/^scripts\/ci-cd-r1-d-benchmark\.py$/,
 'ux3-06-input-ownership':/^(?:src\/mobile-gesture-policy\.js|tests\/ux3-06-(?:browser\.mjs|furniture-labels\.test\.js))$/,
 'ux3-15-camera-recovery':/^(?:src\/camera-controls\.js|tests\/ux3-15-(?:browser\.mjs|camera-recovery\.test\.js))$/,
 'gc-04-09-food-ui':/^(?:tests\/gc-04-09-food-(?:browser\.mjs|(?:enjoyment|ui)\.test\.js))$/,
 'life-qol-r1c-shower':/^(?:src\/(?:shower-interaction|meshy-shower-runtime)\.js|tests\/life-qol-r1c[-.].*)$/,
 'pf-14-garden-care':/^(?:src\/(?:garden-autonomy|garden-psychology|garden-presentation|gardening)\.js|tests\/pf-14-.*)$/,
 'pf-13-flowers':/^(?:tests\/pf-13-.*|\.github\/workflows\/pf-13-flower-batch\.yml)$/,
 'life-qol-r1-ab':/^(?:tests\/life-qol-r1-ab.*|\.github\/workflows\/life-qol-r1-ab\.yml)$/,
 'pf-15-speed':/^(?:src\/sleep-acceleration\.js|tests\/pf-15-.*|tests\/gc-03-adaptive-sleep\.test\.js)$/,
 'gq-playtest':/^(?:scripts\/gq-.*|tests\/gq-.*|\.github\/workflows\/gq-playtest\.yml)$/,
 'of-integration-e':/^(?:src\/pool-(?:visual|swim-runtime|equipment)\.js|tests\/of-(?:integration-e\.test\.js|e-browser-smoke\.mjs))$/,
 'pf-12-rotation':/^(?:tests\/pf-12-.*|\.github\/workflows\/pf-12-rotation\.yml)$/,
 'of-integration-d':/^(?:src\/of-outdoor-(?:assets|visual)\.js|tests\/of-(?:integration-d\.test\.js|d-browser-smoke\.mjs))$/,
 'of-integration-c':/^(?:src\/of-garden-(?:assets|visual)\.js|tests\/of-(?:integration-c\.test\.js|c-browser-smoke\.mjs))$/,
 'of-integration-b':/^(?:src\/of-vegetation-(?:assets|visual|far-data)\.js|tests\/of-(?:integration-b\.test\.js|b-browser-smoke\.mjs))$/,
 'of-integration-a':/^(?:src\/of-interior-assets\.js|tests\/of-(?:integration-a\.test\.js|a-browser-smoke\.mjs))$/,
 'cf-cpu-portability':/^(?:scripts\/cf-cpu-.*|tests\/cf-cpu-.*|\.github\/workflows\/cf-cpu-portability\.yml)$/,
 'cas-c4-female-source-audit':/^(?:scripts\/cas-c4-(?:source-audit|mira-sources)\.py|tests\/test_cas_c4_source_audit\.py)$/
};
const MOBILE_FLAGS=['parcel_editor','cas_baseline','cas_hud','cas_soak','qsk_02','cas_modular','cas_alex','cas_styles','cas_cc0','cas_c3','e5','fixture_motion','integration_qa','micro_ux','load_truth','fridge_ux','grill_r1','career_shifts','phone_platform','fandom_tv','fandom_phone','fandom_r2a','fandom_r2b','fandom_r2c','lp03_browser'];
export function planAffectedChanges(files,root=ROOT,{indexImpact='unknown'}={}){
  const direct=planChanges(files,root,{iteration:true,affected:true});
  const changed=direct.changed;
  const has=pattern=>changed.some(f=>pattern.test(f));
  const result={...direct};
  // Separate exact domain owners from shared integration hubs.
  // Source contracts for those hubs remain in direct.tests.
  result.qsk_02=has(/^(?:sw\.js|package(?:-lock)?\.json|src\/(?:model-cache|loading-progress|viewport-health|qsk-09-save-safety)\.js|tests\/qsk-02-startup-faults(?:-browser\.mjs|\.test\.js))$/)||(changed.includes('index.html')&&['bootstrap','unknown'].includes(indexImpact));
  result.cas_hud=has(/^(?:src\/(?:resident-hud|resident-population|resident-membership|resident-registry|career-phone-ui|action-queue|resident-social-runtime|social-graph|qsk-11-task-labels)\.js|tests\/(?:cas-01-7-browser-smoke\.mjs|qsk-01-social-queue\.test\.js))$/);
  result.cas_soak=has(/^(?:src\/(?:resident-population|resident-membership|resident-registry|resident-social-runtime|career-work|career-scheduler|finance-ledger|action-queue)\.js|tests\/cas-01-8-(?:browser-smoke\.mjs|soak\.test\.js))$/);
  result.fandom_r2a=has(/^(?:src\/(?:sports-catalog|sports-calendar|sports-tv|sports-phone-model)\.js|tests\/fandom-r2-a[^/]*\.(?:mjs|js))$/);
  result.fandom_r2b=has(/^(?:src\/sports-identity\.js|tests\/fandom-r2-b[^/]*\.(?:mjs|js)|assets\/[^/]*sports[^/]*\/.*)$/);
  result.fandom_r2c=has(/^(?:src\/(?:sports-shared-watch|sports-phone-model)\.js|tests\/fandom-r2-c[^/]*\.(?:mjs|js))$/);
  result.parcel_editor=has(/^src\/(?:qsk-11-home-menu|parcel-editor-ui|parcel-journal)\.js$/)||has(/^tests\/parcel-editor[^/]*\.(?:mjs|js)$/);
  result.fixture_motion=has(/^(?:src\/(?:outdoor-character-motion|meshy-furniture-visual|pool-visual)\.js|tests\/fixture-motion-browser-smoke\.mjs|assets\/furniture\/meshy-room-v2\/(?:cream_fridge|glass_shower|bathroom_toilet)\.glb)$/);
  result.lp03_browser=has(/^tests\/lp-03-.*(?:browser|fixture)\.mjs$/)||(existsSync(path.join(root,'tests/lp-03-b3-browser.mjs'))&&has(/^src\/(?:hobby-reading|hobby-content|music-listening|music-audio|music-movement|paired-hobby|reading-journey|painting|activity-session|activity-registry)\.js$/));
  const domains=Object.entries(SPECIALTY).filter(([,p])=>has(p)).map(([key])=>key);
  const mark=(key,condition)=>{if(condition)domains.push(key);};
  mark('router_replay',changed.includes('scripts/ci-lean-r4-replay.mjs'));
  mark('art_market',has(/^(?:src\/(?:art-market|painting-gallery)\.js|tests\/gc-04-09-art-market-(?:browser\.mjs|ui\.test\.js))$/));
  mark('qsk_03',has(/^tests\/qsk-03-(?:browser-baseline\.mjs|metrics\.test\.js)$/));
  mark('qsk_04',has(/^(?:scripts\/qsk-04-asset-qa\.mjs|tests\/qsk-04-.*|assets\/characters\/(?:meshy-casual-v1|meshy-mira-mobile-v1)\.glb)$/));
  mark('qsk_05',has(/^(?:scripts\/qsk-05-contact-matrix\.mjs|tests\/qsk-05-.*)$/));
  mark('cas_morph',has(/^(?:scripts\/cas-02-2-morphs\.mjs|tests\/cas-02-2-.*|cas-02-2-lab\.html)$/));
  // Preserve required shared geometry dependencies, but do not run the
  // completed C3 visual/fit qualification just to prepare an input for C4.
  const c3=has(/^(?:scripts\/cas-c3-.*|src\/cas-f2-c3-lab\.js|cas-f2-c3-lab\.html|tests\/cas-02-1-f2-c3-.*|assets\/characters\/cas-c3\/(?!c4).*)$/);
  const c4b=c3||has(/^(?:scripts\/cas-c4-(?!source-audit).*|src\/cas-f2-c4b-lab\.js|cas-f2-c4b-lab\.html|tests\/cas-02-1-f2-c4b.*|assets\/characters\/cas-c3\/c4-(?!c-).*)$/);
  const c4c=c3||has(/^(?:scripts\/cas-c4c-.*|scripts\/cas-c4-open-upper\.mjs|scripts\/cas-c4-(?:source-verify\.mjs|mira-sources\.py)|tests\/cas-02-1-f2-c4c.*|assets\/characters\/cas-c3\/c4c-.*)$/);
  const c4sources=c4b||c4c||has(/^scripts\/cas-c4-source-audit\.py$/);
  mark('cas_c3_visual',c3);mark('cas_c3_prepare',c3||c4b||c4c);mark('cas_c4_sources',c4sources);mark('cas_c4b',c4b);mark('cas_c4c',c4c);
  result.cas_c3=c3||c4b||c4c||c4sources;
  // Real browser work only for a named domain; boot alone cannot activate
  // the extended browser job. Art and diagnostics have their own owners.
  mark('lp04_habits',has(/^(?:src\/hobby-habits\.js|tests\/lp-04-habits-browser\.mjs)$/));
  mark('mobile',MOBILE_FLAGS.some(f=>result[f]===true)||domains.some(d=>['art_market','qsk_03','qsk_04','qsk_05','cas_morph','lp04_habits'].includes(d)));
  if(result.cas_soak&&existsSync(path.join(root,'tests/cas-01-8-soak.test.js')))result.tests=[...new Set([...result.tests,'tests/cas-01-8-soak.test.js'])].sort();
  result.domains=[...new Set(domains)].sort();
  result.browser=Boolean(direct.browser||result.qsk_02||result.cas_hud||result.cas_soak||result.lp03_browser);
  // A shared-hub change without directly linked authored feature tests is
  // an unresolved scope, not a reason to run hundreds of unrelated tests.
  result.scopeReview=changed.filter(f=>['src/game.js','src/household.js','src/simulation.js','src/resident-activity-runtime.js'].includes(f)&&!(direct.scopedHubs||[]).includes(f));
  return result;
}

// The dependency plan may recommend a full run; it must not authorize one.
export function checkNodeSelection(tests,allTests,approved=false){
  const count=new Set(tests).size,total=new Set(allTests).size;
  const full=total>0&&allTests.every(file=>tests.includes(file));
  assert.ok(!full||approved===true,
    'Complete Node suite requires explicit owner-approved ci:full-regression label event');
  return {count,total,full};
}

function main(){
  const supplied=process.env.CI_BASE_SHA;
  const base=supplied&&!/^0+$/.test(supplied)?supplied:execFileSync('git',['rev-parse','HEAD^'],{encoding:'utf8'}).trim();
  assert.match(base,/^[0-9a-f]{40}$/,'missing exact comparison base');
  const buffer=execFileSync('git',['diff','--name-only','-z',base+'...HEAD'],{encoding:'buffer'});
  const changed=buffer.toString('utf8').split('\0').filter(Boolean);
  let indexImpact='unknown';
  if(changed.includes('index.html')){
    try{indexImpact=classifyIndex(execFileSync('git',['show',base+':index.html'],{encoding:'utf8'}),readFileSync(path.join(ROOT,'index.html'),'utf8'));}catch{}
  }
  const plan=planAffectedChanges(changed,ROOT,{indexImpact});
  console.log('CI-LEAN R4 phase: same affected scope for iteration, domain qualification and Pages');
  console.log('R4 index impact:',indexImpact,'dedicated domain plan:',JSON.stringify(plan.domains));
  assert.ok(!plan.scopeReview.length||process.env.CI_FULL_REGRESSION_APPROVED==='true','Unresolved shared runtime scope; add directly linked feature tests (no automatic broad regression): '+plan.scopeReview.join(', '));
  console.log('CI changed files:',JSON.stringify(plan.changed));
  console.log('R3 shared-hub incidental consumers deferred (authored direct feature evidence):',JSON.stringify(plan.scopedHubs||[]));
  for(const file of plan.changed.filter(f=>/\.(?:js|mjs)$/.test(f)&&/^(?:src|tests|scripts)\//.test(f))){
    if(!existsSync(path.join(ROOT,file)))continue;
    console.log('Syntax:',file);
    const checked=spawnSync(process.execPath,['--check',file],{cwd:ROOT,stdio:'inherit'});
    assert.equal(checked.status,0,'JavaScript syntax failed: '+file);
  }
  for(const file of ['src/game.js','sw.js']){
    const checked=spawnSync(process.execPath,['--check',file],{cwd:ROOT,stdio:'inherit'});
    assert.equal(checked.status,0,'Critical startup syntax failed: '+file);
  }
  const allTests=readdirSync(path.join(ROOT,'tests')).filter(f=>f.endsWith('.test.js')).map(f=>'tests/'+f);
  console.log('CI full-regression recommendation:',Boolean(plan.release_gate),'not an execution authorization');
  console.log('Selected Node regression files:',plan.tests.length,'of',allTests.length,plan.tests.join(' '));
  checkNodeSelection(plan.tests,allTests,process.env.CI_FULL_REGRESSION_APPROVED==='true');
  if(plan.tests.length){
    const run=spawnSync(process.execPath,['--test',...plan.tests],{cwd:ROOT,stdio:'inherit'});
    assert.equal(run.status,0,'Targeted Node tests failed');
  }
  console.log('Browser smoke:',plan.browser?'required':'not needed');
  console.log('QSK-02 mobile startup and failure injection:',plan.qsk_02?'required':'not needed');
  console.log('LOAD-TRUTH-R1 two-viewport stages:',plan.load_truth?'required':'not needed');
  console.log('FRIDGE-UX-R2 two-viewport touch:',plan.fridge_ux?'required':'not needed');
  console.log('GRILL-R1 two-viewport physical cooking/market:',plan.grill_r1?'required':'not needed');
  console.log('CAREER-SHIFTS-R1 two-viewport phone and calendar:',plan.career_shifts?'required':'not needed');
  console.log('PHONE-PLATFORM-R1 dual-viewport WebGL:',plan.phone_platform?'required':'not needed');
  console.log('FANDOM-R1-C live-TV/calendar real WebGL:',plan.fandom_tv?'required':'not needed');
  console.log('FANDOM-R1-D fifth-app mobile WebGL:',plan.fandom_phone?'required':'not needed');
  console.log('FANDOM-R2-A live phone and multi-league smoke:',plan.fandom_r2a?'required':'not needed');
  console.log('FANDOM-R2-B live club decor and crests:',plan.fandom_r2b?'required':'not needed');
  console.log('FANDOM-R2-C verified shared TV and mobile memories:',plan.fandom_r2c?'required':'not needed');
  console.log('CAS-01.8 multi-actor soak:',plan.cas_soak?'required':'not needed');
  console.log('CAS-02.1-B real modular WebGL:',plan.cas_modular?'required':'not needed');
  console.log('CAS-02.1-D actual Alex wardrobe WebGL:',plan.cas_alex?'required':'not needed');
  console.log('CAS-02.1-E source Alex/Mira three-shoe WebGL:',plan.cas_styles?'required':'not needed');
  console.log('CAS-02.1-F0 CC0 real shoe fit audit:',plan.cas_cc0?'required':'not needed');
  console.log('CAS-00 full-source static inventory:',plan.cas_inventory?'required':'not needed');
  console.log('CAS-00 four-viewport performance baseline:',plan.cas_baseline?'required':'not needed');
  console.log('LOT-E5 four-viewport deep check:',plan.e5?'required':'not needed');
  console.log('P4 Life Systems four-viewport integration:',plan.integration_qa?'required':'not needed');
  const fixtureMotion=plan.fixture_motion;
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,
    'r4_domains='+JSON.stringify(plan.domains)+'\n'+'milestone_gate='+Boolean(plan.tests.length||plan.release_gate||plan.browser)+'\n'+'release_gate='+Boolean(plan.release_gate)+'\n'+'parcel_editor='+Boolean(plan.parcel_editor)+'\n'+'fixture_motion='+fixtureMotion+'\n'+'browser='+(plan.browser?'true':'false')+'\n'+
    'cas_inventory='+(plan.cas_inventory?'true':'false')+'\n'+'cas_baseline='+(plan.cas_baseline?'true':'false')+'\n'+'cas_hud='+(plan.cas_hud?'true':'false')+'\n'+
    'cas_soak='+(plan.cas_soak?'true':'false')+'\n'+'cas_modular='+(plan.cas_modular?'true':'false')+'\n'+'cas_alex='+(plan.cas_alex?'true':'false')+'\n'+'cas_styles='+(plan.cas_styles?'true':'false')+'\n'+'cas_cc0='+(plan.cas_cc0?'true':'false')+'\n'+'cas_c3='+(plan.cas_c3?'true':'false')+'\n'+'e5='+(plan.e5?'true':'false')+'\n'+'integration_qa='+(plan.integration_qa?'true':'false')+'\n'+
    'qsk_02='+(plan.qsk_02?'true':'false')+'\n'+
    'lp03_browser='+Boolean(plan.lp03_browser)+'\n'+
    'micro_ux='+(plan.micro_ux?'true':'false')+'\n'+
    'load_truth='+(plan.load_truth?'true':'false')+'\n'+
    'fridge_ux='+(plan.fridge_ux?'true':'false')+'\n'+
    'grill_r1='+(plan.grill_r1?'true':'false')+'\n'+
    'career_shifts='+(plan.career_shifts?'true':'false')+'\n'+
    'phone_platform='+(plan.phone_platform?'true':'false')+'\n'+
    'fandom_tv='+(plan.fandom_tv?'true':'false')+'\n'+
    'fandom_phone='+(plan.fandom_phone?'true':'false')+'\n'+
    'fandom_r2a='+(plan.fandom_r2a?'true':'false')+'\n'+
    'fandom_r2b='+(plan.fandom_r2b?'true':'false')+'\n'+
    'fandom_r2c='+(plan.fandom_r2c?'true':'false')+'\n');
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();

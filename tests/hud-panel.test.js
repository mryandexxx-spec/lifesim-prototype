import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {contextualPlacement} from '../src/ui-layout.js';
import {HUD_COMPACT_KEY,isHudCompact,createHudPanel,r91ActionIcon} from '../src/hud-panel.js';

function fakeButton(){
  const attrs={};
  let onClick;
  return {
    attrs,textContent:'',
    setAttribute(name,value){attrs[name]=value;},
    addEventListener(name,callback){assert.equal(name,'click');onClick=callback;},
    click(){onClick();}
  };
}
test('C2 starts compact, expands needs without modifying household data',()=>{
  const panel={dataset:{}},toggle=fakeButton();
  const pref=[],events=[];
  const controller=createHudPanel({panel,toggle,readPreference:()=>null,
    writePreference:value=>pref.push(value),onChange:value=>events.push(value)});
  assert.equal(HUD_COMPACT_KEY,'blins.ui.hud.compact.v1');
  assert.equal(isHudCompact('done'),false);
  assert.equal(isHudCompact('compact'),true);
  assert.equal(panel.dataset.collapsed,'true');
  assert.equal(toggle.attrs['aria-expanded'],'false');
  assert.equal(controller.isCompact(),true);
  toggle.click();
  assert.equal(panel.dataset.collapsed,'false');
  assert.equal(toggle.attrs['aria-expanded'],'true');
  assert.match(toggle.attrs['aria-label'],/Свернуть/);
  assert.equal(toggle.textContent,'Свернуть');
  toggle.click();
  assert.equal(panel.dataset.collapsed,'true');
  assert.match(toggle.attrs['aria-label'],/Показать/);
  assert.deepEqual(pref,['full','compact']);
  assert.deepEqual(events,[true,false,true]);
});
test('compact UI preference survives reload, Safari storage denial is harmless',()=>{
  const panel={dataset:{}},toggle=fakeButton();
  createHudPanel({panel,toggle,readPreference:()=> 'compact',
    writePreference:()=>{throw Error('storage denied');}});
  assert.equal(panel.dataset.collapsed,'true');
  assert.doesNotThrow(()=>toggle.click());
  assert.equal(panel.dataset.collapsed,'false');
  const fallback={dataset:{}};
  createHudPanel({panel:fallback,toggle:fakeButton(),readPreference:()=>{throw Error('denied');}});
  assert.equal(fallback.dataset.collapsed,'true');
  const legacyFull={dataset:{}};
  createHudPanel({panel:legacyFull,toggle:fakeButton(),readPreference:()=> 'full'});
  assert.equal(legacyFull.dataset.collapsed,'false');
});
test('bottom-docked compact HUD retains both residents, all six actual needs and mood',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
  const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  for(const id of ['dashboard','hud-toggle','pick-alex','pick-mira','mood-overview','mood-overview-bar'])
    assert.ok(html.includes('id="'+id+'"'),id);
  for(const id of ['hunger','energy','hygiene','fun','social','bladder'])
    assert.ok(html.includes('id="bar-'+id+'"'),id);
  assert.match(html,/id="hud-toggle"[^>]*aria-controls="dashboard"[^>]*aria-expanded="false"/);
  assert.match(css,/#dashboard\.dashboard\{\s*bottom:0;left:0;right:0/);
  assert.match(css,/#dashboard\[data-collapsed="true"\] \.character-tag,/);
  assert.match(css,/#dashboard\[data-collapsed="true"\] \.footer-actions,/);
  assert.match(css,/#dashboard\[data-collapsed="true"\] \.insight-toggle\{display:none!important;/);
  assert.match(css,/#dashboard\[data-collapsed="true"\] \.mood-overview\{/);
  assert.doesNotMatch(css,/#dashboard\[data-collapsed="true"\] \.needs\s*\{[^}]*display\s*:\s*none/);
  assert.match(game,/from '\.\/hud-panel\.js\?v=ux3-r92-portrait1'/);
  assert.match(game,/readPreference:\(\)=>localStorage\.getItem\(HUD_COMPACT_KEY\)/);
  // Execute the current live layout binding: actual HUD top, not its height.
  // This protects bottom navigation and dynamically growing compact/full HUDs.
  const start=game.indexOf('function placeSocialPopover(panel){');
  const end=game.indexOf('function relayoutSocialPanels()',start);
  assert.ok(start>=0&&end>start,'missing live placement binding');
  for(const [w,h,hudTop] of [[320,568,408],[390,844,676],[390,844,560]]){
    const vars=new Map(),frame={left:0,top:0,width:w,height:h,bottom:h};
    const panel={hidden:false,classList:{contains:()=>false,add(){},remove(){}},
      offsetWidth:w-24,offsetHeight:320,scrollHeight:318,
      style:{setProperty:(name,value)=>vars.set(name,parseFloat(value))}};
    const $=id=>({getBoundingClientRect:()=>id==='dashboard'?{top:hudTop}:{bottom:88}});
    runInNewContext(game.slice(start,end)+'\nplaceSocialPopover(panel);',{
      panel,socialAnchor:{x:w/2,y:h*.65},document:{querySelector:()=>({getBoundingClientRect:()=>frame})},
      $,contextualPlacement
    });
    const y=vars.get('--context-y'),height=vars.get('--context-max-height');
    assert.ok(Number.isFinite(y)&&height>0,'missing panel bounds');
    assert.ok(y+height<=hudTop-12,'panel must not overlap HUD or bottom navigation');
  }
});

test('R9.1 compact preference updates only the label, retaining six miniature needs',()=>{
 const panel={dataset:{}},toggle=fakeButton(),label={textContent:''},mini=Object.freeze({cells:6});
 toggle.querySelector=selector=>selector==='[data-r91-label]'?label:null;
 toggle.children=[label,mini];toggle.textContent='keep children';
 const saved=[];createHudPanel({panel,toggle,writePreference:value=>saved.push(value)});
 assert.equal(label.textContent,'Все потребности');toggle.click();assert.equal(label.textContent,'Свернуть');
 toggle.click();assert.equal(label.textContent,'Все потребности');
 assert.deepEqual(saved,['full','compact']);assert.deepEqual(toggle.children,[label,mini]);assert.equal(toggle.textContent,'keep children');
});
test('R9.1 semantic action icons distinguish cooking from meals and use honest fallback',()=>{
 for(const [label,id] of [['Сейчас · Готовит обед','food'],['Идёт · Поесть','eat'],['Спит','sleep'],['Читает книгу','book'],['На работе','work'],['Говорит с Мирой','social'],['Свободное время','dots'],['Неизвестная команда','dots']])assert.equal(r91ActionIcon(label).id,id,label);
 assert.equal(r91ActionIcon('Ожидает начала действия').short,'Ожидает');
});

test('R9.1 SVG namespace cannot collide with real DOM controls',()=>{
 const code=readFileSync(new URL('../src/hud-panel.js',import.meta.url),'utf8');
 const symbols=code.slice(code.indexOf('const R91_SYMBOLS='),code.indexOf('const R91_NEEDS='));
 const ids=[...symbols.matchAll(/r91-glyph-[a-z0-9-]+/g)].map(m=>m[0]);
 assert.equal(ids.length,19);assert.equal(new Set(ids).size,19);
 assert.ok(ids.includes('r91-glyph-mood'));assert.ok(!symbols.includes('r91-mood'));
 assert.ok(code.includes('<use href="#r91-glyph-'));
});

test('all six need illustrations have their own namespace and preserve action glyphs',async()=>{
 const {mountNeedPictures}=await import('../src/hud-panel.js');
 const icons={},registry={setAttribute(){}};
 mountNeedPictures({createElement:()=>registry,querySelector(selector){
  if(selector==='.app-shell')return {prepend:e=>assert.equal(e,registry)};
  const id=selector.match(/data-need="([^"]+)"/)[1];
  return icons[id]={setAttribute:(key,v)=>assert.deepEqual([key,v],['aria-hidden','true'])};
 }});
 assert.deepEqual(Object.keys(icons),['hunger','energy','hygiene','fun','social','bladder']);
 assert.equal((registry.innerHTML.match(/<symbol /g)||[]).length,6);
 for(const [id,icon] of Object.entries(icons)){
  assert.ok(icon.innerHTML.includes('href="#need-picture-'+id+'"'));
  const markup=registry.innerHTML.split('id="need-picture-'+id+'"')[1].split('</symbol>')[0];
  assert.ok(markup.includes('viewBox="0 0 32 32"')&&markup.includes('<path'));
  assert.ok(new Set(markup.match(/fill="#[a-f0-9]+"/gi)).size>=3);
 }
 assert.doesNotMatch(registry.innerHTML,/href=|<image|<script|<animate|<text|r91-glyph-/);
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(game,/onActiveTap:handleResidentPickerTap/);
 assert.match(game,/!residentSwitch\.contains\(event\.target\)&&!\$\('r91-active'\)\?\.contains\(event\.target\)/);
});

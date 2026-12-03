"""Copy exact production QA assembly first; instrument only that disposable tree."""
from pathlib import Path
import shutil,sys,hashlib
site=Path(sys.argv[1])
root=Path(__file__).resolve().parents[1]
src=site/'src/game.js'
s=src.read_text()
original_sha=hashlib.sha256(src.read_bytes()).hexdigest()
def patch(old,new):
 global s
 assert s.count(old)==1,('host patch anchor',old)
 s=s.replace(old,new,1)
patch("import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {mountStudioHost} from '../diagnostics/cas-studio-host.mjs';")
patch("function boot() {\n  const app", "function boot() {\n  let studioHost=null;\n  const app")
patch("window.addEventListener('resize', () => app.resizeCanvas());","window.addEventListener('resize', () => {if(!studioHost?.active())app.resizeCanvas()});")
patch("window.setInterval(refreshViewportPanel,2600);","window.setInterval(()=>{if(!studioHost?.active())refreshViewportPanel()},2600);")
patch("app.on('prerender',()=>{\n    const active=activeHudResident()","app.on('prerender',()=>{\n    if(studioHost?.active())return;\n    const active=activeHudResident()")
patch("app.on('update',dt=>{\n    const trace=bootReadyToSave","app.on('update',dt=>{\n    if(studioHost?.active())return;\n    studioHost?.worldUpdate();\n    const trace=bootReadyToSave")
patch("  loadingProgress.finish('scene');\n  loadingProgress.finish('interface');","""  studioHost=mountStudioHost({pc,app,canvas,
    registryOpen:()=>Boolean(casCreation?.isOpen()),
    readGame:()=>JSON.stringify(game),
    readClock:()=>({minutes:game.minutes,paused:game.paused}),
    readRigs:()=>a5World?.stats().map(r=>({id:r.id,bones:r.bones,recipe:r.recipe}))??[]});
  loadingProgress.finish('scene');
  loadingProgress.finish('interface');""")
src.write_text(s)
(site/'diagnostics').mkdir()
for name in ['cas-studio-r1.mjs','cas-studio-r1.css','cas-studio-room.mjs','cas-studio-host.mjs']:
 shutil.copyfile(root/'diagnostics'/name,site/'diagnostics'/name)
shutil.copyfile(root/'cas-studio-r1.html',site/'cas-studio-r1.html')
print('STUDIO_HOST_QA_COPY',original_sha,hashlib.sha256(src.read_bytes()).hexdigest(),flush=True)

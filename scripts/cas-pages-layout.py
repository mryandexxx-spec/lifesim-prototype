#!/usr/bin/env python3
"""Verify CAS module closure in the actual Pages tree, and exercise the same
source-module allowlist in PR browser QA. QA symlinks only assets and the
already verified staged CAS bundle; no source or test directory is exposed."""
import pathlib, posixpath, re, shlex, shutil, sys
from cas_html_modules import module_entries,test_html_modules
P=pathlib.Path
ROOT=P(__file__).resolve().parents[1]
# Static imports, re-exports, literal lazy imports and worker entries.
SPEC=re.compile(r"""(?:^\s*(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?|\bimport\s*\(\s*|\bnew\s+(?:Worker|URL)\s*\(\s*)['"](\.[^'"\n]+?\.(?:mjs|js)(?:\?[^'"\n]*)?)['"]""",re.M)
# The social stylesheet is loaded dynamically by game.js, not an HTML module.
# Require the same public stylesheet in both assembled Pages and PR QA.
REQUIRED_STYLES=('styles.css','social-ux.css')
def verify(site):
    for name in REQUIRED_STYLES:
        if not (site/name).is_file():
            raise RuntimeError('Missing published stylesheet '+name)
    roots=['src/game.js','a5-preview/world-g2-runtime-phase.mjs','a5-preview/editor-body-worker.mjs']
    for html in ['index.html','a5-preview/editor.html']:
        content=(site/html).read_text()
        entries=module_entries(content)
        if not entries: raise RuntimeError('No module entry '+html)
        specs=[m['src'] for m in entries if m['src']]
        specs += [s for m in entries if not m['src'] for s in SPEC.findall(m['inline'])]
        if not specs: raise RuntimeError('No module entry URL '+html)
        roots += [posixpath.normpath(posixpath.join(posixpath.dirname(html),x.split('?')[0])) for x in specs if not x.startswith(('https:','http:'))]
    # Some editor imports are constructed indirectly. Include all production
    # derivative entry modules, not just paths discovered in the main graph.
    roots += [p.relative_to(site).as_posix() for p in (site/'a5-preview').glob('editor-*.mjs')]
    roots += ['vendor/playcanvas.mjs','a5-preview/build/playcanvas.mjs']
    seen=set()
    todo=[(p,'entry') for p in roots]
    while todo:
        path,parent=todo.pop()
        if path in seen: continue
        if path.startswith(('../','/')) or not (site/path).is_file():
            raise RuntimeError('Missing published module '+path+' imported by '+parent)
        seen.add(path)
        # Third-party engine distribution is already pinned, no application imports.
        if path.endswith('/playcanvas.mjs'): continue
        for spec in SPEC.findall((site/path).read_text()):
            dep=posixpath.normpath(posixpath.join(posixpath.dirname(path),spec.split('?')[0]))
            todo.append((dep,path))
    print('CAS_PAGES_MODULE_CLOSURE PASS',len(seen),'modules',flush=True)
def qa(site):
    if site.exists(): raise RuntimeError('QA site must be new')
    workflow=(ROOT/'.github/workflows/pages.yml').read_text()
    block=workflow.split('      - name: Assemble static website\n',1)[1].split('\n      - name:',1)[0]
    (site/'src').mkdir(parents=True)
    (site/'vendor').mkdir()
    count=0
    for line in block.splitlines():
        line=line.strip()
        if not line.startswith('cp src/'): continue
        args=shlex.split(line)
        dest=args[-1].rstrip('/')
        sources=args[1:-1]
        if not sources or not all(
            re.fullmatch(r'src/(?:city/)?[A-Za-z0-9_.-]+\.(?:js|mjs)',p)
            and dest=='site/'+posixpath.dirname(p) for p in sources
        ):
            raise RuntimeError('Unsupported Pages source copy '+line)
        for src in sources:
            target=site/src
            target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(ROOT/src,target)
            count+=1
    if count<100: raise RuntimeError('Incomplete Pages source inventory')
    for name in ['index.html',*REQUIRED_STYLES,'favicon.svg','manifest.webmanifest','sw.js']:
        shutil.copyfile(ROOT/name,site/name)
    shutil.copyfile(ROOT/'vendor/playcanvas.mjs',site/'vendor/playcanvas.mjs')
    for name in ['assets','a5-preview']:
        if not (ROOT/name).is_dir(): raise RuntimeError('Missing staged '+name)
        (site/name).symlink_to(ROOT/name,target_is_directory=True)
    # Same immutable public package for real browser QA.
    import subprocess
    subprocess.run([sys.executable,str(ROOT/'scripts/stage-hunter-art.py'),str(site/'assets/hunter-art-v1')],check=True)
    verify(site)
    # Negative control: remove the exact dependency omitted in the incident.
    target=site/'src/a5-g2-marker.mjs'
    original=target.read_bytes()
    target.unlink()
    try:
        try: verify(site)
        except RuntimeError as e:
            if 'src/a5-g2-marker.mjs' not in str(e): raise
        else: raise RuntimeError('Missing-module negative control did not fail')
    finally: target.write_bytes(original)
    print('CAS_PAGES_MISSING_MODULE_NEGATIVE_CONTROL PASS',flush=True)
    # A dynamically injected CSS link must not silently escape module closure.
    target=site/'social-ux.css'
    original=target.read_bytes()
    target.unlink()
    try:
        try: verify(site)
        except RuntimeError as e:
            if str(e)!='Missing published stylesheet social-ux.css': raise
        else: raise RuntimeError('Missing-stylesheet negative control did not fail')
    finally: target.write_bytes(original)
    print('CAS_PAGES_MISSING_STYLESHEET_NEGATIVE_CONTROL PASS',flush=True)
    verify(site)
if __name__=='__main__':
    test_html_modules()
    mode,folder=sys.argv[1:]
    site=P(folder).absolute()
    if mode=='--qa': qa(site)
    elif mode=='--verify': verify(site)
    else: raise ValueError(mode)

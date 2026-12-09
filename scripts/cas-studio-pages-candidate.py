#!/usr/bin/env python3
"""Candidate-only actual Pages shell assembly; no publishing or full tests."""
import importlib.util
import pathlib
import time
root=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('release',root/'scripts/ci-cd-r1-c-rehearsal.py')
release=importlib.util.module_from_spec(spec);spec.loader.exec_module(release)
start=time.monotonic()
release.run('node scripts/ci-guard.mjs')
# The Pages workflow stages these pinned furniture releases before its Node
# gate. The candidate shell helper must provide the same inputs in that order.
release.run('python3 scripts/stage-furniture-a2.py')
timing={}
for name,cmd in release.release_steps():
    if name=='Check game rules and browser source syntax':
        # Existing release helper is explicit-full by default. The PR targeted
        # job already ran; restore the actual Pages change-aware command.
        if cmd.count('npm test')!=1: raise RuntimeError('unexpected rehearsal test gate')
        cmd=cmd.replace('npm test','node scripts/ci-target.mjs')
    t=time.monotonic()
    release.run(cmd)
    timing[name]=time.monotonic()-t
release.run('python3 scripts/cas-pages-layout.py --verify site')
release.run('test "$(du -sb site | cut -f1)" -le 1000000000')
release.passport(start,timing)
print('STUDIO_ACTUAL_PAGES_ASSEMBLY_PASS',flush=True)

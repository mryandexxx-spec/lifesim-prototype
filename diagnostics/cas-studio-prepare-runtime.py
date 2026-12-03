"""Diagnostic-only native queue drain accessor; not a new animation/runtime."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'world-g2-runtime-phase.mjs'
source=p.read_text()
anchor='  remove,carryAnchor,\n'
assert source.count(anchor)==1,'native queue accessor anchor'
assert 'let queue=Promise.resolve();' in source,'native queue contract'
p.write_text(source.replace(anchor,anchor+'  whenIdle(){return queue.catch(()=>{});},\n',1))
print('STUDIO_NATIVE_QUEUE_DRAIN_READY',flush=True)

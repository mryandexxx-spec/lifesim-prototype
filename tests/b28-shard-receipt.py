"""Fail closed on missing/wrong native shard. All four positive jobs mandatory."""
import sys,json,pathlib
who,mode=sys.argv[1:];assert who in ['resident_3','resident_4','alex','mira'];assert mode in ['cost','source-only']
r=pathlib.Path('evidence/drawer-retail')
if mode=='source-only':
 assert who=='resident_3';d=json.loads((r/'source-only-result.json').read_text());assert d['status']=='UNSUPPORTED_SOURCE_FALLBACK_PASS'
else:
 d=json.loads((r/'summary.json').read_text());assert d['status']=='SKIN_PREVIEW_PASS';assert len(d['cases'])==1 and d['cases'][0]['who']==who
 c=d['cases'][0];assert c['yaw']=={'resident_3':0,'resident_4':90,'alex':180,'mira':270}[who]
 assert c['bodySurfaceSamples']>=4 and c['reachSamples']>=4 and c['transitionSamples']>=4 and c['retailPass']
 assert all(c[k]==0 for k in ['reachFailures','fingerFailures','skinFailures','bodySurfaceFailures','transitionFailures'])
 if who=='resident_3':assert json.loads((r/'source-revision.json').read_text())['status']=='SOURCE_REVISION_PASS'
(r/'B28-shard-receipt.json').write_text(json.dumps({'status':'PASS','actor':who,'mode':mode,'scope':'one exact required shard; aggregate requires all four actors plus unsupported-source job'}));print('B28_SHARD_PASS',who,mode)

size=sum(p.stat().st_size for p in pathlib.Path('evidence').rglob('*')if p.is_file());assert size<=25*1024*1024,('evidence byte budget',size);print('B28_EVIDENCE_BYTES',size)

// Isolated policy prototype; no workflow outputs and no authority to merge.
// Evidence is supplied by a future trusted API verifier, never PR inputs.
// Only test-only deltas after a verified successful full checkpoint qualify.
// New/modified helper files require explicit owning tests; unknown falls back.
export function planLeanIteration({phase='milestone',trustedDraft=false,base,head,previous,delta,current}){
 const fallback=reason=>({mode:'original',reason,tests:current.tests,full:current.release_gate,deep:'original',smoke:current.browser,releaseEvidence:false});
 if(phase!=='iteration'||!trustedDraft)return fallback('milestone-or-untrusted');
 if(!previous||previous.verified!==true||previous.success!==true||
    previous.base!==base||previous.head!==delta?.from||delta?.to!==head||
    delta?.verified!==true||delta?.ancestor!==true||delta?.complete!==true||
    !Array.isArray(delta.files)||!delta.files.length||previous.head===head)
   return fallback('missing-stale-or-incomplete-evidence');
 // Current exact candidate SHA/tree never inherits release evidence.
 // Keep original routing for runtime, workflow, generated assets, and unknown helper ownership.
 if(delta.files.some(f=>!/^tests\/[\w.-]+\.test\.js$/.test(f)||!current.tests.includes(f)))
   return fallback('non-direct-test-delta');
 return {mode:'test-iteration',reason:'direct-node-test-only-delta',tests:[...new Set(delta.files)].sort(),
   full:false,deep:'milestone',smoke:true,releaseEvidence:false};
}

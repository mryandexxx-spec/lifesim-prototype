import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {wardrobeCasePlan} from '../tests/cas-studio-wardrobe-cases.mjs';

export function candidatePlan(base) {
  let baseReadError = null;
  if (/^[0-9a-f]{40}$/.test(base ?? '')) {
    try {
      const paths = execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', base, 'HEAD', '--'], {encoding: 'utf8'});
      return {...wardrobeCasePlan(paths.split('\0').filter(Boolean)), knownBase: true, baseReadError};
    } catch (error) {
      baseReadError = error.message;
      console.warn('Cannot compare the candidate with its base:', baseReadError);
    }
  }
  return {...wardrobeCasePlan([], {knownBase: false}), knownBase: false, baseReadError};
}

// A separate baseline keeps its storage/recovery probe independent of garment count.
// Grow the matrix only when there are affected cases. Never drop or sample a case.
export function candidateLanes(caseIds) {
  const count = Math.min(4, Math.ceil(caseIds.length / 5));
  const lanes = [{name: 'baseline', caseIds: []}];
  for (let index = 0; index < count; index++) {
    lanes.push({name: 'wardrobe-' + (index + 1), caseIds: caseIds.filter((_, i) => i % count === index)});
  }
  return lanes;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const plan = candidatePlan(process.env.CI_BASE_SHA);
  const lanes = candidateLanes(plan.caseIds);
  appendFileSync(process.env.GITHUB_OUTPUT, 'lanes=' + JSON.stringify(lanes.map(lane => lane.name)) + '\n');
  console.log('Production candidate lanes', JSON.stringify(lanes));
}

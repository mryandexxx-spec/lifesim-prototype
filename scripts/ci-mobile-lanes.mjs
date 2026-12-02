/** CI-INFRA-01: preserve the reviewed impact router; partition independent mobile probes. */
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export const MOBILE_LANES=Object.freeze({
  "lp03_browser": {
    "flags": [
      "lp03_browser"
    ],
    "domains": []
  },
  "lp04_habits": {
    "flags": [],
    "domains": [
      "lp04_habits"
    ]
  },
  "art_market": {
    "flags": [],
    "domains": [
      "art_market"
    ]
  },
  "qsk_05": {
    "flags": [],
    "domains": [
      "qsk_05"
    ]
  },
  "qsk_04": {
    "flags": [],
    "domains": [
      "qsk_04"
    ]
  },
  "cas_morph": {
    "flags": [],
    "domains": [
      "cas_morph"
    ]
  },
  "footwear_geometry": {
    "flags": [],
    "domains": [
      "cas_c3_prepare",
      "cas_c3_visual",
      "cas_c4_sources",
      "cas_c4b",
      "cas_c4c"
    ]
  },
  "qsk_02": {
    "flags": [
      "qsk_02"
    ],
    "domains": []
  },
  "qsk_03": {
    "flags": [],
    "domains": [
      "qsk_03"
    ]
  },
  "cas_hud": {
    "flags": [
      "cas_hud"
    ],
    "domains": []
  },
  "cas_modular": {
    "flags": [
      "cas_modular"
    ],
    "domains": []
  },
  "cas_alex": {
    "flags": [
      "cas_alex"
    ],
    "domains": []
  },
  "cas_styles": {
    "flags": [
      "cas_styles"
    ],
    "domains": []
  },
  "cas_cc0": {
    "flags": [
      "cas_cc0"
    ],
    "domains": []
  },
  "cas_soak": {
    "flags": [
      "cas_soak"
    ],
    "domains": []
  },
  "parcel_editor": {
    "flags": [
      "parcel_editor"
    ],
    "domains": []
  },
  "micro_ux": {
    "flags": [
      "micro_ux"
    ],
    "domains": []
  },
  "load_truth": {
    "flags": [
      "load_truth"
    ],
    "domains": []
  },
  "fridge_ux": {
    "flags": [
      "fridge_ux"
    ],
    "domains": []
  },
  "grill_r1": {
    "flags": [
      "grill_r1"
    ],
    "domains": []
  },
  "career_shifts": {
    "flags": [
      "career_shifts"
    ],
    "domains": []
  },
  "phone_platform": {
    "flags": [
      "phone_platform"
    ],
    "domains": []
  },
  "fandom_tv": {
    "flags": [
      "fandom_tv"
    ],
    "domains": []
  },
  "fandom_phone": {
    "flags": [
      "fandom_phone"
    ],
    "domains": []
  },
  "fandom_r2a": {
    "flags": [
      "fandom_r2a"
    ],
    "domains": []
  },
  "fandom_r2b": {
    "flags": [
      "fandom_r2b"
    ],
    "domains": []
  },
  "fandom_r2c": {
    "flags": [
      "fandom_r2c"
    ],
    "domains": []
  },
  "fixture_motion": {
    "flags": [
      "fixture_motion"
    ],
    "domains": []
  },
  "cas_baseline": {
    "flags": [
      "cas_baseline"
    ],
    "domains": []
  },
  "e5": {
    "flags": [
      "e5"
    ],
    "domains": []
  },
  "integration_qa": {
    "flags": [
      "integration_qa"
    ],
    "domains": []
  }
});
export const LP03_PROBES=['d3','b3','c1','c2','c3','c4'].map(id=>'tests/lp-03-'+id+'-browser.mjs');
export function planMobileLanes(outputs={}, probes='', {milestone=true, qualification=false}={}){
 const domains=JSON.parse(outputs.r4_domains||'[]');
 assert.ok(Array.isArray(domains),'invalid impact domain list');
 if(!milestone)return [];
 const selected=[];
 const add=(lane,id=lane,probe='')=>selected.push({lane,id,probe,budget:lane==='footwear_geometry'||lane==='cas_cc0'?25:lane==='cas_soak'||lane==='integration_qa'||lane==='e5'?20:15});
 for(const [lane,rules] of Object.entries(MOBILE_LANES)){
  const needed=rules.flags.some(f=>outputs[f]==='true')||rules.domains.some(d=>domains.includes(d));
  if(lane==='lp03_browser'){
   if(!needed&&!qualification)continue;
   const files=needed?String(probes).trim().split(/\s+/).filter(Boolean):[LP03_PROBES[2],LP03_PROBES[4]];
   assert.ok(files.length&&files.every(f=>LP03_PROBES.includes(f)),'missing or invalid affected LP03 probe');
   for(const f of new Set(files))add(lane,f.match(/lp-03-([a-z0-9]+)-browser/)[1],f);
  }else if(needed||(qualification&&['grill_r1','cas_hud'].includes(lane)))add(lane);
 }
 if(domains.includes('mobile'))assert.ok(selected.length,'mobile domain without mapped lane');
 return selected;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const qualification=process.env.CI_INFRA_QUALIFICATION==='true';
 const lanes=planMobileLanes(JSON.parse(process.env.CI_IMPACT_OUTPUTS||'{}'),process.env.CI_LP03_PROBES,{milestone:process.env.CI_DOMAIN_PHASE==='true',qualification});
 console.log('CI_MOBILE_LANES',JSON.stringify(lanes));
 appendFileSync(process.env.GITHUB_OUTPUT,'matrix='+JSON.stringify({include:lanes})+'\nrequired='+Boolean(lanes.length)+'\nqualification='+qualification+'\n');
}

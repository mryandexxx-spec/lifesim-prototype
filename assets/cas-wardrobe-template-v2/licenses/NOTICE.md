# LifeSim — template-derived standalone tops v1

The runtime-only package contains two modified upper garments based on the
CC0 MakeHuman Community system garment `male_casualsuit02`. Source listing:
https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html

The exact previously released LifeSim source GLB has 3,236,236 bytes,
SHA-256 `886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf`.
It is part of the pinned public cas-runtime-v2 package. Its MakeHuman
garment geometry, UV and embedded material lineage are retained where used.
The body grid and joint data derive from the CC0 MPFB data used by Anny:
https://github.com/naver/anny/tree/8f35dc2df1c4062fd2fae86734f9705de50c0c2b
The application continues to ship its existing Anny and runtime notices.

- `male_sweater01`: the corrected short-hem sweater, 2,264 triangles,
  retaining the original garment material and texture.
- `male_crewneck01`: the short-sleeve crewneck, 1,368 triangles,
  derived from the same corrected template, using an original plain material.

Both retain the canonical rig and 26 ordered body morph targets. Hem geometry
and waist weights are authored derivatives; no original lower garment is
included. Skin coverage is a conservative inherited upper-slot mask,
with skin restored under the removed sleeves and no new hidden body
triangles. The package contains the exact R3.1 garment bytes, and identical
canonical visible body triangle sequences to the R4 native qualification,
with only the coverage metadata and runtime names changed.

The CC0 notice applies to the upstream asset data and these asset derivatives,
not the LifeSim application code. No EA or The Sims assets, third-party
proprietary animation clips, native authoring scenes, diagnostic captures,
private project documents or credentials are included. No endorsement is
implied. Availability of this package is not an assertion of game publication
or comprehensive motion/device qualification.

## v2 additions — six W07 template derivatives

This v2 package retains the two v1 models and coverage files byte-for-byte.
New upper-slot asset IDs: male_tee_navy01, male_tee_stripe01,
male_tee_relaxed01, male_knit_sage01, male_knit_grid01, male_knit_relaxed01.
All derive from the two exact v1 corrected assets described above. Four
retain their entire authored geometry; two use a bounded proportional
torso geometry/morph edit. All preserve the rig, 26 ordered morph identities
and original respective visible-skin triangle sequences. New original
opaque colors and procedural textile images are included in these assets.
No new lower garment, branded artwork or other third-party source is included.
The original CC0 asset lineage and v1 rights notice remain applicable;
new original asset derivatives are released under CC0, not application code.
These files are the exact reviewed W07 runtime-only derivatives; no CI
reports, screenshots or native authoring scenes are included.

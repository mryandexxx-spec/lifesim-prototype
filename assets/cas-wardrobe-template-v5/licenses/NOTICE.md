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

## v3 additions — four W08 female template derivatives

The eight v2 male garments and masks remain byte-for-byte unchanged. Four
female upper-slot models derive from the existing CC0 MakeHuman system
outfits already shipped by LifeSim: female_casualsuit02 (exact source
SHA256 c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8)
and female_sportsuit01 (exact source SHA256
eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271).

- female_top_plum01 and female_top_stripe01: exact authored casual upper.
- female_sport_teal01 and female_sport_graphite01: exact authored sport upper.

Each preserves the original selected vertex attributes, weights, bind and
rest transforms, ordered morph targets and existing upper-only mask. New
original opaque colors and procedural textile images replace the original
material. No new hiding, external artwork or lower garments. The upstream
and derivative asset CC0 notice applies; application code is excluded.
Compatibility restrictions and prototype device acceptance remain separate.

## v4 additions — four W09 independent lower material derivatives

The twelve v3 uppers and their coverage files remain byte-for-byte unchanged.
The four new lower-only items reuse exact authored lower triangles from the
existing rights-qualified CC0 MakeHuman system outfits. Source listing and
Anny/MPFB data provenance above remain applicable.

- `male_jeans_indigo01`: male_casualsuit02, 1,712 triangles; original indigo textile.
- `male_trousers_sand01`: male_elegantsuit01, 2,626 triangles; original sand material.
- `female_shorts_olive01`: female_casualsuit02, 2,964 triangles; original olive material.
- `female_sport_navy01`: female_sportsuit01, 1,712 triangles; original navy material.

The exact male_elegantsuit01 source GLB has 6,336,052 bytes, SHA-256
`a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f`.
All four preserve selected original geometry, skin weights, 104 ordered
joints, bind/rest transforms, 26 ordered morph identities and exact parent
lower-only skin masks; no changed contact geometry or new hidden skin.
The original CC0 lineage and CC0 derivative asset dedication apply only
to the asset data, not application code. Game admission, the qualified
parent reference and actual device acceptance remain separate.
No external artwork, game code, screenshots, test data or authoring scenes.

## v5 additions — three W10 mid-sleeve garment derivatives

All sixteen v4 models and masks are unchanged. The three new upper-slot
assets derive from the previously shipped CC0 MakeHuman-based
`male_sweater01` (SHA-256
`b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a`).
Four existing cuff rows were removed from each sleeve, preserving all
retained vertex attributes, weights, bind/rest transforms and 26 ordered
morph identities. The corrected 1,944-triangle mesh has an inherited
upper-slot mask with newly exposed forearm skin restored and no expansion
of hidden skin relative to the parent.

- male_mid_sleeve_navy01: opaque plain navy material.
- male_mid_sleeve_cream01: original cream chevron textile.
- male_mid_sleeve_burgundy01: original burgundy geometric textile.

All three share the exact corrected geometry and visible-skin triangle
sequence. Only material, texture resources and asset names differ.
The existing CC0 source and derivative asset dedication applies to asset
data, not the application code. No external artwork, diagnostic control
models, screenshots, authoring files or private project documents included.
Game admission and actual device acceptance remain separate.

/** Independent qualification goldens pinned to original W03, W06 and reviewed W07/W08 source assets.
 * This is test data, not the runtime's compatibility or asset manifest.
 */
const freeze=value=>{if(value&&typeof value==='object'){for(const v of Object.values(value))freeze(v);Object.freeze(value)}return value};
// Exact 212 restored canonical triangles from the reviewed R2 geometry receipt.
const W10_RESTORED_IDS=freeze([[5962,5963,5964,5965,5970,5971,5972,5973,5976,5977,5978,5979,5982,5983,5986,5987,5988,5989,5990,5991,5994,5995,5996,5997,5998,5999,6000,6001,6002,6003,6004,6005,6006,6007,6008,6009,6010,6011,6012,6013,6014,6015,6016,6017,6018,6019,6020,6021,6022,6023,6024,6025,6026,6027,6028,6029,6030,6031,6032,6033,6034,6035,6036,6037,6038,6039,6040,6041,6042,6043,6044,6045,6046,6047,6048,6049,6050,6051,6052,6053,6054,6055,6056,6057,6472,6473,6854,6855,6856,6857,6858,6859,7112,7114,7115,7116,7117,7136,7152,7153,7168,7169,7174,7175,7178,7179,19154,19155,19156,19157,19162,19163,19164,19165,19168,19169,19170,19171,19174,19175,19178,19179,19180,19181,19182,19183,19186,19187,19188,19189,19190,19191,19192,19193,19194,19195,19196,19197,19198,19199,19200,19201,19202,19203,19204,19205,19206,19207,19208,19209,19210,19211,19212,19213,19214,19215,19216,19217,19218,19219,19220,19221,19222,19223,19224,19225,19226,19227,19228,19229,19230,19231,19232,19233,19234,19235,19236,19237,19238,19239,19240,19241,19242,19243,19244,19245,19246,19247,19248,19249,19664,19665,20044,20045,20046,20047,20048,20049,20302,20304,20305,20306,20307,20327,20342,20343,20358,20359,20364,20365,20368,20369],[]]);
export const SOURCE_GOLDEN=freeze({
 male_casualsuit02:{sex:'male',path:'i2/male_casualsuit02-opaque.glb',bytes:3236236,sha256:'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf',upperIndices:7224,lowerIndices:5136},
 male_elegantsuit01:{sex:'male',path:'i2/male_elegantsuit01-opaque.glb',bytes:6336052,sha256:'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f',upperIndices:36990,lowerIndices:7878},
 female_casualsuit02:{sex:'female',path:'i2/female_casualsuit02-opaque.glb',bytes:3678512,sha256:'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8',upperIndices:7572,lowerIndices:8892},
 female_sportsuit01:{sex:'female',path:'i2/female_sportsuit01-opaque.glb',bytes:2164204,sha256:'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271',upperIndices:5172,lowerIndices:5136},
 male_sweater01:{"sex":"male","path":"i2/male_sweater01-garment.glb","bytes":2544272,"sha256":"b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a","upperIndices":6792,"coverage":{"path":"i2/male_sweater01-coverage.json","bytes":368978,"sha256":"0040b50a54cf744c019fef55641b3e7245bec57352b77e9c0b48a866e13a715d"},"templateMask":{"hidden":3862,"hiddenTriangleIdsJSONSHA256":"c0140348d7cda9e735e9593053b77b5cbdd00540466c58b868881d5c70dfb44b","visibleIndicesJSONSHA256":"254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da"}},
 male_crewneck01:{"sex":"male","path":"i2/male_crewneck01-garment.glb","bytes":614812,"sha256":"514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c","upperIndices":4104,"coverage":{"path":"i2/male_crewneck01-coverage.json","bytes":390425,"sha256":"ea1af7d610d9e527c0e2b4a3a1517ff88e425f4cc011653b746722173389c182"},"templateMask":{"hidden":2534,"hiddenTriangleIdsJSONSHA256":"b340bcd21aa7ff9da2f5473d5e4bc748e52e0e53843711383a063e9027f26278","visibleIndicesJSONSHA256":"e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512"}},
 male_tee_navy01:{"sex":"male","path":"i2/male_tee_navy01-garment.glb","bytes":614856,"sha256":"1ebc5222c365cbff4bf779a0121885ab7ae33b85b8fd8bc2b483ec270bb71758","upperIndices":4104,"coverage":{"path":"i2/male_tee_navy01-coverage.json","bytes":390425,"sha256":"a4280ceffa3f5729c2fca43433a0f71398a4e14d3f6d484cf374fd94d697e6de"},"templateMask":{"hidden":2534,"hiddenTriangleIdsJSONSHA256":"b340bcd21aa7ff9da2f5473d5e4bc748e52e0e53843711383a063e9027f26278","visibleIndicesJSONSHA256":"e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512"}},
 male_tee_stripe01:{"sex":"male","path":"i2/male_tee_stripe01-garment.glb","bytes":615880,"sha256":"8b019dffe89f0ee38219f3b1eeabe7b5351f27fbd665d1980da9e41b13df7be7","upperIndices":4104,"coverage":{"path":"i2/male_tee_stripe01-coverage.json","bytes":390427,"sha256":"a35dec7d2a63f975617841783ec96290020ad02e1343d11e63299a5134cdf804"},"templateMask":{"hidden":2534,"hiddenTriangleIdsJSONSHA256":"b340bcd21aa7ff9da2f5473d5e4bc748e52e0e53843711383a063e9027f26278","visibleIndicesJSONSHA256":"e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512"}},
 male_tee_relaxed01:{"sex":"male","path":"i2/male_tee_relaxed01-garment.glb","bytes":1158792,"sha256":"98ffada1e9ca0e132848da0808bf3f04bcecb36996837641e943237344b1f805","upperIndices":4104,"coverage":{"path":"i2/male_tee_relaxed01-coverage.json","bytes":390428,"sha256":"bb750f95d771828049d1da6e1a7ec98fc2519dd3180308f17bca41f1ca2cf7b7"},"templateMask":{"hidden":2534,"hiddenTriangleIdsJSONSHA256":"b340bcd21aa7ff9da2f5473d5e4bc748e52e0e53843711383a063e9027f26278","visibleIndicesJSONSHA256":"e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512"}},
 male_knit_sage01:{"sex":"male","path":"i2/male_knit_sage01-garment.glb","bytes":2545632,"sha256":"e98080cb41aa8ff40e1895d2de93754bc1e861c5ffd181ccd6540963ae87d0dc","upperIndices":6792,"coverage":{"path":"i2/male_knit_sage01-coverage.json","bytes":368980,"sha256":"2bf830597121a9f4d3cdfabe960558dc54f9c4b9a02d0c77625e9d3b188a3b39"},"templateMask":{"hidden":3862,"hiddenTriangleIdsJSONSHA256":"c0140348d7cda9e735e9593053b77b5cbdd00540466c58b868881d5c70dfb44b","visibleIndicesJSONSHA256":"254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da"}},
 male_knit_grid01:{"sex":"male","path":"i2/male_knit_grid01-garment.glb","bytes":2545448,"sha256":"9073eab5f061d073aa4b5a32655510479781e385dc5594ef31057ed01b3b85d4","upperIndices":6792,"coverage":{"path":"i2/male_knit_grid01-coverage.json","bytes":368980,"sha256":"c4065544d9b414bafd7c35c6f46b25cb25aadcc62295fbd18652d4c288b83929"},"templateMask":{"hidden":3862,"hiddenTriangleIdsJSONSHA256":"c0140348d7cda9e735e9593053b77b5cbdd00540466c58b868881d5c70dfb44b","visibleIndicesJSONSHA256":"254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da"}},
 male_knit_relaxed01:{"sex":"male","path":"i2/male_knit_relaxed01-garment.glb","bytes":3394280,"sha256":"f374be8dc51c15d17ef3e84a43ca4cf16c23713a7935cdff433d2d557351363e","upperIndices":6792,"coverage":{"path":"i2/male_knit_relaxed01-coverage.json","bytes":368983,"sha256":"3648b9d1d8d14fcf3431e3174453afe9ab130c5cad7c69c33212c97bd34dfcde"},"templateMask":{"hidden":3862,"hiddenTriangleIdsJSONSHA256":"c0140348d7cda9e735e9593053b77b5cbdd00540466c58b868881d5c70dfb44b","visibleIndicesJSONSHA256":"254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da"}},
 female_top_plum01:{"sex":"female","path":"i2/female_top_plum01-garment.glb","bytes":1040868,"sha256":"8b25f4275b6f0c9d698f5be6ff85bdec49f4364e70b357872c259204b580a600","upperIndices":7572,"coverage":{"path":"i2/female_top_plum01-coverage.json","bytes":392407,"sha256":"e5b3b5dd738c31a5d9832c69efb3f8c23e8f506a5a36f8f1816843ba3e6e5f0f"},"templateMask":{"hidden":2399,"hiddenTriangleIdsJSONSHA256":"e4da8c210888bde6e22cdd29a59a3a06f07bc16a37fb03ecaf65e736e03e700e","visibleIndicesJSONSHA256":"2467db107786d7e5b07ae3d900cac129a45e45d9f3c94945a5dba13cf02f6809"},"templateSource":"female_casualsuit02"},
 female_top_stripe01:{"sex":"female","path":"i2/female_top_stripe01-garment.glb","bytes":1041892,"sha256":"d511a19c8483b2bc2cfb184a1171a8b13898aedd3343139df6cefe2171a856c5","upperIndices":7572,"coverage":{"path":"i2/female_top_stripe01-coverage.json","bytes":392409,"sha256":"ef78902f61bec885a02dedb4606f1b73a902e5d1ba2e5f39b8cf7b76ae01fab0"},"templateMask":{"hidden":2399,"hiddenTriangleIdsJSONSHA256":"e4da8c210888bde6e22cdd29a59a3a06f07bc16a37fb03ecaf65e736e03e700e","visibleIndicesJSONSHA256":"2467db107786d7e5b07ae3d900cac129a45e45d9f3c94945a5dba13cf02f6809"},"templateSource":"female_casualsuit02"},
 female_sport_teal01:{"sex":"female","path":"i2/female_sport_teal01-garment.glb","bytes":747352,"sha256":"0401a5341badac3091f3cc69a1b9063e9469f6b906b5742e78586e4f8594dd5b","upperIndices":5172,"coverage":{"path":"i2/female_sport_teal01-coverage.json","bytes":411929,"sha256":"de35cbbcdaa8a13898ae5dac5557570bff19b3383fd95ed313a94843f44931fe"},"templateMask":{"hidden":1192,"hiddenTriangleIdsJSONSHA256":"5c4ebee3296a374eed5034cb7e8783c7b2f138617268fb495be0394710e36d41","visibleIndicesJSONSHA256":"5eedbadde93cf77e5ff0a983f363695edc02bc92afcf21c42f064ddcdd952cc8"},"templateSource":"female_sportsuit01"},
 female_sport_graphite01:{"sex":"female","path":"i2/female_sport_graphite01-garment.glb","bytes":748512,"sha256":"96d4c08ecedd508eaab6044babaf60d922c543c64a652fb4889cbac72d007ae6","upperIndices":5172,"coverage":{"path":"i2/female_sport_graphite01-coverage.json","bytes":411933,"sha256":"46c099de5c846bd22db92a26056ee458a37b10ca4a0bbac9b3a286a344aa9007"},"templateMask":{"hidden":1192,"hiddenTriangleIdsJSONSHA256":"5c4ebee3296a374eed5034cb7e8783c7b2f138617268fb495be0394710e36d41","visibleIndicesJSONSHA256":"5eedbadde93cf77e5ff0a983f363695edc02bc92afcf21c42f064ddcdd952cc8"},"templateSource":"female_sportsuit01"},
 male_jeans_indigo01:{"sex":"male","path":"i2/male_jeans_indigo01-garment.glb","bytes":709632,"sha256":"ff1061255a54cc34302d9de6c22e9b8a603f66ade2700aac3f02c0cbd06858ac","lowerIndices":5136,"coverage":{"path":"i2/male_jeans_indigo01-coverage.json","bytes":401716,"sha256":"8bbe43c2604dd28b28c4804963df241741f886f1a0526628c06da2876779e474"},"templateMask":{"hidden":1721,"hiddenTriangleIdsJSONSHA256":"f6301abf2da34a29036fc9566122d70bf2ccb00a287b460a70c3b6ab6cf38e61","visibleIndicesJSONSHA256":"a448f296bc5272d57e24e9f3812d9f4e58f9a0c76e289877ddd2fa4951452198"},"templateSource":"male_casualsuit02","baseSource":"male_casualsuit02"},
 male_trousers_sand01:{"sex":"male","path":"i2/male_trousers_sand01-garment.glb","bytes":1046504,"sha256":"d4875f04726e288949cefaa69acfebffe0b3ff04e34fe172f404ff01c3d8aae5","lowerIndices":7878,"coverage":{"path":"i2/male_trousers_sand01-coverage.json","bytes":404313,"sha256":"1716102eee9a3cbdfd798a2f7bbf1d71b7c2437c30e2f35dbd482e71b35082c2"},"templateMask":{"hidden":1555,"hiddenTriangleIdsJSONSHA256":"029d6fb8286c968f7e88efcd0aa0d3a8e8301b96140e9cfcc7f587b83baf19dc","visibleIndicesJSONSHA256":"44bafaed3646eb0c3b57ea35ecf8e9a1eaf9c82e4f18c3616b66fcaa2d159001"},"templateSource":"male_elegantsuit01","baseSource":"male_elegantsuit01"},
 female_shorts_olive01:{"sex":"female","path":"i2/female_shorts_olive01-garment.glb","bytes":1207076,"sha256":"baba3a9ec0cf59b03eebbabc3c72e77aeb2b9cc86b545e96ee6edb14609e5893","lowerIndices":8892,"coverage":{"path":"i2/female_shorts_olive01-coverage.json","bytes":425743,"sha256":"159bbedbcf8f82decb2a40b2dbcca094972dec0f87c650255c43bec2683535cc"},"templateMask":{"hidden":264,"hiddenTriangleIdsJSONSHA256":"6b42ae2bae13d0173fb49c90d6e679b255326491ba4b55ad2bec79e4b516039c","visibleIndicesJSONSHA256":"12b620134172bbc5fffba4c60bc0831b810f3b5a2a031ee95d426a44855bd215"},"templateSource":"female_casualsuit02","baseSource":"female_casualsuit02"},
 female_sport_navy01:{"sex":"female","path":"i2/female_sport_navy01-garment.glb","bytes":708640,"sha256":"f0044c90f274ff2bb24646d70799eace4c80b954c857e03cdd467c9c915bb6e5","lowerIndices":5136,"coverage":{"path":"i2/female_sport_navy01-coverage.json","bytes":391044,"sha256":"049bef2a84b44e06ca7ba7874230fdccb14473226f8064e463cb08bcdfa8ce74"},"templateMask":{"hidden":2368,"hiddenTriangleIdsJSONSHA256":"65db03f9acea0a6f80eb9aa2004419f5426efb701c04611d78a5c45437284235","visibleIndicesJSONSHA256":"33d3e66a316d1510268dc4e94afdbe4cf62d4b93cfad266e228d79f6d59bd9a4"},"templateSource":"female_sportsuit01","baseSource":"female_sportsuit01"},
 male_mid_sleeve_navy01:{sex:'male',path:'i2/male_mid_sleeve_navy01-garment.glb',bytes:2426896,sha256:'96b1312a68732fead20b67a92ae8c5040d885dc6dabef3b1f7caf0f7b2278b1c',upperIndices:5832,coverage:{path:'i2/male_mid_sleeve_navy01-coverage.json',bytes:372484,sha256:'30dce9d199bd551b691f2e8d8554028507810e55f3f7cbb8011fee833b19c863'},templateMask:{hidden:3650,visibleIndicesJSONSHA256:'7fbd3ecd5bbc372ae2d95fa5ac14f752ee497175edd849e79855835d3f8ff204',restoredTriangleIds:W10_RESTORED_IDS},templateSource:'male_sweater01'},
 male_mid_sleeve_cream01:{sex:'male',path:'i2/male_mid_sleeve_cream01-garment.glb',bytes:2428636,sha256:'ae61778b60d8c0e50aae16d06995a1dc9fc2c5894fcc63be58997c51fa9ea646',upperIndices:5832,coverage:{path:'i2/male_mid_sleeve_cream01-coverage.json',bytes:372485,sha256:'ca4385dfe28a20efc367aa6e5e5ca5fc21df862016e16b94e0c3a360c66f4104'},templateMask:{hidden:3650,visibleIndicesJSONSHA256:'7fbd3ecd5bbc372ae2d95fa5ac14f752ee497175edd849e79855835d3f8ff204',restoredTriangleIds:W10_RESTORED_IDS},templateSource:'male_sweater01'},
 male_mid_sleeve_burgundy01:{sex:'male',path:'i2/male_mid_sleeve_burgundy01-garment.glb',bytes:2430120,sha256:'f5eec287759640adba120ce5452e35b7e1d64c48fd6332743ea512a8fb33242e',upperIndices:5832,coverage:{path:'i2/male_mid_sleeve_burgundy01-coverage.json',bytes:372488,sha256:'042fe20bf39664ec028a8c5abd3109c7e199d127d8eb83b722b6a455d8005698'},templateMask:{hidden:3650,visibleIndicesJSONSHA256:'7fbd3ecd5bbc372ae2d95fa5ac14f752ee497175edd849e79855835d3f8ff204',restoredTriangleIds:W10_RESTORED_IDS},templateSource:'male_sweater01'}
});
export const W09_LOWER_GOLDEN=freeze(Object.fromEntries(["male_jeans_indigo01","male_trousers_sand01","female_shorts_olive01","female_sport_navy01"].map(id=>[id,SOURCE_GOLDEN[id]])));
// Frozen W04 published descriptor 465ccd1cfc1ffe4d5dac6c2aca8555d3d10a3d2db6845a704505e86e4430c5f0;
// selected original lower index bytes are little-endian uint32, independent of W05.
export const LOWER_PART_GOLDEN=freeze({
 "male_casualsuit02": {
  "indices": 5136,
  "selectedIndicesLE32SHA256": "bedd40d496829920c560934ea7cc9693a6e676afa49e4673942299c7beb359b4",
  "triangleIdsJSONSHA256": "23ea8e39e98b39cc44a002e6204c2f756c8dea618bd6d33c2a8b191e928be454",
  "hiddenTriangleIdsJSONSHA256": "f6301abf2da34a29036fc9566122d70bf2ccb00a287b460a70c3b6ab6cf38e61"
 },
 "male_elegantsuit01": {
  "indices": 7878,
  "selectedIndicesLE32SHA256": "f4342511119898da1e1bbdf2ff7616f4d9edb63981b950c600fd24be5e47fdcd",
  "triangleIdsJSONSHA256": "6b75f47620d645c1e77131288becb18154f0e3b85e5e798fe93246fc32589c44",
  "hiddenTriangleIdsJSONSHA256": "029d6fb8286c968f7e88efcd0aa0d3a8e8301b96140e9cfcc7f587b83baf19dc"
 },
 "female_casualsuit02": {
  "indices": 8892,
  "selectedIndicesLE32SHA256": "eb23d3cea3a61c87b0fb2adc249c4b581b83ad9c50fadb65abe8ecfec6046ccb",
  "triangleIdsJSONSHA256": "e5a11f3f3c8c57522decdae6bad29ae914df8f52c7ea1e73a6331c3d551488be",
  "hiddenTriangleIdsJSONSHA256": "6b42ae2bae13d0173fb49c90d6e679b255326491ba4b55ad2bec79e4b516039c"
 },
 "female_sportsuit01": {
  "indices": 5136,
  "selectedIndicesLE32SHA256": "2f9280dec7d6fdfa7da57256931782aed34ae9b217d88d732688eed1d69fce90",
  "triangleIdsJSONSHA256": "f26a339cd71ff37c695ec63cc3abe8f8c8254cd9c26658d84d6e7e39d339098e",
  "hiddenTriangleIdsJSONSHA256": "65db03f9acea0a6f80eb9aa2004419f5426efb701c04611d78a5c45437284235"
 }
});
export const FOOTWEAR_GOLDEN=freeze({
 sneakers:{model:'sneakers',sha256:'718258333f73f0c5f9fbc6b2b91d196cd70829c2cdc0f2a811a9081e26572a99',indices:[12978,29757,29757]},
 mary_jane:{model:'mary_jane',sha256:'692a2cdff0c53bba5b135203e5c75d29ca8f99b9dc6c16348da29108cc7a6f6a',indices:[3012]}
});
export const W09_PAIRS=freeze([
 {"sex":"male","upper":"male_casualsuit02","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_elegantsuit01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_sweater01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_crewneck01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_tee_navy01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_tee_stripe01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_tee_relaxed01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_knit_sage01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_knit_grid01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_knit_relaxed01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_casualsuit02","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_elegantsuit01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_sweater01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_crewneck01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_tee_navy01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_tee_stripe01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_tee_relaxed01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_knit_sage01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_knit_grid01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_knit_relaxed01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"female","upper":"female_casualsuit02","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sportsuit01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_top_plum01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_top_stripe01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sport_teal01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sport_graphite01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sportsuit01","lower":"female_sport_navy01","baseSource":"female_sportsuit01","legacy":null},
 {"sex":"female","upper":"female_sport_teal01","lower":"female_sport_navy01","baseSource":"female_sportsuit01","legacy":null},
 {"sex":"female","upper":"female_sport_graphite01","lower":"female_sport_navy01","baseSource":"female_sportsuit01","legacy":null}
]);
// All prior pairs remain independently declared; append the exact lower batch.
// W10 exact reviewed upper variants, four independent lower choices each.
export const W10_LEGACY_PAIRS=freeze([
 {"sex":"male","upper":"male_mid_sleeve_navy01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_navy01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_cream01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_cream01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_burgundy01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_burgundy01","lower":"male_elegantsuit01","legacy":null}
]);
export const W10_DERIVED_PAIRS=freeze([
 {"sex":"male","upper":"male_mid_sleeve_navy01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_navy01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_cream01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_cream01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_burgundy01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_mid_sleeve_burgundy01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","legacy":null}
]);
export const SUPPORTED_PAIR_GOLDEN=freeze([
 {sex:'male',upper:'male_casualsuit02',lower:'male_casualsuit02',legacy:null},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',legacy:'male_mix_elegant_casual'},
 {sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',legacy:'male_mix_casual_elegant'},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_elegantsuit01',legacy:null},
 {sex:'female',upper:'female_casualsuit02',lower:'female_casualsuit02',legacy:null},
 {sex:'female',upper:'female_sportsuit01',lower:'female_sportsuit01',legacy:null},
 {sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',legacy:'female_mix_sport_casual'},
 {"sex":"male","upper":"male_sweater01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_sweater01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_crewneck01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_crewneck01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_tee_navy01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_tee_navy01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_tee_stripe01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_tee_stripe01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_tee_relaxed01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_tee_relaxed01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_knit_sage01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_knit_sage01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_knit_grid01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_knit_grid01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"male","upper":"male_knit_relaxed01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_knit_relaxed01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"female","upper":"female_top_plum01","lower":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_top_stripe01","lower":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sport_teal01","lower":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sport_teal01","lower":"female_sportsuit01","legacy":null},
 {"sex":"female","upper":"female_sport_graphite01","lower":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_sport_graphite01","lower":"female_sportsuit01","legacy":null},
 ...W09_PAIRS,
 ...W10_LEGACY_PAIRS,
 ...W10_DERIVED_PAIRS
]);
// Frozen W08 parent-pair exclusions: new colors cannot admit a held combination.
export const W08_HOLDS=freeze([{"upper":"female_top_plum01","lower":"female_sportsuit01","reason":"inherited-parent-held-pair"},{"upper":"female_top_stripe01","lower":"female_sportsuit01","reason":"inherited-parent-held-pair"}]);
export const WARDROBE_CASES=freeze([
 {id:'male-jacket-jeans',sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',initial:'male_casualsuit02',footwear:'sneakers',indices:[36990,5136],bodyAxes:[.5,-.4,.35],seatSource:'male_casualsuit02',failureSource:'male_elegantsuit01'},
 {id:'male-sweater-trousers',sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',initial:'male_casualsuit02',footwear:'sneakers',indices:[7224,7878],bodyAxes:[.5,-.4,.35],seatSource:'male_elegantsuit01',failureSource:null},
 {id:'female-sport-shorts',sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',initial:'female_sportsuit01',footwear:'mary_jane',indices:[5172,8892],bodyAxes:[.5,-.4,.35],seatSource:'female_casualsuit02',failureSource:null},
 {"id":"male-template-sweater-jeans","sex":"male","upper":"male_sweater01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":null},
 {"id":"male-template-sweater-trousers","sex":"male","upper":"male_sweater01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male-template-crewneck-jeans","sex":"male","upper":"male_crewneck01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":"male_crewneck01"},
 {"id":"male-template-crewneck-trousers","sex":"male","upper":"male_crewneck01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male_tee_navy01-jeans","sex":"male","upper":"male_tee_navy01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":"male_tee_navy01"},
 {"id":"male_tee_stripe01-trousers","sex":"male","upper":"male_tee_stripe01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male_tee_relaxed01-jeans","sex":"male","upper":"male_tee_relaxed01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":null},
 {"id":"male_tee_relaxed01-trousers","sex":"male","upper":"male_tee_relaxed01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male_knit_sage01-trousers","sex":"male","upper":"male_knit_sage01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male_knit_grid01-jeans","sex":"male","upper":"male_knit_grid01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":null},
 {"id":"male_knit_relaxed01-jeans","sex":"male","upper":"male_knit_relaxed01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":null},
 {"id":"male_knit_relaxed01-trousers","sex":"male","upper":"male_knit_relaxed01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"female_top_plum01-shorts","sex":"female","upper":"female_top_plum01","lower":"female_casualsuit02","initial":"female_casualsuit02","footwear":"mary_jane","indices":[7572,8892],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_casualsuit02","failureSource":"female_top_plum01"},
 {"id":"female_top_stripe01-shorts","sex":"female","upper":"female_top_stripe01","lower":"female_casualsuit02","initial":"female_casualsuit02","footwear":"mary_jane","indices":[7572,8892],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_casualsuit02","failureSource":null},
 {"id":"female_sport_teal01-shorts","sex":"female","upper":"female_sport_teal01","lower":"female_casualsuit02","initial":"female_sportsuit01","footwear":"mary_jane","indices":[5172,8892],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_casualsuit02","failureSource":null},
 {"id":"female_sport_teal01-sport","sex":"female","upper":"female_sport_teal01","lower":"female_sportsuit01","initial":"female_sportsuit01","footwear":"mary_jane","indices":[5172,5136],"bodyAxes":[0.9,0.9,0.9],"seatSource":"female_sportsuit01","failureSource":null},
 {"id":"female_sport_graphite01-shorts","sex":"female","upper":"female_sport_graphite01","lower":"female_casualsuit02","initial":"female_sportsuit01","footwear":"mary_jane","indices":[5172,8892],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_casualsuit02","failureSource":null},
 {"id":"female_sport_graphite01-sport","sex":"female","upper":"female_sport_graphite01","lower":"female_sportsuit01","initial":"female_sportsuit01","footwear":"mary_jane","indices":[5172,5136],"bodyAxes":[0.9,0.9,0.9],"seatSource":"female_sportsuit01","failureSource":null},
 {"id":"male_jeans_indigo01-male_casualsuit02","sex":"male","upper":"male_casualsuit02","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[7224,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":"male_jeans_indigo01"},
 {"id":"male_trousers_sand01-male_crewneck01","sex":"male","upper":"male_crewneck01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[4104,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male_jeans_indigo01-male_sweater01","sex":"male","upper":"male_sweater01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[6792,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":null},
 {"id":"female_shorts_olive01-female_top_plum01","sex":"female","upper":"female_top_plum01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","initial":"female_casualsuit02","footwear":"mary_jane","indices":[7572,8892],"bodyAxes":[0.9,0.9,0.9],"seatSource":"female_casualsuit02","failureSource":null},
 {"id":"female_sport_navy01-female_sport_teal01","sex":"female","upper":"female_sport_teal01","lower":"female_sport_navy01","baseSource":"female_sportsuit01","initial":"female_sportsuit01","footwear":"mary_jane","indices":[5172,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_sportsuit01","failureSource":null},
 {"id":"female_shorts_olive01-female_sportsuit01","sex":"female","upper":"female_sportsuit01","lower":"female_shorts_olive01","baseSource":"female_casualsuit02","initial":"female_sportsuit01","footwear":"mary_jane","indices":[5172,8892],"bodyAxes":[0.9,0.9,0.9],"seatSource":"female_casualsuit02","failureSource":null},
 {"id":"male_mid_sleeve_navy01-jeans","sex":"male","upper":"male_mid_sleeve_navy01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[5832,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":"male_mid_sleeve_navy01"},
 {"id":"male_mid_sleeve_cream01-sand","sex":"male","upper":"male_mid_sleeve_cream01","lower":"male_trousers_sand01","baseSource":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[5832,7878],"bodyAxes":[0.9,0.9,0.9],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"male_mid_sleeve_burgundy01-indigo","sex":"male","upper":"male_mid_sleeve_burgundy01","lower":"male_jeans_indigo01","baseSource":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[5832,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":null}
]);
export const STANDING_ENDPOINTS=freeze([[-1,-1,-1],[1,1,1]]);
export function wardrobeCase(id){
 const result=WARDROBE_CASES.find(v=>v.id===id);
 if(!result)throw new Error('Unknown wardrobe qualification case: '+String(id));
 return result;
}
/** Narrow case selection inside the existing candidate job; no CI job routing. */
export function wardrobeCasePlan(changedPaths,{knownBase=true}={}){
 if(!Array.isArray(changedPaths)||changedPaths.some(v=>typeof v!=='string'))throw new TypeError('Expected changed repository paths');
 const paths=[...new Set(changedPaths.map(v=>v.replaceAll('\\','/').replace(/^\.\//,'')))].sort();
 const owners=[
  /^scripts\/ci-studio-candidate\.mjs$/,
  /^src\/(?:appearance-recipe|cas-runtime-catalog|cas-wardrobe-catalog|cas-studio-creator-model|cas-studio-preview|cas-studio-host)\.mjs$/,
  /^tests\/cas-studio-layout\.test\.js$/,
  /^scripts\/(?:stage-cas-[^/]+\.py|cas-wardrobe-[^/]+\.(?:mjs|py)|cas-pages-layout\.py|cas-studio-pages-candidate\.py)$/,
  /^tests\/(?:cas-studio-production-browser\.mjs|cas-studio-wardrobe-[^/]+\.(?:mjs|js)|test_cas_wardrobe_(?:items|transport)\.py)$/,
  /^assets\/cas-(?:elegant|studio|footwear|wardrobe-(?:batch|template))[^/]*\//,
  /^scripts\/cas-footwear-compose\.mjs$/,
  /^\.github\/workflows\/(?:ci-targeted|pages)\.yml$/
 ];
 const affected=paths.filter(path=>owners.some(pattern=>pattern.test(path)));
 return {required:!knownBase||affected.length>0,reason:!knownBase?'unknown base: fail closed':affected.length?'wardrobe-owned input changed':'no wardrobe-owned input changed',affectedPaths:affected,caseIds:!knownBase||affected.length?WARDROBE_CASES.map(v=>v.id):[]};
}



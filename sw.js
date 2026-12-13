/* Блин’С: versioned, same-origin cache for the two immutable character GLBs.
 * Bump CACHE_VERSION whenever a GLB is replaced at the same URL.
 * This is an optimization, not an offline guarantee for the full game.
 */
const CACHE_VERSION='blins-models-v5-articulated-room';
const CACHE_PREFIX='blins-models-';
const MODEL_FILES=new Set([
  'assets/characters/meshy-casual-v1.glb',
  'assets/characters/meshy-mira-mobile-v1.glb',
  ...[
    'sofa.comfort','sofa.loft','armchair.wing','armchair.shell','bed.platform',
    'bookcase.starter','dresser.reed','floorlamp.tripod','legacy.plant',
    'mirror.panel','plant.palm','rug.geo','rug.weave','sconce.halo',
    'wardrobe.classic'
  ].map(sku=>'assets/furniture/meshy-room-v1/'+sku+'.glb'),
  ...["nightstand_decor","vanity_set","coffee_table","tv_media_console","wall_art_triptych","dining_set","kitchen_sink_cabinet","kitchen_stove","cream_fridge","microwave_counter","pantry_shelf","glass_shower","bathroom_toilet","bathroom_sink_set","home_office_set","fluffy_rug","round_jute_rug","large_leaf_plant","snake_plant","small_potted_plant","hanging_plant","green_curtains","wooden_blinds","floating_shelf","white_radiator","wicker_hamper","wicker_storage_box","coat_rack","green_pendant_light","globe_chandelier","bedside_lamp","wooden_dining_chair","office_swivel_chair","counter_microwave","bathroom_towel_ring"].map(slug=>'assets/furniture/meshy-room-v2/'+slug+'.glb'),
  ...["bed.canopy","music.starter","plant.amber","sofa.classic","table.round","bookcase.open","chair.cross","stove.copper","prep.stone","sink.steel","easel.starter","fixture.counter","wardrobe.open"].map(sku=>'assets/furniture/meshy-room-v3/'+sku+'.glb'),
  'assets/furniture/meshy-room-v1/bed.aurora.i1-0acd75cb.glb',
  'assets/furniture/meshy-room-v3/sofa.classic.a2-7593093b.glb',
  'assets/furniture/meshy-room-v3/chair.cross.b1-eaf8d0a9.glb',
  'assets/furniture/meshy-room-v3/stove.copper.a2-30c26bc7.glb',
  'assets/furniture/meshy-room-v3/prep.stone.q-a1-6d5ea218.glb',
  'assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb',
  'assets/furniture/meshy-room-v2/sink.farm.q-a1-72ded944.glb',
  'assets/furniture/meshy-room-v3/sink.steel.q-s1-2348a4ee.glb',
  'assets/props/chef-knife-a2-b7ca78a3.glb',
  'assets/props/cutting-board-a2-528c764a.glb',
  'assets/props/prep-bowl-a1-0062fdf0.glb',
  'assets/props/prep-vegetables-00d650fe.glb',
  'assets/props/prep-grain-flour-ad45a511.glb',
  'assets/props/prep-grain-rice-93bd1826.glb',
  'assets/props/prep-grain-spaghetti-045bfb28.glb',
  'assets/props/prep-milk-354f087d.glb',
  'assets/props/prep-cream-be1d6ae4.glb',
  'assets/props/prep-herbs-096892e9.glb',
  'assets/props/copper-pot-a1-f8886e25.glb',
  'assets/props/copper-spoon-a1-73510947.glb'
]);
self.addEventListener('install',event=>{
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    try {
      const names=await caches.keys();
      await Promise.all(names
        .filter(name=>name.startsWith(CACHE_PREFIX)&&name!==CACHE_VERSION)
        .map(name=>caches.delete(name)));
    }catch(error){console.warn('Model cache cleanup skipped',error);}
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  const scopePath=new URL(self.registration.scope).pathname;
  if(!url.pathname.startsWith(scopePath))return;
  const path=url.pathname.slice(scopePath.length);
  if(!MODEL_FILES.has(path))return;
  event.respondWith((async()=>{
    let cache;
    try {
      cache=await caches.open(CACHE_VERSION);
      const stored=await cache.match(request,{ignoreSearch:true});
      if(stored)return stored;
    }catch(error){console.warn('Model cache read unavailable',error);}
    const response=await fetch(request);
    if(cache && response.ok && response.type!=='opaque') {
      // Keep original fetch response available immediately to PlayCanvas.
      event.waitUntil(cache.put(request,response.clone()).catch(error=>{
        console.warn('Model cache write unavailable',error);
      }));
    }
    return response;
  })());
});

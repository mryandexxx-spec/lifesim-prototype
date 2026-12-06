/** Fixed storage capability for the separate GFX-09 laboratory.
 * Logical save keys and the existing save algorithms stay unchanged. Only this
 * entry's browser boundary maps them to a disjoint, versioned physical scope.
 * No production key is read, imported, enumerated, removed or migrated here.
 */
export const LAB_STORAGE_KEYS=Object.freeze({
 'lifesim.room01.v1':'lifesim.gfx09.lab.v1:room',
 'lifesim.room01.v1.population-v1':'lifesim.gfx09.lab.v1:population',
 'lifesim.room01.v1.mob-r4-qa':'lifesim.gfx09.lab.v1:mob-qa',
 'lifesim.meshyVisual.v1':'lifesim.gfx09.lab.v1:meshy',
 'blins.ui.tour.v1':'lifesim.gfx09.lab.v1:tour',
 'blins.ui.hud.compact.v1':'lifesim.gfx09.lab.v1:hud',
 'lifesim.ui.itemLabels.v1':'lifesim.gfx09.lab.v1:labels',
 'lifesim.graphics.v1':'lifesim.gfx09.lab.v1:graphics'
});
export const LAB_SAVE_LOCK='lifesim:lifesim.gfx09.lab.v1:population';
export const LAB_PORTRAIT_DB='lifesim-gfx09-lab-v1-registry-portraits';
export const LAB_CAS_DB_PREFIX='lifesim-gfx09-lab-v1-cas-';
export const LAB_ASSET_CHANNEL_PREFIX='lifesim-gfx09-lab-v1-cas-assets-';
export const LAB_WORLD_CHANNEL_PREFIX='lifesim-gfx09-lab-v1-cas-world-';

export function physicalLabKey(logicalKey){
 if(typeof logicalKey!=='string'||!Object.hasOwn(LAB_STORAGE_KEYS,logicalKey))
  throw new TypeError('Unsupported laboratory storage key');
 return LAB_STORAGE_KEYS[logicalKey];
}

/** Preserve native throws and exact return values for the existing verified
 * writers. In particular, do not catch quota/security faults, retry, repair a
 * corrupt save, or replace a missing lab key with owner data. */
export function createLabStorage(storage){
 if(!storage||!['getItem','setItem','removeItem'].every(name=>typeof storage[name]==='function'))
  throw new TypeError('Laboratory storage unavailable');
 return Object.freeze({
  getItem(key){return storage.getItem(physicalLabKey(key));},
  setItem(key,value){return storage.setItem(physicalLabKey(key),value);},
  removeItem(key){return storage.removeItem(physicalLabKey(key));}
 });
}

// Resolving the native storage object is deliberately lazy. The game's existing
// exclusive lease is granted before its first read; importing this module does
// not inspect or seed either the owner or laboratory save.
export const labStorage=createLabStorage({
 getItem:key=>globalThis.localStorage.getItem(key),
 setItem:(key,value)=>globalThis.localStorage.setItem(key,value),
 removeItem:key=>globalThis.localStorage.removeItem(key)
});

const physicalSaveKeys=new Set([
 LAB_STORAGE_KEYS['lifesim.room01.v1'],
 LAB_STORAGE_KEYS['lifesim.room01.v1.population-v1'],
 LAB_STORAGE_KEYS['lifesim.room01.v1.mob-r4-qa']
]);

/** A foreign production/prefs/sessionStorage event does not retire the lab
 * writer. A native clear() event must reverify: it also removed lab keys. */
export function isLabSaveStorageEvent(event,storageArea=globalThis.localStorage){
 return Boolean(event&&event.storageArea===storageArea&&
  (event.key===null||physicalSaveKeys.has(event.key)));
}


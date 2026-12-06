/** WORLD-03 P1 diagnostic only. No native state, camera, home-root or save ownership. */
import { getLot, getDistrict, localToCity } from '../../src/city/catalog.js';

const PREFIX = 'World03Probe';
const SUBASSETS = ['renders', 'materials', 'textures', 'animations', 'gsplats'];
const fault = (code, detail = '') => Object.assign(new Error(`${code}${detail ? `: ${detail}` : ''}`), { code });
const absoluteUrl = value => new URL(value, document.baseURI).href;
const childrenOf = resource => [...new Set(SUBASSETS.flatMap(k => resource?.[k] ?? []))];

/**
 * Owns only newly registered container assets. Callers must destroy render instances before
 * lease.release(). A pending request can be cancelled via request.cancel(); this does NOT abort
 * transport. clear() rejects while delivered leases exist and waits for pending disposal.
 */
export function createResourceCache({ app, pc, assets, urlFor = asset => asset.path }) {
    if (!app?.assets || !pc?.Asset || !Array.isArray(assets)) throw fault('invalid-cache-input');
    const descriptors = new Map(), entries = new Map(), urls = new Map(), pending = new Set();
    const foreignAssets = new Set(app.assets.list());
    const foreignResources = new Set([...foreignAssets].flatMap(a => a.resources ?? []).filter(Boolean));
    const counters = { starts: 0, completions: 0, failures: 0, disposed: 0, refused: 0, cancelled: 0 };
    let serial = 0;
    for (const asset of assets) {
        if (!asset?.key || descriptors.has(asset.key) || asset.type !== 'container' || !asset.path) {
            throw fault('invalid-asset-descriptor', asset?.key);
        }
        descriptors.set(asset.key, Object.freeze({ ...asset }));
    }
    function reject(code, detail) {
        counters.refused++;
        return Promise.reject(fault(code, detail));
    }
    function foreignAt(url, ownAsset) {
        return app.assets.list().find(asset => asset !== ownAsset && asset.file?.url &&
            absoluteUrl(asset.file.url) === url);
    }
    function detach(entry) {
        entry.asset.off('load', entry.onLoad);
        entry.asset.off('error', entry.onError);
    }
    function dispose(entry) {
        if (entry.state === 'loading' || entry.claims.size) return false;
        if (entry.state === 'quarantined') throw fault('foreign-container-child', entry.key);
        if (entry.state === 'disposed') return true;
        // Never unload a native/borrowed asset, including a container's borrowed children.
        const resource = entry.asset.resource;
        if (foreignAssets.has(entry.asset) || foreignResources.has(resource) ||
            childrenOf(resource).some(a => foreignAssets.has(a) || foreignResources.has(a.resource))) {
            entry.state = 'quarantined';
            throw fault('foreign-container-child', entry.key);
        }
        detach(entry);
        entry.asset.unload();
        app.assets.remove(entry.asset);
        entry.state = 'disposed';
        if (entries.get(entry.key) === entry) entries.delete(entry.key);
        if (urls.get(entry.url) === entry) urls.delete(entry.url);
        counters.disposed++;
        return true;
    }
    function cancelClaim(entry, claim) {
        if (claim.cancelled || claim.delivered) return false;
        claim.cancelled = true;
        entry.claims.delete(claim);
        counters.cancelled++;
        if (entry.state === 'ready') dispose(entry);
        return true;
    }
    function createEntry(key, descriptor, url) {
        const asset = new pc.Asset(`${PREFIX}Asset:${++serial}:${key}`, 'container', { url });
        const entry = { key, descriptor, url, asset, state: 'loading', claims: new Set(), retired: false };
        entry.promise = new Promise((resolve, rejectLoad) => {
            entry.resolve = resolve;
            entry.reject = rejectLoad;
        });
        entries.set(key, entry);
        urls.set(url, entry);
        pending.add(entry.promise);
        entry.promise.then(() => pending.delete(entry.promise), () => pending.delete(entry.promise));
        entry.onError = error => {
            if (entry.state !== 'loading') return;
            detach(entry);
            entry.state = 'failed';
            counters.failures++;
            entry.claims.clear();
            let failure = fault('asset-load-failed', String(error?.message ?? error));
            try { dispose(entry); } catch (cleanupError) { failure = cleanupError; }
            entry.reject(failure);
        };
        entry.onLoad = () => {
            if (entry.state !== 'loading') return;
            if (!asset.resource?.instantiateRenderEntity) {
                entry.onError('missing-container-resource');
                return;
            }
            detach(entry);
            entry.state = 'ready';
            counters.completions++;
            const result = { asset, resource: asset.resource };
            try {
                if (!entry.claims.size) dispose(entry);
                entry.resolve(result);
            } catch (error) {
                entry.claims.clear();
                entry.reject(error);
            }
        };
        asset.once('load', entry.onLoad);
        asset.once('error', entry.onError);
        return entry;
    }
    function acquire(key) {
        const descriptor = descriptors.get(key);
        if (!descriptor) return reject('unknown-asset-key', key);
        let url;
        try { url = absoluteUrl(urlFor(descriptor)); } catch (error) { return reject('invalid-asset-url', error.message); }
        let entry = entries.get(key);
        if (entry && entry.url !== url) return reject('asset-url-changed', key);
        if (entry?.retired) return reject('cache-clearing', key);
        if (entry?.state === 'quarantined') return reject('foreign-container-child', key);
        if (foreignAt(url, entry?.asset)) return reject('foreign-asset-url', url);
        if (urls.has(url) && urls.get(url) !== entry) return reject('asset-key-url-collision', url);
        const fresh = !entry;
        if (fresh) entry = createEntry(key, descriptor, url);
        const claim = { cancelled: false, delivered: false };
        entry.claims.add(claim);
        const request = entry.promise.then(({ asset, resource }) => {
            if (claim.cancelled || entry.retired || !entry.claims.has(claim)) throw fault('cancelled-acquire', key);
            if (entry.state !== 'ready' || asset.resource !== resource) throw fault('invalid-loaded-resource', key);
            claim.delivered = true;
            let released = false;
            return Object.freeze({
                key, asset, resource,
                get released() { return released; },
                release() {
                    if (released) return false;
                    released = true;
                    entry.claims.delete(claim);
                    dispose(entry);
                    return true;
                }
            });
        });
        Object.defineProperty(request, 'cancel', { value: () => cancelClaim(entry, claim) });
        if (fresh) {
            counters.starts++;
            try {
                // A foreign conflict was rejected before this first registry mutation.
                app.assets.add(entry.asset);
                app.assets.load(entry.asset);
            } catch (error) { entry.onError(error); }
        }
        return request;
    }
    function stats() {
        const rows = [...entries.values()].map(entry => ({
            key: entry.key, url: entry.url, state: entry.state, consumers: entry.claims.size,
            delivered: [...entry.claims].filter(c => c.delivered).length,
            assetId: entry.asset.id, hasResource: !!entry.asset.resource,
            subAssetIds: childrenOf(entry.asset.resource).map(a => a.id)
        }));
        return {
            entries: rows.length, consumers: rows.reduce((n, r) => n + r.consumers, 0),
            pending: pending.size, subassets: new Set(rows.flatMap(r => r.subAssetIds)).size,
            rows, ...counters
        };
    }
    async function settled() {
        while (pending.size) await Promise.allSettled([...pending]);
        return stats();
    }
    function clear() {
        if ([...entries.values()].some(e => [...e.claims].some(c => c.delivered))) {
            throw fault('live-consumers', 'destroy owned render roots and release leases first');
        }
        if ([...entries.values()].some(e => e.state === 'quarantined')) throw fault('foreign-container-child');
        for (const entry of [...entries.values()]) {
            entry.retired = true;
            for (const claim of [...entry.claims]) cancelClaim(entry, claim);
            if (entry.state !== 'loading') dispose(entry);
        }
        return settled();
    }
    return Object.freeze({ acquire, stats, settled, clear });
}

/** Owns only World03Probe roots. stage() has .token and pending() enables cancellation before await. */
export function createSceneProbe({ app, pc, cache, catalog, manifests }) {
    if (!app?.root || !pc?.Entity || !cache?.acquire || !Array.isArray(manifests)) throw fault('invalid-probe-input');
    const manifestById = new Map();
    for (const manifest of manifests) {
        if (!manifest?.id || manifestById.has(manifest.id) || !manifest.assetKey ||
            !Number.isFinite(manifest.scale) || manifest.scale <= 0) throw fault('invalid-manifest');
        manifestById.set(manifest.id, Object.freeze({ ...manifest }));
    }
    const records = new WeakMap(), live = new Set();
    const counters = { stages: 0, commits: 0, cancellations: 0, failures: 0, rejectedCommits: 0 };
    let generation = 0, staged = null, active = null;
    function collect(record) {
        if (!record.pending && !record.root && !record.leases.length) live.delete(record);
    }
    function disposeRecord(record, status) {
        if (record.root) {
            record.root.destroy(); // all mesh instances die before any container lease
            record.root = null;
        }
        for (const lease of record.leases) lease.release();
        record.leases.length = 0;
        record.request?.cancel?.();
        record.status = status;
        if (staged === record) staged = null;
        if (active === record) active = null;
        collect(record);
    }
    function cancel(token = staged?.token) {
        const record = token && records.get(token);
        if (!record || record === active || !['loading', 'ready'].includes(record.status)) return false;
        counters.cancellations++;
        disposeRecord(record, 'cancelled');
        return true;
    }
    function stage(lotId) {
        cancel();
        const record = { generation: ++generation, lotId, status: 'loading', root: null,
            leases: [], pending: true, request: null, error: null, code: null };
        const token = Object.freeze({
            generation: record.generation, lotId,
            get status() { return record.status; },
            get ready() { return record.status === 'ready'; },
            get root() { return record.root; },
            get leases() { return [...record.leases]; },
            get error() { return record.error; },
            get code() { return record.code; }
        });
        record.token = token;
        records.set(token, record);
        live.add(record);
        staged = record;
        counters.stages++;
        const request = (async () => {
            try {
                const lot = getLot(catalog, lotId);
                if (!lot || !lot.available || !getDistrict(catalog, lot.districtId)?.available) throw fault('closed-or-unknown-lot', lotId);
                const manifest = manifestById.get(lot.manifestId);
                if (!manifest) throw fault('unknown-manifest', lot.manifestId);
                const origin = localToCity(catalog, lotId, { x: 0, z: 0 });
                const axis = localToCity(catalog, lotId, { x: 1, z: 0 });
                if (!origin.ok || !axis.ok) throw fault('invalid-lot-transform', lotId);
                record.request = cache.acquire(manifest.assetKey);
                const lease = await record.request;
                record.leases.push(lease);
                if (record.status === 'cancelled' || record.generation !== generation || staged !== record) {
                    disposeRecord(record, 'cancelled');
                    return token;
                }
                const root = new pc.Entity(`${PREFIX}:${record.generation}:${lotId}`, app);
                record.root = root;
                root.enabled = false;
                root.setLocalPosition(origin.point.x, 0, origin.point.z);
                // Catalog rotates X/Z counterclockwise; PlayCanvas positive Y yaw has the opposite sign.
                const yaw = -Math.atan2(axis.point.z - origin.point.z, axis.point.x - origin.point.x) * 180 / Math.PI;
                root.setLocalEulerAngles(0, yaw, 0);
                const model = lease.resource.instantiateRenderEntity();
                if (!model) throw fault('missing-render-instance');
                root.addChild(model);
                if (!model.findComponents('render').length) throw fault('missing-render-instance');
                model.name = `${PREFIX}Model`;
                model.setLocalScale(manifest.scale, manifest.scale, manifest.scale);
                app.root.addChild(root);
                record.status = 'ready';
                return token;
            } catch (error) {
                record.error = String(error?.message ?? error);
                record.code = error?.code ?? 'stage-failed';
                const wasCancelled = record.status === 'cancelled';
                if (!wasCancelled) counters.failures++;
                disposeRecord(record, wasCancelled ? 'cancelled' : 'failed');
                return token;
            } finally {
                record.pending = false;
                collect(record);
            }
        })();
        Object.defineProperty(request, 'token', { value: token });
        return request;
    }
    function commit(token) {
        const record = records.get(token);
        if (!record || record !== staged || record.generation !== generation || record.status !== 'ready' ||
            !record.root || record.leases.some(l => l.released || l.asset.resource !== l.resource)) {
            counters.rejectedCommits++;
            return false;
        }
        const previous = active;
        record.root.enabled = true;
        active = record;
        staged = null;
        record.status = 'active';
        if (previous) disposeRecord(previous, 'released');
        counters.commits++;
        return true;
    }
    function clear() {
        generation++;
        for (const record of [...live]) disposeRecord(record, record.pending ? 'cancelled' : 'released');
    }
    function stats() {
        return {
            generation, activeLotId: active?.lotId ?? null,
            activeRoots: active?.root ? 1 : 0, stagedRoots: staged?.root ? 1 : 0,
            roots: [...live].filter(r => r.root).length,
            pendingStages: [...live].filter(r => r.pending).length,
            tokens: [...live].map(r => ({ generation: r.generation, lotId: r.lotId,
                status: r.status, rootName: r.root?.name ?? null })), ...counters
        };
    }
    return Object.freeze({ stage, commit, cancel, clear, stats, pending: () => staged?.token ?? null });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  graphicsLost, portraitBusy, claimPortrait, readWebgpuPortrait,
  watchGraphicsContext, prepareGraphicsApplication
} from '../src/graphics-runtime.mjs';

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

function events() {
  const handlers = new Map();
  return {
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, new Set());
      handlers.get(name).add(fn);
    },
    off(name, fn) { handlers.get(name)?.delete(fn); },
    once(name, fn) {
      const listener = (...args) => { this.off(name, listener); fn(...args); };
      this.on(name, listener);
    },
    fire(name, event) { for (const fn of [...(handlers.get(name) || [])]) fn(event); },
    count(name) { return handlers.get(name)?.size || 0; }
  };
}

function canvasWithGpu(available = true) {
  const bus = events();
  return {
    ownerDocument: { defaultView: { navigator: available ? { gpu: {} } : {} } },
    addEventListener: bus.on, removeEventListener: bus.off,
    dispatch: bus.fire, count: bus.count
  };
}

function gpuDevice() {
  let target = null, destroys = 0;
  const nativeLoss = deferred();
  return {
    ...events(), isWebGPU: true, deviceType: 'webgpu', contextLost: false, wgpu: {lost: nativeLoss.promise},
    settleNativeLoss: nativeLoss.resolve,
    getRenderTarget() { return target; },
    setRenderTarget(next) { target = next; },
    destroy() { destroys += 1; nativeLoss.resolve({reason: 'destroyed'}); },
    get destroys() { return destroys; }
  };
}

// Model the pinned AppBase tick boundary: update/input work, framerender,
// then the ordinary render decision. Explicit render() bypasses that boundary.
function renderApplication({device = gpuDevice(), autoRender = true, renderNextFrame = false} = {}) {
  return {
    ...events(), graphicsDevice: device, autoRender, renderNextFrame,
    updates: 0, renders: 0,
    render() { this.renders += 1; },
    tick(update = () => {}) {
      this.updates += 1;
      update(this);
      this.fire('framerender');
      if (this.autoRender || this.renderNextFrame) {
        this.render();
        this.renderNextFrame = false;
      }
    }
  };
}

function portraitFixture() {
  const device = gpuDevice();
  let targetDestroys = 0, colorDestroys = 0;
  const target = { destroy() { targetDestroys += 1; } };
  const camera = { enabled: true };
  const data = new Uint8Array(4 * 3 * 3);
  const map = deferred();
  const calls = [];
  const color = {
    read(...args) { calls.push(args); return map.promise; },
    destroy() { colorDestroys += 1; }
  };
  device.setRenderTarget(target);
  return {
    args: { device, color, target, camera, data, size: 3 }, map, calls,
    assertResourcesOwnedByCaller() {
      assert.equal(targetDestroys, 0, 'readback must not destroy its caller-owned target');
      assert.equal(colorDestroys, 0, 'readback must not destroy its caller-owned texture');
      assert.equal(device.destroys, 0, 'a portrait does not own the graphics device');
    }
  };
}

function observe(promise) {
  const state = { settled: false };
  const result = promise.then(
    value => { state.settled = true; return value; },
    error => { state.settled = true; throw error; }
  );
  result.catch(() => {});
  return { state, result };
}

async function microtasks() { await Promise.resolve(); await Promise.resolve(); }

function assertReadListenersRemoved(device) {
  assert.equal(device.count('devicelost'), 0);
  assert.equal(device.count('devicerestorefailed'), 0);
}

function applicationContract(device = gpuDevice()) {
  const constructions = [], factoryCalls = [];
  class OriginalApplication {
    constructor(canvas, options = {}) {
      Object.assign(this, events()); this.graphicsDevice = options.graphicsDevice;
      constructions.push({ canvas, options });
    }
    destroy() { this.fire('destroy'); this.graphicsDevice?.destroy(); }
  }
  const pc = {
    version: '2.24.1', Application: OriginalApplication,
    async createGraphicsDevice(canvas, options) {
      factoryCalls.push({ canvas, options, initialTypes: [...options.deviceTypes] });
      return device;
    }
  };
  return { pc, device, constructions, factoryCalls };
}

test('graphics loss recognizes unavailable, engine-lost and actual WebGL-lost devices', () => {
  assert.equal(graphicsLost(null), true);
  assert.equal(graphicsLost({ contextLost: true }), true);
  assert.equal(graphicsLost({ contextLost: false, gl: { isContextLost: () => true } }), true);
  assert.equal(graphicsLost({ contextLost: false, gl: { isContextLost: () => false } }), false);
  assert.equal(graphicsLost(gpuDevice()), false);
});

test('portrait leases serialize one app and cannot release a later owner', () => {
  const a = renderApplication(), b = renderApplication();
  const releaseA = claimPortrait(a), releaseB = claimPortrait(b);
  assert.equal(portraitBusy(a), true);
  assert.equal(portraitBusy(b), true);
  assert.equal(claimPortrait(a), null);
  assert.equal(a.count('framerender'), 1, 'a rejected overlapping claim adds no listener');
  releaseA();
  const nextOwner = claimPortrait(a);
  assert.equal(typeof nextOwner, 'function');
  releaseA();
  assert.equal(portraitBusy(a), true, 'an old idempotent release must not unlock a new read');
  assert.equal(a.count('framerender'), 1, 'the later owner retains its render guard');
  assert.deepEqual([a.autoRender, a.renderNextFrame], [false, false],
    'an old release must not restore flags over the later owner');
  assert.equal(portraitBusy(b), true, 'different apps keep independent leases');
  nextOwner(); releaseB();
  assert.equal(portraitBusy(a), false);
  assert.equal(portraitBusy(b), false);
  assert.equal(a.count('framerender'), 0);
  assert.equal(b.count('framerender'), 0);
  assert.deepEqual([a.autoRender, a.renderNextFrame], [true, false]);
  assert.deepEqual([b.autoRender, b.renderNextFrame], [true, false]);
});

test('WebGL portrait claims do not mutate render flags or register listeners', () => {
  const glApp = Object.freeze({
    graphicsDevice: Object.freeze({ isWebGPU: false }),
    autoRender: true, renderNextFrame: true,
    on() { assert.fail('WebGL must not register a portrait render guard'); },
    off() { assert.fail('WebGL must not remove application listeners'); }
  });
  const glRelease = claimPortrait(glApp);
  assert.equal(typeof glRelease, 'function');
  assert.equal(portraitBusy(glApp), false);
  assert.equal(typeof claimPortrait(glApp), 'function');
  glRelease(); glRelease();
  assert.deepEqual([glApp.autoRender, glApp.renderNextFrame], [true, true]);
});

test('WebGPU portrait holds normal frames and restores all prior render-flag combinations', async t => {
  for (const autoRender of [false, true]) for (const renderNextFrame of [false, true]) {
    await t.test(JSON.stringify({autoRender, renderNextFrame}), () => {
      const app = renderApplication({autoRender, renderNextFrame});
      const release = claimPortrait(app);
      assert.deepEqual([app.autoRender, app.renderNextFrame], [false, false],
        'the hold starts synchronously, before the next tick');
      assert.equal(app.count('framerender'), 1);
      app.tick(current => {
        current.autoRender = true;
        current.renderNextFrame = true;
      });
      assert.equal(app.updates, 1, 'ordinary update callbacks still run');
      assert.equal(app.renders, 0, 'update/resize writers cannot admit another ordinary frame');
      assert.deepEqual([app.autoRender, app.renderNextFrame], [false, false]);
      app.render();
      assert.equal(app.renders, 1, 'the one explicit owned portrait render remains available');
      release(); release();
      assert.equal(app.count('framerender'), 0);
      assert.equal(portraitBusy(app), false);
      assert.deepEqual([app.autoRender, app.renderNextFrame], [autoRender, renderNextFrame],
        'release restores the exact state, without forcing a follow-up render');
      app.tick(current => { current.renderNextFrame = true; });
      assert.equal(app.renders, 2, 'normal frame requests work again after release');
    });
  }
});

test('WebGPU render hold survives pending reads and loss until caller-owned cleanup', async t => {
  for (const mode of ['success', 'map AbortError', 'device loss']) await t.test(mode, async () => {
    const f = portraitFixture(), app = renderApplication({device: f.args.device});
    const release = claimPortrait(app);
    const pending = observe(readWebgpuPortrait(f.args));
    if (mode === 'device loss') f.args.device.fire('devicelost');
    await microtasks();
    assert.equal(pending.state.settled, false);
    assert.equal(portraitBusy(app), true);
    app.tick(current => { current.renderNextFrame = true; });
    assert.equal(app.renders, 0, 'a pending map keeps normal submissions held');
    f.assertResourcesOwnedByCaller();
    if (mode === 'map AbortError') {
      const failure = Object.assign(new Error('mapping interrupted'), {name: 'AbortError'});
      f.map.reject(failure);
      await assert.rejects(pending.result, error => error === failure);
    } else {
      f.map.resolve(f.args.data);
      if (mode === 'device loss') await assert.rejects(pending.result, /device changed/i);
      else assert.equal(await pending.result, f.args.data);
    }
    assert.equal(portraitBusy(app), true, 'settlement alone does not release the caller lease');
    assert.equal(app.count('framerender'), 1);
    assert.deepEqual([app.autoRender, app.renderNextFrame], [false, false]);
    f.assertResourcesOwnedByCaller();
    assertReadListenersRemoved(f.args.device);
    // This is the production capture's finally ordering: owned objects first,
    // render admission last. No timeout or loss event performs this release.
    f.args.target.destroy();
    f.args.color.destroy();
    release();
    assert.equal(portraitBusy(app), false);
    assert.equal(app.count('framerender'), 0);
    assert.deepEqual([app.autoRender, app.renderNextFrame], [mode !== 'device loss', false],
      'settling a lost-device read must not resume rendering');
  });
});

test('portrait waits for real map completion with camera disabled and target unbound', async () => {
  const f = portraitFixture(), { device, camera, target, data } = f.args;
  const pending = observe(readWebgpuPortrait(f.args));
  assert.equal(camera.enabled, false);
  assert.notEqual(device.getRenderTarget(), target);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.calls[0].slice(0, 4), [0, 0, 3, 3]);
  assert.equal(f.calls[0][4].data, data);
  assert.equal(f.calls[0][4].immediate, true, 'copy must not wait for a disabled camera frame');
  await microtasks();
  assert.equal(pending.state.settled, false, 'a submitted GPU copy is not a completed map');
  f.assertResourcesOwnedByCaller();
  data[0] = 73;
  f.map.resolve(data);
  assert.equal(await pending.result, data);
  assert.equal(data[0], 73);
  f.assertResourcesOwnedByCaller();
  assertReadListenersRemoved(device);
});

test('portrait readback preserves a different active render target', async () => {
  const f = portraitFixture(), other = {};
  f.args.device.setRenderTarget(other);
  const pending = readWebgpuPortrait(f.args);
  assert.equal(f.args.device.getRenderTarget(), other);
  f.map.resolve(f.args.data);
  await pending;
  assert.equal(f.args.device.getRenderTarget(), other);
  f.assertResourcesOwnedByCaller();
});

test('portrait rejects stale GPU bytes but still waits for the outstanding map', async t => {
  const losses = {
    'loss event before contextLost changes': device => device.fire('devicelost'),
    'restore failure before contextLost changes': device => device.fire('devicerestorefailed'),
    'native device identity changed': device => { device.wgpu = {}; },
    'engine context became lost': device => { device.contextLost = true; }
  };
  for (const [name, lose] of Object.entries(losses)) await t.test(name, async () => {
    const f = portraitFixture(), pending = observe(readWebgpuPortrait(f.args));
    lose(f.args.device);
    await microtasks();
    assert.equal(pending.state.settled, false, 'loss must not race a still-mapping buffer');
    f.assertResourcesOwnedByCaller();
    f.map.resolve(f.args.data);
    await assert.rejects(pending.result, /device changed/i);
    f.assertResourcesOwnedByCaller();
    assertReadListenersRemoved(f.args.device);
  });
});

test('portrait copy/map failures propagate their actual error and remove listeners', async t => {
  for (const mode of ['sync copy failure', 'async map failure']) await t.test(mode, async () => {
    const f = portraitFixture(), failure = new Error(mode);
    if (mode === 'sync copy failure') f.args.color.read = () => { throw failure; };
    const pending = readWebgpuPortrait(f.args);
    const rejected = assert.rejects(pending, error => error === failure);
    if (mode === 'async map failure') f.map.reject(failure);
    await rejected;
    f.assertResourcesOwnedByCaller();
    assertReadListenersRemoved(f.args.device);
  });
});

test('unavailable portrait devices fail before mutating the camera or issuing a copy', async t => {
  const invalidate = {
    'missing native device': d => { d.wgpu = null; },
    'already lost': d => { d.contextLost = true; },
    'wrong backend': d => { d.isWebGPU = false; }
  };
  for (const [name, change] of Object.entries(invalidate)) await t.test(name, async () => {
    const f = portraitFixture(); change(f.args.device);
    await assert.rejects(readWebgpuPortrait(f.args), /unavailable/i);
    assert.equal(f.args.camera.enabled, true);
    assert.equal(f.calls.length, 0);
    f.assertResourcesOwnedByCaller();
    assertReadListenersRemoved(f.args.device);
  });
});

test('WebGPU engine loss is sticky across restoration and notifies each watcher once', () => {
  const device = gpuDevice(), canvas = canvasWithGpu();
  let lost = 0, restored = 0;
  const stop = watchGraphicsContext({ device, canvas,
    onLost: () => { lost += 1; assert.equal(graphicsLost(device), true); },
    onRestored: () => { restored += 1; } });
  canvas.dispatch('webglcontextlost');
  device.fire('devicerestored');
  assert.deepEqual([lost, restored], [0, 0]);
  device.fire('devicelost'); device.fire('devicerestorefailed'); device.fire('devicelost');
  assert.deepEqual([lost, restored], [1, 0]);
  device.contextLost = false; device.wgpu = {};
  device.fire('devicerestored'); device.fire('devicelost');
  assert.deepEqual([lost, restored], [1, 0], 'restoration never resumes this production session');
  assert.equal(graphicsLost(device), true);
  let late = 0;
  const stopLate = watchGraphicsContext({device, canvas, onLost: () => { late += 1; }});
  assert.equal(late, 1, 'a watcher added after restoration still sees the permanent loss');
  stop(); stop(); stopLate();
  device.fire('devicelost'); device.fire('devicerestored');
  assert.deepEqual([lost, restored, late], [1, 0, 1]);
  for (const name of ['devicelost', 'devicerestorefailed', 'devicerestored'])
    assert.equal(device.count(name), 0);
  assert.equal(canvas.count('webglcontextlost'), 0);
});

test('native loss reaches application watchers without emitting fake engine events', async t => {
  // Promise delivery is an ownership contract, not qualification of a hardware
  // loss. Browser qualification must separately observe a genuine GPU failure.
  for (const reason of ['unknown', 'destroyed']) await t.test(reason, async () => {
    const device = gpuDevice(), canvas = canvasWithGpu(), engineEvents = [];
    device.on('devicelost', () => engineEvents.push('lost'));
    device.on('devicerestored', () => engineEvents.push('restored'));
    let lost = 0, restored = 0;
    const stop = watchGraphicsContext({device, canvas,
      onLost: () => { lost += 1; assert.equal(graphicsLost(device), true); },
      onRestored: () => { restored += 1; }});
    device.settleNativeLoss({reason});
    await microtasks();
    assert.deepEqual([lost, restored], [1, 0]);
    assert.deepEqual(engineEvents, []);
    assert.equal(device.contextLost, false, 'native observation does not mutate engine state');
    device.fire('devicerestorefailed'); device.fire('devicerestored');
    assert.deepEqual([lost, restored], [1, 0]);
    stop();
    assert.equal(device.count('devicelost'), 1, 'engine subscribers retain their ownership');
    assert.equal(device.count('devicerestorefailed'), 0);
  });
});

test('native promise and late engine callbacks cannot resurrect a disposed watcher', async () => {
  const device = gpuDevice(), canvas = canvasWithGpu(); let lost = 0;
  const stop = watchGraphicsContext({device, canvas, onLost: () => { lost += 1; }});
  stop(); stop();
  device.settleNativeLoss({reason: 'unknown'});
  device.fire('devicelost'); device.fire('devicerestorefailed');
  await microtasks();
  assert.equal(lost, 0);
  assert.equal(graphicsLost(device), false, 'a disposed observer cannot mutate a released session');
  assertReadListenersRemoved(device);
});

test('watchers detect a pre-existing engine loss on attachment', () => {
  const device = gpuDevice(); device.contextLost = true;
  let calls = 0;
  const stop = watchGraphicsContext({device, canvas: canvasWithGpu(), onLost: () => { calls += 1; }});
  assert.equal(calls, 1);
  device.contextLost = false;
  assert.equal(graphicsLost(device), true);
  stop();
});

test('loss watchers isolate devices and honor synchronous disposal during delivery', () => {
  const device = gpuDevice(), other = gpuDevice(), canvas = canvasWithGpu(), calls = [];
  let stopLater = () => {};
  const stopWorld = watchGraphicsContext({device, canvas,
    onLost: () => { calls.push('world'); stopLater(); }});
  stopLater = watchGraphicsContext({device, canvas, onLost: () => calls.push('disposed')});
  const stopOther = watchGraphicsContext({device: other, canvas, onLost: () => calls.push('other')});
  device.fire('devicelost');
  assert.deepEqual(calls, ['world']);
  assert.equal(graphicsLost(other), false);
  stopWorld(); stopOther();
  assertReadListenersRemoved(device); assertReadListenersRemoved(other);
});

test('WebGL lifecycle stays on cancellable DOM events and removes both listeners', () => {
  const device = { ...events(), isWebGPU: false }, canvas = canvasWithGpu(false);
  let lost = 0, restored = 0, prevented = 0;
  const stop = watchGraphicsContext({ device, canvas,
    onLost: () => { lost += 1; }, onRestored: () => { restored += 1; } });
  device.fire('devicelost');
  canvas.dispatch('webglcontextrestored');
  assert.deepEqual([lost, restored], [0, 0]);
  const event = { preventDefault() { prevented += 1; } };
  canvas.dispatch('webglcontextlost', event); canvas.dispatch('webglcontextlost', event);
  assert.equal(lost, 1);
  assert.equal(prevented, 2, 'native WebGL loss remains preventable for recovery');
  canvas.dispatch('webglcontextrestored'); canvas.dispatch('webglcontextrestored');
  canvas.dispatch('webglcontextlost', event);
  assert.deepEqual([lost, restored], [2, 1]);
  stop(); stop();
  canvas.dispatch('webglcontextrestored'); canvas.dispatch('webglcontextlost', event);
  assert.deepEqual([lost, restored], [2, 1]);
  assert.equal(canvas.count('webglcontextlost'), 0);
  assert.equal(canvas.count('webglcontextrestored'), 0);
  assert.equal(device.count('devicelost'), 0);
});

test('prepared device is injected once for the world and never into other canvases', async () => {
  const c = applicationContract(), canvas = canvasWithGpu(), other = canvasWithGpu();
  const prepared = await prepareGraphicsApplication({ pc: c.pc, canvas, requested: 'webgpu' });
  assert.equal(Object.isFrozen(prepared), true);
  assert.equal(prepared.receipt().requested, 'webgpu');
  assert.equal(prepared.receipt().actual, 'webgpu');
  assert.equal(prepared.receipt().isWebGPU, true);
  assert.equal(prepared.receipt().fallback, false);
  assert.equal(prepared.receipt().fallbackReason, null);
  const call = c.factoryCalls[0];
  assert.equal(call.canvas, canvas);
  assert.deepEqual(call.initialTypes, ['webgpu']);
  assert.equal(call.options.alpha, false);
  assert.equal(call.options.antialias, true);
  assert.equal(call.options.preserveDrawingBuffer, false);
  const otherOptions = { graphicsDevice: { unrelated: true }, marker: 'other' };
  new prepared.Application(other, otherOptions);
  assert.equal(c.constructions[0].options, otherOptions);
  assert.equal(prepared.receipt().consumed, false);
  const options = { mouse: {}, graphicsDevice: { cannotReplacePrepared: true } };
  new prepared.Application(canvas, options);
  assert.equal(c.constructions[1].options.graphicsDevice, c.device);
  assert.equal(c.constructions[1].options.mouse, options.mouse);
  assert.equal(options.graphicsDevice.cannotReplacePrepared, true, 'caller options stay unchanged');
  assert.equal(prepared.receipt().consumed, true);
  assert.equal(prepared.receipt().disposed, false);
  assert.throws(() => new prepared.Application(canvas), /consumed|disposed/i);
  prepared.disposeUnclaimed(); prepared.disposeUnclaimed();
  assert.equal(c.device.destroys, 0, 'the live Application owns a consumed device');
  assert.equal(c.constructions.length, 2);
  c.device.contextLost = true;
  assert.equal(prepared.receipt().contextLost, true);
});

test('factory options are fresh even when the engine appends its WebGL fallback', async () => {
  const c = applicationContract(), calls = [];
  c.pc.createGraphicsDevice = async (canvas, options) => {
    calls.push({ options, initial: [...options.deviceTypes] });
    options.deviceTypes.push('webgl2');
    return gpuDevice();
  };
  const first = await prepareGraphicsApplication({ pc: c.pc, canvas: canvasWithGpu(), requested: 'webgpu' });
  const second = await prepareGraphicsApplication({ pc: c.pc, canvas: canvasWithGpu(), requested: 'webgpu' });
  assert.notEqual(calls[0].options.deviceTypes, calls[1].options.deviceTypes);
  assert.deepEqual(calls.map(c => c.initial), [['webgpu'], ['webgpu']]);
  first.disposeUnclaimed(); second.disposeUnclaimed();
});

test('fallback receipts report the actual backend and distinguish missing API from engine refusal', async t => {
  for (const available of [false, true]) await t.test('navigator GPU ' + available, async () => {
    const c = applicationContract();
    Object.assign(c.device, { deviceType: 'webgl2', isWebGPU: false });
    const prepared = await prepareGraphicsApplication({ pc: c.pc, canvas: canvasWithGpu(available), requested: 'webgpu' });
    const receipt = prepared.receipt();
    assert.equal(receipt.requested, 'webgpu');
    assert.equal(receipt.actual, 'webgl2');
    assert.equal(receipt.isWebGPU, false);
    assert.equal(receipt.fallback, true);
    assert.equal(receipt.fallbackReason, available ? 'engine-fallback' : 'api-unavailable');
    receipt.consumed = true;
    assert.equal(prepared.receipt().consumed, false, 'the receipt cannot mutate ownership');
    prepared.disposeUnclaimed();
  });
  const c = applicationContract();
  Object.assign(c.device, { deviceType: 'webgl2', isWebGPU: false });
  const prepared = await prepareGraphicsApplication({ pc: c.pc, canvas: canvasWithGpu(false) });
  assert.deepEqual(c.factoryCalls[0].initialTypes, ['webgl2']);
  assert.equal(prepared.receipt().fallback, false);
  assert.equal(prepared.receipt().fallbackReason, null);
  prepared.disposeUnclaimed();
});

test('unclaimed disposal is exactly once and cannot later hand out a destroyed world device', async () => {
  const c = applicationContract(), canvas = canvasWithGpu();
  const prepared = await prepareGraphicsApplication({ pc: c.pc, canvas, requested: 'webgpu' });
  prepared.disposeUnclaimed(); prepared.disposeUnclaimed();
  assert.equal(c.device.destroys, 1);
  assert.equal(prepared.receipt().disposed, true);
  assert.equal(prepared.receipt().consumed, false);
  assert.throws(() => new prepared.Application(canvas), /consumed|disposed/i);
  assert.equal(c.constructions.length, 0);
  new prepared.Application(canvasWithGpu(), { marker: 'separate app' });
  assert.equal(c.constructions.length, 1, 'disposal concerns only the prepared canvas');
  assert.equal(c.device.destroys, 1);
});

test('world Application construction failure preserves its error and disposes the owned device once', async () => {
  const c = applicationContract(), canvas = canvasWithGpu(), failure = new Error('Application initialization failed');
  let attempts = 0;
  c.pc.Application = class { constructor() { attempts += 1; throw failure; } };
  const prepared = await prepareGraphicsApplication({ pc: c.pc, canvas, requested: 'webgpu' });
  assert.throws(() => new prepared.Application(canvas), error => error === failure);
  assert.equal(c.device.destroys, 1);
  assert.equal(prepared.receipt().disposed, true);
  prepared.disposeUnclaimed();
  assert.throws(() => new prepared.Application(canvas), /consumed|disposed/i);
  assert.equal(c.device.destroys, 1);
  assert.equal(attempts, 1);
});

test('invalid engine or request fails before allocating a device; factory errors keep their identity', async t => {
  for (const invalid of ['version', 'factory', 'Application', 'canvas', 'request']) await t.test(invalid, async () => {
    const c = applicationContract(), args = { pc: c.pc, canvas: canvasWithGpu(), requested: 'webgpu' };
    if (invalid === 'version') c.pc.version = '2.24.2';
    if (invalid === 'factory') c.pc.createGraphicsDevice = undefined;
    if (invalid === 'Application') c.pc.Application = undefined;
    if (invalid === 'canvas') args.canvas = null;
    if (invalid === 'request') args.requested = 'webgl';
    await assert.rejects(prepareGraphicsApplication(args), /contract/i);
    assert.equal(c.factoryCalls.length, 0);
  });
  const c = applicationContract(), failure = new Error('adapter initialization rejected');
  c.pc.createGraphicsDevice = async () => { throw failure; };
  await assert.rejects(prepareGraphicsApplication({ pc: c.pc, canvas: canvasWithGpu(), requested: 'webgpu' }), error => error === failure);
});

test('unexpected or mislabeled backends are destroyed before application ownership', async t => {
  const cases = [
    { requested: 'webgpu', actual: 'webgl', isWebGPU: false },
    { requested: 'webgpu', actual: 'webgpu', isWebGPU: false },
    { requested: 'webgpu', actual: 'webgl2', isWebGPU: true },
    { requested: 'webgl2', actual: 'webgpu', isWebGPU: true }
  ];
  for (const value of cases) await t.test(JSON.stringify(value), async () => {
    const c = applicationContract();
    Object.assign(c.device, { deviceType: value.actual, isWebGPU: value.isWebGPU });
    await assert.rejects(prepareGraphicsApplication({ pc: c.pc, canvas: canvasWithGpu(), requested: value.requested }), /backend/i);
    assert.equal(c.device.destroys, 1);
    assert.equal(c.constructions.length, 0);
  });
});


test('native loss during a portrait retains resources until map settlement and keeps rendering stopped', async () => {
  const f = portraitFixture(), app = renderApplication({device: f.args.device});
  const release = claimPortrait(app), pending = observe(readWebgpuPortrait(f.args));
  f.args.device.settleNativeLoss({reason: 'unknown'});
  await microtasks();
  assert.equal(graphicsLost(f.args.device), true);
  assert.equal(pending.state.settled, false);
  assert.equal(portraitBusy(app), true);
  f.assertResourcesOwnedByCaller();
  app.tick(current => { current.autoRender = true; current.renderNextFrame = true; });
  assert.equal(app.renders, 0);
  f.map.resolve(f.args.data);
  await assert.rejects(pending.result, /device changed/i);
  f.assertResourcesOwnedByCaller();
  f.args.target.destroy(); f.args.color.destroy(); release();
  assert.deepEqual([app.autoRender, app.renderNextFrame], [false, false]);
  assert.equal(portraitBusy(app), false);
  assert.equal(claimPortrait(app), null, 'a lost session cannot start another portrait');
  assertReadListenersRemoved(f.args.device);
});

test('late loss after a completed standalone portrait cannot alter its released owner', async () => {
  const f = portraitFixture(), pending = readWebgpuPortrait(f.args);
  f.map.resolve(f.args.data); await pending;
  f.args.device.settleNativeLoss({reason: 'unknown'}); await microtasks();
  assert.equal(graphicsLost(f.args.device), false, 'the completed read removed its native observer');
  assertReadListenersRemoved(f.args.device);
});

test('factory observes the allocation-to-Application gap and refuses a lost prepared device', async () => {
  const c = applicationContract(), canvas = canvasWithGpu();
  const prepared = await prepareGraphicsApplication({pc: c.pc, canvas, requested: 'webgpu'});
  assert.equal(prepared.receipt().restartRequired, false);
  c.device.settleNativeLoss({reason: 'unknown'}); await microtasks();
  assert.equal(prepared.receipt().contextLost, true);
  assert.equal(prepared.receipt().restartRequired, true);
  c.device.contextLost = false; c.device.fire('devicerestored');
  assert.equal(prepared.receipt().restartRequired, true);
  assert.throws(() => new prepared.Application(canvas), /lost before Application/i);
  assert.equal(c.constructions.length, 0);
  assert.equal(c.device.destroys, 1);
  assert.equal(prepared.receipt().disposed, true);
  assertReadListenersRemoved(c.device);
});

test('prepared loss observation belongs to the consumed world Application lifetime', async () => {
  const c = applicationContract(), canvas = canvasWithGpu();
  const prepared = await prepareGraphicsApplication({pc: c.pc, canvas, requested: 'webgpu'});
  const app = new prepared.Application(canvas);
  assert.equal(c.device.count('devicelost'), 1);
  app.destroy(); await microtasks();
  assert.equal(prepared.receipt().consumed, true);
  assert.equal(prepared.receipt().disposed, true);
  assert.equal(prepared.receipt().restartRequired, false, 'intentional app disposal is not a live failure');
  assert.equal(c.device.destroys, 1);
  assertReadListenersRemoved(c.device);
  prepared.disposeUnclaimed();
  assert.equal(c.device.destroys, 1);
});

test('unclaimed disposal removes native observation before destroying its device', async () => {
  const c = applicationContract(), canvas = canvasWithGpu();
  const prepared = await prepareGraphicsApplication({pc: c.pc, canvas, requested: 'webgpu'});
  prepared.disposeUnclaimed(); await microtasks();
  assertReadListenersRemoved(c.device);
  assert.equal(prepared.receipt().restartRequired, false);
  assert.equal(prepared.receipt().disposed, true);
});

test('Application construction errors keep their identity even if device cleanup also fails', async () => {
  const c = applicationContract(), canvas = canvasWithGpu();
  const original = new Error('Application initialization failed');
  c.pc.Application = class { constructor() { throw original; } };
  c.device.destroy = () => { throw new Error('secondary cleanup failure'); };
  const prepared = await prepareGraphicsApplication({pc: c.pc, canvas, requested: 'webgpu'});
  assert.throws(() => new prepared.Application(canvas), error => error === original);
  assert.equal(prepared.receipt().disposed, true);
  assertReadListenersRemoved(c.device);
});

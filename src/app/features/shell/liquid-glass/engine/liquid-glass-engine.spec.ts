import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LiquidGlassCore, type LensFactory, type LensHandle } from './liquid-glass-core';
import { FrameSampler, selectTier, MAX_GL_SURFACES, type GlassCapabilities } from './glass-quality.utils';
import { mapProfileToLensParams } from './lens-params.utils';
import { findOwnershipConflicts, MOTION_OWNERSHIP } from './motion-ownership.utils';

const CAPS: GlassCapabilities = {
  webgl: true, webgl2: true, backdropFilter: true, reducedMotion: false, reducedTransparency: false,
  deviceMemoryGb: 8, hardwareConcurrency: 8, saveData: false
};
const flush = () => new Promise<void>(r => setTimeout(r, 0));

function harness() {
  const live = new Set<number>();
  let n = 0;
  const factory: LensFactory = async () => {
    const id = ++n;
    live.add(id);
    const h: LensHandle = { destroy: () => { live.delete(id); } };
    return h;
  };
  const core = new LiquidGlassCore(factory, fn => queueMicrotask(fn));
  return { core, live };
}

describe('Phase 4 LiquidGlassCore', () => {
  it('registers, caps GL surfaces at 3 and drops lowest priority first', async () => {
    const { core, live } = harness();
    ['a', 'b', 'c', 'd'].forEach((id, i) => core.registerSurface(id, `#${id}`, 'glass-floating', { priority: 10 + i }));
    await flush(); await flush();
    assert.equal(live.size, MAX_GL_SURFACES[3]);
    assert.deepEqual(core.activeIds().sort(), ['b', 'c', 'd']);
    core.registerSurface('modal', '#m', 'glass-modal', { priority: 100 });
    await flush(); await flush();
    assert.ok(core.activeIds().includes('modal'));
    assert.equal(live.size, 3);
  });

  it('never creates lenses for business-critical surfaces or at tier <= 1', async () => {
    const { core, live } = harness();
    core.registerSurface('grid', '#g', 'glass-standard', { businessCritical: true });
    await flush(); await flush();
    assert.equal(live.size, 0);
    core.registerSurface('w', '#w', 'glass-standard');
    await flush(); await flush();
    assert.equal(live.size, 1);
    core.setQualityTier(1);
    await flush(); await flush();
    assert.equal(live.size, 0);
  });

  it('tier 2 allows a single lens; pause/resume and context loss tear down', async () => {
    const { core, live } = harness();
    core.registerSurface('a', '#a', 'glass-floating', { priority: 20 });
    core.registerSurface('b', '#b', 'glass-floating', { priority: 10 });
    core.setQualityTier(2);
    await flush(); await flush();
    assert.deepEqual(core.activeIds(), ['a']);
    core.pause();
    await flush(); await flush();
    assert.equal(live.size, 0);
    core.resume();
    await flush(); await flush();
    assert.equal(live.size, 1);
    core.handleContextLost();
    await flush(); await flush();
    assert.equal(core.getTier(), 1);
    assert.equal(live.size, 0);
  });

  it('leak test: 200 create/destroy cycles return GPU handles to baseline', async () => {
    const { core, live } = harness();
    for (let i = 0; i < 200; i++) {
      core.registerSurface('s' + i, '#s', 'glass-floating');
      await flush(); await flush();
      core.unregisterSurface('s' + i);
    }
    await flush();
    assert.equal(live.size, 0);
    const c = core.counters();
    assert.equal(c.live, 0);
    assert.equal(c.surfaces, 0);
    assert.equal(c.created, c.destroyed);
  });

  it('destroys a lens that finishes creating after its surface was unregistered', async () => {
    const live = new Set<number>();
    let n = 0;
    const slow: LensFactory = async () => {
      const id = ++n; live.add(id);
      await new Promise(r => setTimeout(r, 5));
      return { destroy: () => live.delete(id) };
    };
    const core = new LiquidGlassCore(slow);
    core.registerSurface('x', '#x', 'glass-floating');
    await flush();
    core.unregisterSurface('x');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(live.size, 0);
    assert.equal(core.counters().live, 0);
    core.dispose();
  });

  it('survives factory failure (WebGL off → no lenses, no throw)', async () => {
    const core = new LiquidGlassCore(async () => { throw new Error('no gl'); });
    core.registerSurface('a', '#a', 'glass-standard');
    await flush(); await flush();
    assert.equal(core.activeIds().length, 0);
  });
});

describe('Phase 4 tiers, sampler, mapping, motion matrix', () => {
  it('selects tiers from capabilities and user mode', () => {
    assert.equal(selectTier(CAPS, 'auto'), 3);
    assert.equal(selectTier(CAPS, 'reduced'), 2);
    assert.equal(selectTier(CAPS, 'off'), 0);
    assert.equal(selectTier({ ...CAPS, reducedTransparency: true }, 'full'), 0);
    assert.equal(selectTier({ ...CAPS, webgl: false, webgl2: false }, 'full'), 1);
    assert.equal(selectTier({ ...CAPS, webgl: false, backdropFilter: false }, 'auto'), 0);
    assert.equal(selectTier({ ...CAPS, deviceMemoryGb: 2 }, 'auto'), 1);
    assert.equal(selectTier({ ...CAPS, hardwareConcurrency: 4 }, 'auto'), 2);
  });

  it('downgrades after 2 bad windows and upgrades only after cooldown + 5 good windows', () => {
    const s = new FrameSampler(3);
    let t = 0;
    const run = (ms: number, frames: number) => { let r = null; for (let i = 0; i < frames; i++) { t += ms; r = s.push(ms, t) ?? r; } return r; };
    assert.equal(run(40, 60), null);
    assert.equal(run(40, 60), 2);
    assert.equal(run(10, 60 * 5), null, 'cooldown (30s) not elapsed yet');
    t += 31_000;
    assert.equal(run(10, 60 * 5), 3);
    s.setCeiling(1, t);
    assert.equal(s.tier, 1);
    t += 60_000;
    run(10, 60 * 10);
    assert.equal(s.tier, 1, 'never exceeds ceiling');
  });

  it('maps profiles within liquid-gl ranges and disables specular on reduced motion / lower tiers', () => {
    const p = mapProfileToLensParams('glass-modal', 3, 1, false);
    assert.ok(p.frost <= 18 && p.refraction > 0 && p.refraction <= 1 && p.specular);
    assert.equal(mapProfileToLensParams('glass-modal', 3, 1, true).specular, false);
    assert.equal(mapProfileToLensParams('glass-modal', 2, 1, false).specular, false);
    assert.equal(mapProfileToLensParams('glass-modal', 3, 0, false).refraction, 0);
    assert.ok(mapProfileToLensParams('glass-modal', 2, 1, false).resolution < p.resolution);
  });

  it('motion ownership matrix has no conflicts', () => {
    assert.deepEqual(findOwnershipConflicts(), []);
    assert.deepEqual(findOwnershipConflicts([...MOTION_OWNERSHIP, { ...MOTION_OWNERSHIP[0], owner: 'motion' }]), [
      `${MOTION_OWNERSHIP[0].element}|${MOTION_OWNERSHIP[0].property}`
    ]);
  });
});

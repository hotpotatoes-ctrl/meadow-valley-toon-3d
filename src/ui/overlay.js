import { ZONES } from '../data/zones.js';

/**
 * Minimal, serene map-viewer HUD:
 *  - Linear 5-Zone stepper (01 Meadow -> 05 Sky Arena) + Free Orbit toggle
 *  - Compact Tune drawer: Mood Palette, Wind, Smoothness, Shadow Depth, Sun Angle, and Quality tier (Lite / Balanced / Crisp)
 */
export function setupOverlay(world) {
  const qs = (id) => document.getElementById(id);

  const modeZonesBtn = qs('mode-zones');
  const modeFreeBtn = qs('mode-free');
  const zonesDock = qs('zones-dock');
  const zoneSteps = qs('zone-steps');
  const hintLine = qs('hint-line');
  const toggleTweaksBtn = qs('toggle-tweaks');
  const closeTweaksBtn = qs('close-tweaks');
  const tweaksDrawer = qs('tweaks-drawer');

  let currentMode = 'zones';

  const stepBtns = ZONES.map((z, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'trail-step-btn';
    b.addEventListener('click', () => world.goToZone(i));
    zoneSteps.appendChild(b);
    return b;
  });

  const syncZoneActive = (idx) => {
    stepBtns.forEach((b, i) => {
      const active = i === idx;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-current', active ? 'step' : 'false');
      b.textContent = active ? ZONES[i].label : `0${i + 1}`;
    });
  };
  syncZoneActive(0);

  qs('zone-prev').addEventListener('click', () => world.prevZone());
  qs('zone-next').addEventListener('click', () => world.nextZone());

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || currentMode !== 'zones') return;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') world.nextZone();
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') world.prevZone();
  });

  const setUiMode = (mode) => {
    currentMode = mode;
    modeZonesBtn.classList.toggle('is-active', mode === 'zones');
    modeZonesBtn.setAttribute('aria-pressed', String(mode === 'zones'));
    modeFreeBtn.classList.toggle('is-active', mode === 'free');
    modeFreeBtn.setAttribute('aria-pressed', String(mode === 'free'));
    zonesDock.hidden = mode !== 'zones';
    hintLine.textContent =
      mode === 'zones'
        ? 'Scroll or press ← → to glide between all 5 map zones · Drag to peek around'
        : 'Drag to orbit 360° · Scroll to zoom freely across the valley';
    world.setMode(mode);
  };

  modeZonesBtn.addEventListener('click', () => setUiMode('zones'));
  modeFreeBtn.addEventListener('click', () => setUiMode('free'));

  const setDrawerOpen = (open) => {
    tweaksDrawer.hidden = !open;
    toggleTweaksBtn.setAttribute('aria-expanded', String(open));
  };
  toggleTweaksBtn.addEventListener('click', () => setDrawerOpen(tweaksDrawer.hidden));
  closeTweaksBtn.addEventListener('click', () => setDrawerOpen(false));

  qs('palette-buttons').querySelectorAll('[data-palette]').forEach((btn) => {
    btn.addEventListener('click', () => {
      qs('palette-buttons').querySelectorAll('[data-palette]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      world.setPalette(btn.dataset.palette);
    });
  });

  const qualityBtns = qs('quality-buttons').querySelectorAll('[data-quality]');
  const syncQualityActive = (tier) => {
    qualityBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.quality === tier));
  };
  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      world.setQuality(btn.dataset.quality);
      syncQualityActive(btn.dataset.quality);
    });
  });

  const bindSlider = (id, outId, format, onChange) => {
    const input = qs(id);
    const out = qs(outId);
    input.addEventListener('input', () => {
      const val = parseFloat(input.value);
      out.textContent = format(val);
      onChange(val);
    });
  };

  bindSlider('ctrl-wind', 'out-wind', (v) => v.toFixed(2), (v) => (world.sharedUniforms.uWindStrength.value = v));
  bindSlider('ctrl-smooth', 'out-smooth', (v) => v.toFixed(2), (v) => (world.sharedUniforms.uSmoothness.value = v));
  bindSlider('ctrl-shadow', 'out-shadow', (v) => v.toFixed(2), (v) => (world.sharedUniforms.uShadowDepth.value = v));
  bindSlider('ctrl-sun', 'out-sun', (v) => `${Math.round(v)}°`, (v) => world.setSunElevation(v));

  return {
    onZoneChange: syncZoneActive,
    onQualityChange: syncQualityActive,
  };
}

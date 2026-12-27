import './style.css';
import { createMeadowWorld } from './scene/worldScene.js';
import { setupOverlay } from './ui/overlay.js';

const canvas = document.getElementById('scene-canvas');
let overlayApi = null;

const world = createMeadowWorld(canvas, {
  onZoneChange: (idx, zone) => overlayApi?.onZoneChange(idx, zone),
  onQualityChange: (tier) => overlayApi?.onQualityChange(tier),
});

overlayApi = setupOverlay(world);
window.__meadowWorld = world;

# Meadow Valley — Procedural Anime Toon 3D Map

An expansive, low-end-optimized procedural anime-toon 3D meadow environment built with Three.js and Vite.

## Quick Start

```bash
npm install
npm run dev
```

Open the printed local URL (default `http://localhost:5173`).

## Production Build & Static Preview

```bash
npm run build
npm run preview
```

## Controls

- **Zones (`01`–`05`)**: Click zone buttons, scroll wheel, or press `←` / `→` (`A` / `D`) to glide smoothly between:
  1. `01 Meadow` — Sunlit clearing, broadleaf framing trees, signpost & bench
  2. `02 Lagoon & Falls` — Caustic river, animated waterfall, pond islets, bridge, stepping stones & pier
  3. `03 Windmill Ridge` — Spinning windmill, terracotta cottage, stone well, hay bales & fences
  4. `04 Cypress Shrine` — Tall cypress grove, vermilion torii gate, shrine altar & stone lanterns
  5. `05 Sky Arena` — Flat eastern stone-ring plaza, mossy ruin arches & fluttering pennants
- **Free Orbit**: Drag to orbit 360°, scroll to zoom freely.
- **Tune Panel**: Switch **Performance Quality** (`Lite` / `Balanced` / `Crisp`), **Mood Palette**, **Wind Breeze**, **Softness / Smoothness**, **Teal Shadow Depth**, and **Sun Angle**.

## Project Layout

```text
index.html
package.json
vite.config.js
src/
  main.js
  style.css
  data/
    palettes.js       # Ghibli Noon, Golden Hour, Spring Pastel, Twilight Mist
    zones.js          # 5 scenic zone viewpoints
  core/
    noise.js          # Deterministic PRNG & smooth 2D/3D noise
    shadowSetup.js    # Shared shader uniforms & GLSL helpers
    terrainField.js   # Analytical 192x192 height, stream, islets, bluff & paths
    textures.js       # Low-VRAM mipmapped procedural painted texture library
  assets/
    sky.js            # Cerulean sky dome & dual-layer drifting clouds
    terrain.js        # Painterly meadow ground with rock-slope & dirt brushwork
    water.js          # Anti-aliased Voronoi caustic river with sparkles & foam
    waterfall.js      # Animated waterfall sheet & instanced splash mist
    foliage.js        # Hybrid volumetric broad & cypress trees
    bushes.js         # Smooth volumetric painterly bushes
    rocks.js          # Rounded mossy boulders (detail=4)
    grassAndFlowers.js# Instanced 4-seg grass & 5-petal wildflowers + quality hook
    landmarks.js      # Windmill, cottage, torii, ruins, bridge, pier, instanced props
    horizon.js        # 3 distant mountain rings, treeline belt, cloud banks & birds
    particles.js      # Floating pollen & petal motes
  scene/
    worldScene.js     # Full valley scene assembly, camera rig & quality tiers
  ui/
    overlay.js        # Minimal 5-zone stepper & Tune drawer
```

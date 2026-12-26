# Ski Resort Explorer

An interactive 3D WebGPU / WebGL2 ski resort simulator built on real-world elevation data (DEM) and OpenStreetMap trail & lift networks — compiled into a single self-contained HTML page with zero runtime dependencies.

**Live Demo:** https://liu-kai-1991.github.io/world-ski-resorts/  
**Revelstoke Direct:** https://liu-kai-1991.github.io/world-ski-resorts/revelstoke

[![Revelstoke Mountain Resort 3D Overhead View](assets/screenshots/revelstoke-overview.jpg)](https://liu-kai-1991.github.io/world-ski-resorts/revelstoke)

---

## Screenshots

| World Atlas Home (`/`) | 3D Overhead Mountain View (`Z`) |
| :---: | :---: |
| ![World Map Home](assets/screenshots/world-map.jpg) | ![Revelstoke 3D Overhead View](assets/screenshots/revelstoke-overview.jpg) |
| **PSIA Carving & Live Minimap** | **Bootpack / Walk Mode (`B`) & Trail Signage** |
| ![PSIA Skiing on Revelstoke](assets/screenshots/psia-skiing.jpg) | ![Bootpack Walk Mode with Trail Intersection Sign](assets/screenshots/bootpack-walk.jpg) |

---

## Features

- **Interactive World Atlas Home (`/`)**: Offline global map with real country boundaries; pick a resort pin to drop straight into the mountain.
- **Revelstoke Mountain Resort (`/revelstoke`)**:
  - Real Mt. Mackenzie elevation grid (AWS Terrarium DEM) and 49 km outer Monashee/Selkirk mountain horizon.
  - **114 real OpenStreetMap ski trails** (Green, Blue, Black, Double Black) and **5 moving lift lines** (Revelation Gondola Lower/Upper, The Stoke, The Ripper, Stellar) with rideable bottom stations and base village hotels.
  - **Live 3D Overhead Zoom-Out (`Z`)**: Pull back over the real terrain clipmap with all 114 trails, 5 lifts, your live location beacon, and 5 lift-top drop-in points (`Sub Peak`, `The Stoke Top`, `The Ripper Top`, `Mackenzie Outpost`, `Revelation Lodge`).
  - **Live Trail Intersection Signage & North-Up Trail Map (`Tab`)**: Dynamic ski-resort sign overlays at trail junctions, plus a live minimap and full-screen topographic trail map with elevation profile.
- **PSIA-Style Skier & Bootpack / Walk Mode (`B`)**:
  - Upright athletic PSIA stance with crisp pole plants before turns (skis or snowboard selectable in Settings).
  - Press **`B`** to unclip your skis, hoist them diagonally onto your shoulder, and hike uphill into bowls (Sub Peak, North Bowl, South Bowl) before clicking back in to ski down.
- **100% Procedural Graphics & Audio**: Real-time snow, spruce forests, dynamic lighting/weather, ski tracks, powder spray, and synthesized alpine wind/carving audio.

---

## Controls

| Key / Action | Effect |
| --- | --- |
| `A` / `D` or `←` / `→` | Carve / steer (turn in Bootpack mode) |
| `W` / `↑` | Hike uphill in Bootpack mode (or fore pressure when skiing) |
| `S` / `↓` | Edge bite / aft pressure (or step back in Bootpack mode) |
| `Space` | Hold to load, release to jump |
| `B` | Toggle **Bootpack / Walk Mode** (remove skis & carry uphill) |
| `Z` | Toggle **3D Overhead Mountain View** & lift-top drop-in selector |
| `E` | Board a lift at any lift bottom station (press again to skip to top) |
| `Tab` | Open full-screen North-Up Trail Map & elevation profile |
| `V` / `Shift+V` | Cycle camera views (Chase, First person, Ski tips, Low, Overhead, etc.) |
| `M` / `F` | Mute audio / Toggle full screen |
| `Esc` | Pause menu (Photo mode, Views, Settings, Skis/Snowboard) |

---

## Local Development

Requires **Node.js 18+**. No `npm install` needed.

```bash
# Fast unminified build + local server on http://localhost:8080/
npm start

# Production minified build (outputs dist/index.html)
npm run build
```

Open `http://localhost:8080/` for the World Map or `http://localhost:8080/revelstoke` to jump straight to Revelstoke.

---

## Project Structure

```text
├── .github/workflows/pages.yml   # GitHub Actions build & GitHub Pages deploy
├── assets/fonts/                 # Bundled Latin fonts (Jost, Cormorant Garamond)
├── build.js                      # Bundles src/*.js + template.html -> dist/index.html
├── template.html                 # App shell, HUD, and Swiss Alpine UI styles
├── src/
│   ├── 02b_revelstoke_data.js    # Embedded Revelstoke DEM, 114 trails, 5 lifts
│   ├── 02c_world_borders.js      # Embedded Natural Earth country boundaries
│   ├── 03_course.js              # Terrain elevation & treeline density
│   ├── 04_terrain.js             # Clipmap snow & forest shaders
│   ├── 07_game.js                # Skiing & bootpack physics, camera, pose
│   ├── 08_skier.js               # Procedural PSIA skier rig & ski-carry animation
│   ├── 14d_resort.js             # Moving lifts, rideable stations, village, 3D zoom-out
│   ├── 95_trailmap.js            # North-Up trail map & minimap
│   ├── 96_trailsign.js           # Live trail intersection HUD signs
│   ├── 97_worldmap.js            # World Map home page & subpath routing
│   └── ...                       # WebGPU/WebGL2 renderer, sky, trees, snow, audio
└── tools/
    ├── serve.js                  # Local static dev server with /revelstoke SPA routing
    └── build-revelstoke-data.py  # Offline script to rebuild Revelstoke DEM/OSM data
```

---

## Credits & License

Built on top of the procedural WebGPU/WebGL2 ski engine from [huiskylabs/cold-smoke](https://github.com/huiskylabs/cold-smoke).  
Terrain elevation derived from AWS Terrain Tiles (Terrarium DEM); trail and lift geometry from OpenStreetMap contributors.  
Licensed under the [MIT License](LICENSE).

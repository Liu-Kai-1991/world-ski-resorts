// ---------------------------------------------------------------- Revelstoke Resort 3D Lift Lines, Lodges & Base Village Hotels
// Built strictly from real REVELSTOKE.lifts and REVELSTOKE.landmarks GPS coordinates, grounded on Course.height(x, z, 0.5).
// Single lightweight procedural mesh (steel towers, dual cables, gondola cabins, chairlift carriers, lift terminals,
// The Sutton Place Hotel complex at Village Base, Revelation Lodge, and Mackenzie Outpost).
const ResortProps = (() => {
  const R = { ready: false, pipes: [], zoomOut: false, stats: { towers: 0, cabins: 0, buildings: 0, tris: 0 } };
  let _gfx = null, _pipe = null, _vb = null, _ib = null, _count = 0, _builtSeed = -1;
  let _cabVB = null, _cabIB = null, _cabV = null, _cabCount = 0, _carriers = [];
  let _ovPipe = null, _ovVB = null, _ovIB = null, _ovCount = 0;
  let _pinVB = null, _pinIB = null, _pinV = null, _pinCount = 0;

  function buildMesh() {
    if (typeof REVELSTOKE === 'undefined' || typeof Course === 'undefined' || !Course.resort) return null;
    const V = [], I = [];
    let nv = 0;

    function pushVert(x, y, z, nx, ny, nz, r, g, b) {
      V.push(x, y, z, nx, ny, nz, r, g, b);
      return nv++;
    }
    function addQuad(a, b, c, d, r, g, bl) {
      // outward normal
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
      const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const i0 = pushVert(a[0], a[1], a[2], nx, ny, nz, r, g, bl);
      const i1 = pushVert(b[0], b[1], b[2], nx, ny, nz, r, g, bl);
      const i2 = pushVert(c[0], c[1], c[2], nx, ny, nz, r, g, bl);
      const i3 = pushVert(d[0], d[1], d[2], nx, ny, nz, r, g, bl);
      I.push(i0, i1, i2, i0, i2, i3);
    }
    function addBox(cx, cy, cz, sx, sy, sz, yaw, col) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const pt = (lx, ly, lz) => [cx + lx * c - lz * s, cy + ly, cz + lx * s + lz * c];
      const p000 = pt(-hx, -hy, -hz), p100 = pt(hx, -hy, -hz), p110 = pt(hx, hy, -hz), p010 = pt(-hx, hy, -hz);
      const p001 = pt(-hx, -hy, hz), p101 = pt(hx, -hy, hz), p111 = pt(hx, hy, hz), p011 = pt(-hx, hy, hz);
      const [r, g, b] = col;
      addQuad(p001, p101, p111, p011, r, g, b); // +z
      addQuad(p100, p000, p010, p110, r, g, b); // -z
      addQuad(p101, p100, p110, p111, r, g, b); // +x
      addQuad(p000, p001, p011, p010, r, g, b); // -x
      addQuad(p011, p111, p110, p010, Math.min(1, r * 1.08), Math.min(1, g * 1.08), Math.min(1, b * 1.08)); // +y
      addQuad(p000, p100, p101, p001, r * 0.6, g * 0.6, b * 0.6); // -y
    }
    function addBeam(p0, p1, rad, col) {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz); if (len < 0.05) return;
      const fx = dx / len, fy = dy / len, fz = dz / len;
      let ux = 0, uy = 1, uz = 0;
      if (Math.abs(fy) > 0.92) { ux = 1; uy = 0; uz = 0; }
      let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux;
      const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
      ux = ry * fz - rz * fy; uy = rz * fx - rx * fz; uz = rx * fy - ry * fx;
      const off = (s, t) => [p0[0] + rx * s + ux * t, p0[1] + ry * s + uy * t, p0[2] + rz * s + uz * t];
      const end = q => [q[0] + dx, q[1] + dy, q[2] + dz];
      const a0 = off(-rad, -rad), a1 = off(rad, -rad), a2 = off(rad, rad), a3 = off(-rad, rad);
      const b0 = end(a0), b1 = end(a1), b2 = end(a2), b3 = end(a3);
      const [r, g, b] = col;
      addQuad(a0, a1, b1, b0, r, g, b);
      addQuad(a1, a2, b2, b1, r, g, b);
      addQuad(a2, a3, b3, b2, r, g, b);
      addQuad(a3, a0, b0, b3, r, g, b);
    }

    // Alpine hotel / lodge with pitched dark roof & glowing warm amber windows
    function addChalet(x, z, w, d, h, roofH, yaw, wallCol, roofCol, winRows) {
      const y0 = Course.height(x, z, 0.5) - 2.5; // embedded foundation so steep terrain never shows gaps
      const yTop = y0 + h + 2.5;
      addBox(x, (y0 + yTop) * 0.5, z, w, h + 2.5, d, yaw, wallCol);

      // Pitched gable roof
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * c - lz * s, ly, z + lx * s + lz * c];
      const hw = w * 0.5 + 0.8, hd = d * 0.5 + 0.8;
      const fl = pt(-hw, yTop, -hd), fr = pt(hw, yTop, -hd), bl = pt(-hw, yTop, hd), br = pt(hw, yTop, hd);
      const rl = pt(-hw, yTop + roofH, 0), rr = pt(hw, yTop + roofH, 0);
      const [rr0, rg0, rb0] = roofCol;
      addQuad(fl, fr, rr, rl, rr0, rg0, rb0);
      addQuad(br, bl, rl, rr, rr0, rg0, rb0);
      // subtle snow cap ridge strip
      addBeam(rl, rr, 0.55, [0.92, 0.95, 0.99]);
      // warm glowing windows (encoded as high-red/amber color, shader boosts emissive!)
      const rows = winRows || 2, cols = Math.max(2, Math.floor(w / 5.5));
      for (let ry = 0; ry < rows; ry++) {
        const wy = y0 + 2.5 + 2.6 + ry * ((h - 3.6) / Math.max(1, rows));
        for (let cx = 0; cx < cols; cx++) {
          const lx = -w * 0.38 + (cols > 1 ? (w * 0.76) * (cx / (cols - 1)) : 0);
          for (const side of [-1, 1]) {
            const wp = pt(lx, wy, side * (d * 0.5 + 0.08));
            addBox(wp[0], wp[1], wp[2], 1.6, 1.35, 0.14, yaw, [1.9, 1.35, 0.65]);
          }
        }
      }
      R.stats.buildings++;
    }

    const STEEL = [0.43, 0.48, 0.54];
    const CABLE = [0.16, 0.18, 0.22];
    const GONDOLA_COL = [0.86, 0.16, 0.16];
    const CHAIR_COL = [0.14, 0.24, 0.42];
    const TERM_WALL = [0.22, 0.25, 0.30];
    const TERM_ROOF = [0.58, 0.14, 0.14];

    R.liftLines = [];
    let towers = 0, cabins = 0;
    // 1. All 5 Real Revelstoke Lift Lines (exact OSM GPS polylines!)
    for (const lf of REVELSTOKE.lifts) {
      const p = lf.p; if (!p || p.length < 4) continue;
      const isGondola = lf.k === 'gondola';
      const pts = [];
      for (let k = 0; k < p.length; k += 2) {
        const [x, z] = REVELSTOKE.llToXZ(p[k], p[k + 1]);
        const y = Course.height(x, z, 0.5);
        pts.push([x, y, z]);
      }
      // Ensure rideable lift line runs strictly BOTTOM -> TOP
      const rPts = pts[0][1] <= pts[pts.length - 1][1] ? pts.slice() : pts.slice().reverse();
      const rCum = [0];
      for (let i = 1; i < rPts.length; i++) rCum.push(rCum[i - 1] + Math.hypot(rPts[i][0] - rPts[i - 1][0], rPts[i][2] - rPts[i - 1][2]));
      const rLen = rCum[rCum.length - 1];
      if (rLen >= 40) {
        R.liftLines.push({
          name: lf.n || (isGondola ? 'Gondola' : 'Chairlift'),
          kind: lf.k,
          pts: rPts,
          cum: rCum,
          totalLen: rLen,
          bot: rPts[0],
          top: rPts[rPts.length - 1],
          botElev: Math.round(REVELSTOKE.elevAtXZ(rPts[0][0], rPts[0][2])),
          topElev: Math.round(REVELSTOKE.elevAtXZ(rPts[rPts.length - 1][0], rPts[rPts.length - 1][2])),
        });
      }
      // Compute cumulative distance along lift
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
      }
      const totalLen = cum[cum.length - 1];
      if (totalLen < 40) continue;

      const sample = dist => {
        const d = Math.max(0, Math.min(totalLen, dist));
        let i = 0; while (i < cum.length - 2 && cum[i + 1] < d) i++;
        const seg = Math.max(1e-4, cum[i + 1] - cum[i]), t = (d - cum[i]) / seg;
        const a = pts[i], b = pts[i + 1];
        const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
        const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
        return { x, y: Course.height(x, z, 0.5), z, tx: dx / l, tz: dz / l, rx: -dz / l, rz: dx / l };
      };

      const towerH = isGondola ? 13.5 : 10.5;
      const armW = isGondola ? 3.4 : 2.7;
      const step = isGondola ? 115 : 95;
      const stations = [];

      // Towers spaced evenly from start to end
      for (let d = 0; d <= totalLen + 1; d += step) {
        const st = sample(Math.min(d, totalLen));
        const top = [st.x, st.y + towerH, st.z];
        stations.push({ ...st, top });
        // Pylon shaft (embedded 2m into ground)
        addBeam([st.x, st.y - 2.0, st.z], top, isGondola ? 0.58 : 0.44, STEEL);
        // Cross-arm T-bar
        const aL = [st.x - st.rx * armW, top[1], st.z - st.rz * armW];
        const aR = [st.x + st.rx * armW, top[1], st.z + st.rz * armW];
        addBeam(aL, aR, 0.34, STEEL);
        // Diagonal braces
        addBeam([st.x, top[1] - 2.4, st.z], aL, 0.16, STEEL);
        addBeam([st.x, top[1] - 2.4, st.z], aR, 0.16, STEEL);
        towers++;
      }

      // Dual haul cables between towers (carriers are now animated continuously in a dynamic buffer!)
      for (let i = 0; i < stations.length - 1; i++) {
        const A = stations[i], B = stations[i + 1];
        for (const side of [-1, 1]) {
          const p0 = [A.x + A.rx * armW * side, A.top[1] - 0.15, A.z + A.rz * armW * side];
          const p1 = [B.x + B.rx * armW * side, B.top[1] - 0.15, B.z + B.rz * armW * side];
          addBeam(p0, p1, 0.11, CABLE);
        }
      }
      // Register moving carriers along the real bottom->top lift line
      const rideL = R.liftLines[R.liftLines.length - 1];
      if (rideL) {
        const spacing = isGondola ? 95 : 70;
        const nSide = Math.max(2, Math.floor(rideL.totalLen / spacing));
        for (const side of [-1, 1]) {
          for (let k = 0; k < nSide; k++) {
            _carriers.push({ lift: rideL, armW, towerH, isGondola, side, phase: k / nSide });
            cabins++;
          }
        }
      }

      // Lift top & bottom terminals
      for (const end of [stations[0], stations[stations.length - 1]]) {
        const yaw = Math.atan2(end.tx, end.tz);
        addBox(end.x, end.y + 3.0, end.z, 9.5, 6.5, 13.0, yaw, TERM_WALL);
        addBox(end.x, end.y + 6.8, end.z, 10.6, 1.4, 14.2, yaw, TERM_ROOF);
      }
    }

    // 2. Base Village Hotels (The Sutton Place Hotel complex & Village Plaza at 526 m!)
    const lmVillage = REVELSTOKE.landmarks.find(l => l.id === 'village');
    if (lmVillage) {
      const [vx, vz] = REVELSTOKE.llToXZ(lmVillage.lat, lmVillage.lon);
      // Main Sutton Place Hotel North & South wings (framing the base gondola plaza)
      addChalet(vx + 28, vz - 18, 44, 18, 17, 6.5, 0.15, [0.54, 0.48, 0.42], [0.18, 0.22, 0.28], 4);
      addChalet(vx - 30, vz - 24, 38, 16, 15, 6.0, -0.25, [0.50, 0.44, 0.38], [0.20, 0.23, 0.29], 4);
      addChalet(vx + 10, vz - 52, 32, 16, 14, 5.5, 1.35, [0.48, 0.42, 0.37], [0.19, 0.22, 0.27], 3);
      // Village lodges / ski shops / parking chalets
      addChalet(vx - 26, vz + 22, 24, 13, 10, 4.5, 0.4, [0.58, 0.50, 0.41], [0.22, 0.24, 0.28], 2);
      addChalet(vx + 48, vz + 18, 22, 12, 9.5, 4.2, -0.1, [0.56, 0.49, 0.40], [0.20, 0.22, 0.26], 2);
      addChalet(vx - 62, vz - 10, 26, 14, 11, 4.8, 0.08, [0.46, 0.41, 0.36], [0.18, 0.21, 0.26], 3);
      addChalet(vx + 58, vz - 46, 20, 12, 10, 4.5, 0.6, [0.52, 0.46, 0.39], [0.19, 0.22, 0.27], 2);
    }

    // 3. Revelation Lodge (799 m) & Mackenzie Outpost (1,696 m)
    const lmLodge = REVELSTOKE.landmarks.find(l => l.id === 'lodge');
    if (lmLodge) {
      const [lx, lz] = REVELSTOKE.llToXZ(lmLodge.lat, lmLodge.lon);
      addChalet(lx + 18, lz + 8, 28, 15, 10.5, 5.2, 0.1, [0.52, 0.42, 0.33], [0.17, 0.20, 0.25], 2);
      addChalet(lx - 20, lz - 12, 18, 11, 8.5, 4.0, -0.2, [0.48, 0.40, 0.32], [0.18, 0.21, 0.26], 2);
    }
    const lmOutpost = REVELSTOKE.landmarks.find(l => l.id === 'outpost');
    if (lmOutpost) {
      const [ox, oz] = REVELSTOKE.llToXZ(lmOutpost.lat, lmOutpost.lon);
      addChalet(ox + 16, oz - 6, 24, 13, 9.0, 4.6, 0.2, [0.46, 0.38, 0.31], [0.16, 0.19, 0.24], 2);
    }

    R.stats = { towers, cabins, buildings: R.stats.buildings, tris: I.length / 3 };
    return { V: new Float32Array(V), I: new Uint32Array(I) };
  }

  function ensurePipe(gfx) {
    if (_pipe) return;
    _pipe = gfx.pipeline({
      name: 'resortProps',
      lib: [SL.common],
      buffers: [{ attrs: [['pos', 'vec3f'], ['nrm', 'vec3f'], ['col', 'vec3f']] }],
      varyings: { vN: 'vec3f', vC: 'vec3f', vP: 'vec3f' },
      uniforms: { off: 'vec4f' },
      textures: {},
      cull: 'none',
      vs: `fn vert(a: VIn) -> VOut {
        var v: VOut;
        let wp: vec3f = a.pos + M.off.xyz;
        v.vP = wp;
        v.vN = normalize(a.nrm);
        v.vC = a.col;
        v.clip = U.viewProj * vec4f(wp, 1.0);
        return v;
      }`,
      fs: `fn frag(v: VOut) -> FOut {
        var o: FOut;
        let N: vec3f = normalize(v.vN);
        let L: vec3f = normalize(U.sunDir.xyz);
        let V: vec3f = normalize(U.camPos.xyz - v.vP);
        let ndl: f32 = max(dot(N, L), 0.0);
        let amb: vec3f = U.ambSky.rgb * (0.45 + 0.55 * saturate(N.y)) + U.ambGnd.rgb * 0.45;
        let dist: f32 = length(U.camPos.xyz - v.vP);
        // Emissive boost on warm hotel windows (encoded > 1.0 in red channel)
        let isWin: f32 = smoothstep(1.05, 1.4, v.vC.r);
        let base: vec3f = v.vC * (U.sunCol.rgb * ndl * 0.95 + amb);
        let lit: vec3f = mix(base, v.vC * (0.65 + 1.4 * M.off.w), isWin);
        let fogK: f32 = 1.0 - exp(-dist * 0.000055);
        let fogCol: vec3f = mix(U.ambSky.rgb * 1.15, vec3f(0.72, 0.82, 0.95), 0.45) * (0.45 + 0.55 * saturate(U.sunDir.y * 3.0 + 0.3));
        o.color = vec4f(mix(lit, fogCol, fogK * 0.42), 1.0);
        return o;
      }`,
    });
    _ovPipe = gfx.pipeline({
      name: 'resortOverlay',
      lib: [SL.common],
      buffers: [{ attrs: [['pos', 'vec3f'], ['col', 'vec3f']] }],
      varyings: { vC: 'vec3f' },
      uniforms: { off: 'vec4f' },
      textures: {},
      cull: 'none',
      vs: `fn vert(a: VIn) -> VOut {
        var v: VOut;
        v.vC = a.col;
        v.clip = U.viewProj * vec4f(a.pos + M.off.xyz, 1.0);
        return v;
      }`,
      fs: `fn frag(v: VOut) -> FOut {
        var o: FOut;
        o.color = vec4f(v.vC * M.off.w, 1.0);
        return o;
      }`,
    });
    R.pipes = [_pipe, _ovPipe];
  }

  // ---- Rideable Lifts (board at bottom station with E or click, skip to top anytime with E / Space)
  R.liftLines = [];
  R.riding = null;
  R.nearLift = null;
  let promptEl = null, promptBtn = null;

  function ensurePrompt() {
    if (promptEl) return;
    promptEl = document.createElement('div');
    promptEl.id = 'lift-prompt';
    promptEl.innerHTML = '<button type="button" id="lift-btn"></button>';
    const app = document.getElementById('app');
    if (app) app.appendChild(promptEl);
    promptBtn = promptEl.querySelector('#lift-btn');
    promptBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (R.riding) R.finishRide();
      else if (R.nearLift) R.board(R.nearLift);
      if (e.detail) promptBtn.blur();
    });
  }

  function sampleLiftLine(L, dist) {
    const d = Math.max(0, Math.min(L.totalLen, dist));
    let i = 0; while (i < L.cum.length - 2 && L.cum[i + 1] < d) i++;
    const seg = Math.max(1e-4, L.cum[i + 1] - L.cum[i]), t = (d - L.cum[i]) / seg;
    const a = L.pts[i], b = L.pts[i + 1];
    const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
    const h = Course.height(x, z, 0.5);
    return [x, h, z];
  }

  R.board = function (L) {
    if (!L || typeof Game === 'undefined') return;
    R.riding = { lift: L, d: 0, speed: Math.max(45, L.totalLen / 22) };
    Game.mode = 'ride';
    Game.finished = false;
    if (typeof TrailMap !== 'undefined' && TrailMap.open) TrailMap.close();
  };

  R.finishRide = function () {
    if (!R.riding) return;
    const L = R.riding.lift;
    R.riding = null;
    const top = L.top;
    const S = Game.s;
    const h = Course.height(top[0] + 4, top[2] + 10, 0.5);
    S.p[0] = top[0] + 4; S.p[1] = S.h = h; S.p[2] = top[2] + 10;
    S.v[0] = 0; S.v[1] = 0; S.v[2] = -2.5;
    S.speed = 2.5; S.air = false; S.airT = 0;
    Game.y0 = h; Game.drop = 0; Game.finished = false;
    Game.mode = 'run';
    if (promptEl) promptEl.classList.remove('on');
  };

  function tickLift(dt) {
    if (typeof Course === 'undefined' || !Course.resort || typeof Game === 'undefined' || !Game.s) {
      if (promptEl) promptEl.classList.remove('on');
      return;
    }
    ensurePrompt();
    const S = Game.s;

    if (R.riding) {
      const rd = R.riding, L = rd.lift;
      rd.d += rd.speed * Math.max(dt, 0.008);
      if (rd.d >= L.totalLen) { R.finishRide(); return; }
      const p = sampleLiftLine(L, rd.d);
      const liftH = L.kind === 'gondola' ? 9.5 : 7.5;
      S.p[0] = p[0]; S.p[1] = p[1] + liftH; S.p[2] = p[2];
      S.v[0] = 0; S.v[1] = 0; S.v[2] = 0; S.speed = 0; S.air = true;
      const elev = Math.round(REVELSTOKE.elevAtXZ(p[0], p[2]));
      const pct = Math.round((rd.d / L.totalLen) * 100);
      promptBtn.innerHTML = `<span class="lp-k">E</span><span>${L.name} · ${elev}m / ${L.topElev}m (${pct}%) · Skip to Top</span>`;
      promptEl.classList.add('on', 'riding');
      return;
    }

    if (Game.mode !== 'run') {
      R.nearLift = null;
      promptEl.classList.remove('on', 'riding');
      return;
    }

    // Check distance to any lift bottom station (within 85 m)
    let best = null, bestD = 85;
    for (let i = 0; i < R.liftLines.length; i++) {
      const L = R.liftLines[i];
      const d = Math.hypot(S.p[0] - L.bot[0], S.p[2] - L.bot[2]);
      if (d < bestD) { bestD = d; best = L; }
    }
    R.nearLift = best;
    if (best) {
      promptBtn.innerHTML = `<span class="lp-k">E</span><span>↑ Ride ${best.name} → ${best.topElev}m</span>`;
      promptEl.classList.remove('riding');
      promptEl.classList.add('on');
    } else {
      promptEl.classList.remove('on', 'riding');
    }
  }

  R.init = function (gfx) {
    _gfx = gfx;
    ensurePipe(gfx);
    R.rebuild();
    R.ready = true;
    ensurePrompt();
    ensureZoomBar();
    const zb = document.getElementById('zoom-btn');
    if (zb) zb.addEventListener('click', e => { e.stopPropagation(); R.toggleZoom(); if (e.detail) zb.blur(); });
    addEventListener('pointerdown', e => { if (R.zoomOut && e.target.id === 'view') _orbDrag = { x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', e => {
      if (!R.zoomOut || !_orbDrag) return;
      _orbYaw += (e.clientX - _orbDrag.x) * 0.005;
      _orbPitch = Math.max(0.22, Math.min(1.38, _orbPitch + (e.clientY - _orbDrag.y) * 0.004));
      _orbDrag = { x: e.clientX, y: e.clientY };
    });
    addEventListener('pointerup', () => { _orbDrag = null; });
    addEventListener('wheel', e => {
      if (!R.zoomOut) return;
      e.preventDefault();
      _orbDist = Math.max(900, Math.min(7200, _orbDist + e.deltaY * 3.5));
    }, { passive: false });
    if (typeof App !== 'undefined' && App.onTick) App.onTick.push(tickLift);
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyZ' && Course.resort) {
        e.preventDefault();
        R.toggleZoom();
      } else if (e.code === 'Escape' && R.zoomOut) {
        e.preventDefault();
        R.toggleZoom(false);
      } else if (e.code === 'KeyE') {
        if (R.riding) { e.preventDefault(); R.finishRide(); }
        else if (R.nearLift && Game.mode === 'run') { e.preventDefault(); R.board(R.nearLift); }
      } else if (e.code === 'Space' && R.riding) {
        e.preventDefault(); R.finishRide();
      }
    });
  };

  function updateCarriers(timeSec) {
    if (!_cabV || !_carriers.length) return;
    // 2 boxes per carrier = 2 * 24 verts = 48 verts * 9 floats = 432 floats
    const GONDOLA_COL = [0.86, 0.16, 0.16], WIN_COL = [0.16, 0.22, 0.30], CHAIR_COL = [0.14, 0.24, 0.42];
    let vo = 0;
    function writeBox(cx, cy, cz, sx, sy, sz, yaw, col) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const [r, g, b] = col;
      const faces = [
        [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], 0, 0, 1, 1],
        [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], 0, 0, -1, 1],
        [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], 1, 0, 0, 1],
        [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], -1, 0, 0, 1],
        [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz], 0, 1, 0, 1.1],
        [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], 0, -1, 0, 0.65],
      ];
      for (let f = 0; f < 6; f++) {
        const fc = faces[f], k = fc[7];
        const nx = fc[4] * c - fc[6] * s, ny = fc[5], nz = fc[4] * s + fc[6] * c;
        for (let q = 0; q < 4; q++) {
          const p = fc[q];
          _cabV[vo++] = cx + p[0] * c - p[2] * s;
          _cabV[vo++] = cy + p[1];
          _cabV[vo++] = cz + p[0] * s + p[2] * c;
          _cabV[vo++] = nx; _cabV[vo++] = ny; _cabV[vo++] = nz;
          _cabV[vo++] = r * k; _cabV[vo++] = g * k; _cabV[vo++] = b * k;
        }
      }
    }
    const SPEED = 6.2; // m/s real-world express lift speed
    for (let i = 0; i < _carriers.length; i++) {
      const cr = _carriers[i], L = cr.lift;
      const frac = ((cr.phase + (cr.side > 0 ? 1 : -1) * (timeSec * SPEED / L.totalLen)) % 1 + 1) % 1;
      const d = frac * L.totalLen;
      let j = 0; while (j < L.cum.length - 2 && L.cum[j + 1] < d) j++;
      const seg = Math.max(1e-4, L.cum[j + 1] - L.cum[j]), t = (d - L.cum[j]) / seg;
      const a = L.pts[j], b = L.pts[j + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], dl = Math.hypot(dx, dz) || 1;
      const tx = dx / dl, tz = dz / dl, rx = -tz, rz = tx;
      const x = a[0] + dx * t + rx * cr.armW * cr.side;
      const z = a[2] + dz * t + rz * cr.armW * cr.side;
      const y = Course.height(x, z, 0.5) + cr.towerH - (cr.isGondola ? 3.4 : 2.3);
      const yaw = Math.atan2(tx, tz);
      if (cr.isGondola) {
        writeBox(x, y, z, 2.0, 2.0, 2.2, yaw, GONDOLA_COL);
        writeBox(x, y + 0.55, z, 2.08, 0.65, 2.26, yaw, WIN_COL);
      } else {
        writeBox(x, y, z, 2.2, 0.35, 0.75, yaw, CHAIR_COL);
        writeBox(x, y + 0.45, z, 2.2, 0.55, 0.18, yaw, CHAIR_COL);
      }
    }
    _gfx.updateBuffer(_cabVB, 0, _cabV);
  }

  R.rebuild = function () {
    if (!_gfx || typeof Course === 'undefined' || !Course.resort) { _count = 0; _cabCount = 0; _builtSeed = -1; return; }
    if (_builtSeed === Course.seed && _vb) return;
    _carriers = [];
    const mesh = buildMesh();
    if (!mesh || !mesh.I.length) { _count = 0; return; }
    _vb = _gfx.buffer(mesh.V, 'vertex');
    _ib = _gfx.buffer(mesh.I, 'index');
    _count = mesh.I.length;
    // Build dynamic moving-carrier buffers (2 boxes per carrier)
    const nC = _carriers.length;
    if (nC > 0) {
      const nVerts = nC * 48, nIdx = nC * 72;
      _cabV = new Float32Array(nVerts * 9);
      const cabI = new Uint32Array(nIdx);
      let io = 0;
      for (let q = 0; q < nC * 12; q++) {
        const v0 = q * 4;
        cabI[io++] = v0; cabI[io++] = v0 + 1; cabI[io++] = v0 + 2;
        cabI[io++] = v0; cabI[io++] = v0 + 2; cabI[io++] = v0 + 3;
      }
      _cabVB = _gfx.buffer(_cabV, 'vertex', true);
      _cabIB = _gfx.buffer(cabI, 'index');
      _cabCount = nIdx;
      updateCarriers(0);
    }
    // Build 3D trail & lift overlay ribbons directly on the REAL live game snow surface (shown when zoomed out overhead)
    {
      const ovV = [], ovI = [];
      let nv = 0;
      const pushRibbon = (flatLL, halfW, yOff, col) => {
        if (!flatLL || flatLL.length < 4) return;
        const pts = [];
        for (let k = 0; k < flatLL.length; k += 2) {
          const [x, z] = REVELSTOKE.llToXZ(flatLL[k], flatLL[k + 1]);
          pts.push([x, Course.height(x, z, 1.0) + yOff, z]);
        }
        // Subdivide long segments so ribbons hug the real live snow terrain tightly
        const sub = [];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
          const steps = Math.max(1, Math.min(10, Math.ceil(d / 45)));
          for (let s = 0; s < steps; s++) {
            const t = s / steps;
            const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
            sub.push([x, Course.height(x, z, 1.0) + yOff, z]);
          }
        }
        sub.push(pts[pts.length - 1]);
        const [r, g, bl] = col;
        for (let i = 0; i < sub.length - 1; i++) {
          const a = sub[i], b = sub[i + 1];
          const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
          const rx = -dz / l * halfW, rz = dx / l * halfW;
          const i0 = nv;
          ovV.push(a[0] - rx, a[1], a[2] - rz, r, g, bl); nv++;
          ovV.push(a[0] + rx, a[1], a[2] + rz, r, g, bl); nv++;
          ovV.push(b[0] + rx, b[1], b[2] + rz, r, g, bl); nv++;
          ovV.push(b[0] - rx, b[1], b[2] - rz, r, g, bl); nv++;
          ovI.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
        }
      };
      const DCOL = { easy: [0.14, 0.84, 0.38], intermediate: [0.12, 0.62, 1.0], advanced: [0.10, 0.14, 0.22], expert: [0.98, 0.68, 0.12] };
      for (const ps of REVELSTOKE.pistes) {
        const hw = ps.d === 'easy' ? 9.5 : (ps.d === 'intermediate' ? 7.5 : 6.0);
        pushRibbon(ps.p, hw, 4.5, DCOL[ps.d] || DCOL.intermediate);
      }
      for (const lf of REVELSTOKE.lifts) {
        pushRibbon(lf.p, 11.0, 16.0, [0.98, 0.20, 0.16]);
      }
      if (ovI.length) {
        _ovVB = _gfx.buffer(new Float32Array(ovV), 'vertex');
        _ovIB = _gfx.buffer(new Uint32Array(ovI), 'index');
        _ovCount = ovI.length;
      }
      // Dynamic 3D skier location beacon (vertical orange beam + glowing ground ring, 16 quads = 64 verts)
      _pinV = new Float32Array(64 * 6);
      const pinI = new Uint32Array(16 * 6);
      for (let q = 0; q < 16; q++) {
        const v0 = q * 4;
        pinI[q * 6] = v0; pinI[q * 6 + 1] = v0 + 1; pinI[q * 6 + 2] = v0 + 2;
        pinI[q * 6 + 3] = v0; pinI[q * 6 + 4] = v0 + 2; pinI[q * 6 + 5] = v0 + 3;
      }
      _pinVB = _gfx.buffer(_pinV, 'vertex', true);
      _pinIB = _gfx.buffer(pinI, 'index');
      _pinCount = pinI.length;
    }
    _builtSeed = Course.seed;
  };

  function updateSkierBeacon(timeSec) {
    if (!_pinV || !_pinVB || typeof Game === 'undefined' || !Game.s) return;
    const px = Game.s.p[0], pz = Game.s.p[2], py = Course.height(px, pz, 0.5) + 4.0;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);
    let vo = 0;
    const pushQuad = (a, b, c, d, r, g, bl) => {
      _pinV[vo++] = a[0]; _pinV[vo++] = a[1]; _pinV[vo++] = a[2]; _pinV[vo++] = r; _pinV[vo++] = g; _pinV[vo++] = bl;
      _pinV[vo++] = b[0]; _pinV[vo++] = b[1]; _pinV[vo++] = b[2]; _pinV[vo++] = r; _pinV[vo++] = g; _pinV[vo++] = bl;
      _pinV[vo++] = c[0]; _pinV[vo++] = c[1]; _pinV[vo++] = c[2]; _pinV[vo++] = r; _pinV[vo++] = g; _pinV[vo++] = bl;
      _pinV[vo++] = d[0]; _pinV[vo++] = d[1]; _pinV[vo++] = d[2]; _pinV[vo++] = r; _pinV[vo++] = g; _pinV[vo++] = bl;
    };
    // 12-segment pulsing ground ring around the skier
    const rIn = 22 + pulse * 10, rOut = rIn + 14;
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      pushQuad(
        [px + c0 * rIn, py + 6, pz + s0 * rIn],
        [px + c0 * rOut, py + 6, pz + s0 * rOut],
        [px + c1 * rOut, py + 6, pz + s1 * rOut],
        [px + c1 * rIn, py + 6, pz + s1 * rIn],
        1.0, 0.38, 0.12
      );
    }
    // 4-sided tall glowing Safety Orange vertical beacon spire (160m tall so unmistakably visible from high overhead!)
    const hw = 10, topY = py + 170;
    pushQuad([px - hw, py, pz + hw], [px + hw, py, pz + hw], [px + 2, topY, pz + 2], [px - 2, topY, pz + 2], 1.0, 0.42, 0.14);
    pushQuad([px + hw, py, pz - hw], [px - hw, py, pz - hw], [px - 2, topY, pz - 2], [px + 2, topY, pz - 2], 1.0, 0.42, 0.14);
    pushQuad([px + hw, py, pz + hw], [px + hw, py, pz - hw], [px + 2, topY, pz - 2], [px + 2, topY, pz + 2], 1.0, 0.52, 0.22);
    pushQuad([px - hw, py, pz - hw], [px - hw, py, pz + hw], [px - 2, topY, pz + 2], [px - 2, topY, pz - 2], 1.0, 0.52, 0.22);
    _gfx.updateBuffer(_pinVB, 0, _pinV);
  }

  // ---- High-Altitude Overhead Zoom-Out Camera (looks directly at the REAL live game terrain, snow, trees, lifts & skier!)
  let _zoomBlend = 0, _orbYaw = -0.18, _orbPitch = 0.96, _orbDist = 2600, _orbDrag = null;
  let _zoomBar = null, _heldOnZoom = false;

  const DROP_SPOTS = [
    ['sub_peak', 'Sub Peak', '2240m'],
    ['stoke_top', 'The Stoke Top', '2229m'],
    ['ripper_top', 'The Ripper Top', '1958m'],
    ['outpost', 'Mackenzie Outpost', '1696m'],
    ['lodge', 'Revelation Lodge', '799m'],
  ];

  function dropAtLiftTop(id) {
    if (!Course.resort) return;
    Course.setStartLandmark(id);
    if (id === 'lodge' && Course.startXZ) Course.startXZ = [Course.startXZ[0] + 24, Course.startXZ[1] - 18];
    const finishDrop = () => {
      if (typeof TrailMap !== 'undefined' && TrailMap.reset) TrailMap.reset();
      R.toggleZoom(false);
      if (typeof Game !== 'undefined') {
        Game.finished = false;
        Game.mode = 'run';
        if (Game.s && Game.s.speed < 1.5) Game.start({ stand: true });
      }
    };
    if (typeof App !== 'undefined' && App.swap) {
      App.swap(() => {
        if (typeof Trees !== 'undefined' && Trees.reset) Trees.reset();
        Game.reset();
      });
      setTimeout(finishDrop, 260);
    } else {
      Game.reset();
      finishDrop();
    }
  }

  function syncDropButtons() {
    if (!_zoomBar) return;
    for (const b of _zoomBar.querySelectorAll('button[data-drop]')) {
      b.classList.toggle('on', b.dataset.drop === (Course.startId || 'stoke_top'));
    }
  }

  function ensureZoomBar() {
    if (_zoomBar) return;
    _zoomBar = document.createElement('div');
    _zoomBar.id = 'zoom-bar';
    const dropsHtml = DROP_SPOTS.map(([id, nm, el]) => `<button type="button" class="zb-drop" data-drop="${id}">${nm} <em>${el}</em></button>`).join('');
    _zoomBar.innerHTML =
      `<div class="zb-top"><span><b>OVERHEAD VIEW</b> · Select a lift top to drop in · Drag to orbit · Scroll to zoom</span><button type="button" id="zoom-exit">Z · Ski Here</button></div>` +
      `<div class="zb-drops">${dropsHtml}</div>`;
    const app = document.getElementById('app');
    if (app) app.appendChild(_zoomBar);
    _zoomBar.querySelector('#zoom-exit').addEventListener('click', e => { e.stopPropagation(); R.toggleZoom(false); });
    _zoomBar.querySelector('.zb-drops').addEventListener('click', e => {
      const b = e.target.closest('button[data-drop]');
      if (!b) return;
      e.stopPropagation();
      dropAtLiftTop(b.dataset.drop);
    });
  }

  R.toggleZoom = function (force, instant) {
    if (!Course.resort) return;
    const next = force == null ? !R.zoomOut : !!force;
    R.zoomOut = next;
    if (instant && next) _zoomBlend = 1;
    ensureZoomBar();
    syncDropButtons();
    _zoomBar.classList.toggle('on', next);
    const app = document.getElementById('app');
    if (app) app.classList.toggle('zoom3d', next);
    if (next && typeof TrailMap !== 'undefined' && TrailMap.open) TrailMap.close();
    // Hold skier stationary while choosing a drop-in in zoom-out; resume smoothly when returning
    if (typeof Game !== 'undefined') {
      if (next && Game.mode === 'run') { Game.mode = 'hold'; _heldOnZoom = true; }
      else if (!next && _heldOnZoom && Game.mode === 'hold') { Game.mode = 'run'; _heldOnZoom = false; }
    }
  };

  R.applyZoomCam = function (Render) {
    if (!Course.resort || (!R.zoomOut && _zoomBlend < 0.005)) return false;
    _zoomBlend += ((R.zoomOut ? 1 : 0) - _zoomBlend) * 0.10;
    if (_zoomBlend < 0.005) { _zoomBlend = 0; return false; }
    // Anchor overhead above the skier, blending toward mid-mountain as you zoom further out
    const sp = typeof Game !== 'undefined' && Game.s ? Game.s.p : [0, 1700, 0];
    const farK = Math.max(0, Math.min(1, (_orbDist - 900) / 3200)) * _zoomBlend;
    const cx = sp[0] * (1 - farK * 0.55) + 120 * (farK * 0.55);
    const cz = sp[2] * (1 - farK * 0.55) + (-1750) * (farK * 0.55);
    const cy = Course.height(cx, cz, 2);
    const dist = _orbDist * (0.25 + 0.75 * _zoomBlend);
    const cp = Math.cos(_orbPitch), spitch = Math.sin(_orbPitch);
    const px = cx + Math.sin(_orbYaw) * cp * dist;
    const py = cy + spitch * dist;
    const pz = cz - Math.cos(_orbYaw) * cp * dist;
    Render.setCamera([px, py, pz], [cx, cy, cz], [0, 1, 0], 0.88, 0);
    return true;
  };

  R.draw = function (Ren) {
    if (!R.ready || !Course.resort || !_count || !_vb || !_ib) return;
    if (_builtSeed !== Course.seed) R.rebuild();
    const o = Ren.origin;
    const night = typeof Sky !== 'undefined' ? Math.max(0, Math.min(1, 1 - (Sky.sunElev + 0.04) * 5.0)) : 0.2;
    const u = { off: [-o[0], -o[1], -o[2], night] };
    _gfx.draw(_pipe, { u, tex: {}, vb: [_vb], ib: _ib, count: _count });
    if (_cabCount > 0 && _cabVB && _cabIB) {
      updateCarriers((typeof App !== 'undefined' ? App.t : performance.now() / 1000) || 0);
      _gfx.draw(_pipe, { u, tex: {}, vb: [_cabVB], ib: _cabIB, count: _cabCount });
    }
    if (_zoomBlend > 0.08 && _ovCount > 0 && _ovVB && _ovIB && _ovPipe) {
      const ovU = { off: [-o[0], -o[1], -o[2], 1.05] };
      _gfx.draw(_ovPipe, { u: ovU, tex: {}, vb: [_ovVB], ib: _ovIB, count: _ovCount });
      if (_pinCount > 0 && _pinVB && _pinIB) {
        updateSkierBeacon((typeof App !== 'undefined' ? App.t : performance.now() / 1000) || 0);
        _gfx.draw(_ovPipe, { u: { off: [-o[0], -o[1], -o[2], 1.25] }, tex: {}, vb: [_pinVB], ib: _pinIB, count: _pinCount });
      }
    }
  };

  return R;
})();

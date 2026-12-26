// ---------------------------------------------------------------- trail map & finish card (Revelstoke real-world resort + procedural mountains)
// When Course.resort is active (Revelstoke Mountain Resort), draws a real North-Up topographic map from AWS Terrarium DEM
// and all 114 real OpenStreetMap ski trails + 5 lifts, with clickable drop-in landmarks and 1:1 live GPS tracking.
// On procedural mountains, falls back to the generated single-course topographic map.
const TrailMap = (() => {
  const M = {
    open: false,
    finishOpen: false,
    mode: 'topo', // 'topo' | 'profile'
    track: [],    // [x, z, y, speed, air] (world XZ)
    maxAir: 0,
    airStart: null,
    sampleT: 0,
    lastSeed: 0,
    lastP: [0, 0, 0],
    cacheKey: '',
    baseCanvas: null,
    meta: null,
  };

  const SONG = '"Noto Serif SC","Songti SC","STSong","Source Han Serif SC","Noto Serif CJK SC",serif';
  const LAT = '"Jost","Futura","Avenir Next","Century Gothic","Segoe UI",sans-serif';
  const SUN = [255, 208, 138], SNOW = [244, 247, 251], COOL = [142, 188, 232];
  const DIFF_COL = {
    easy: '#4ade80',         // green circle
    intermediate: '#38bdf8', // blue square
    advanced: '#e2e8f0',     // crisp white-silver on dark topo (black diamond)
    expert: '#fbbf24',       // gold double-black / freeride
  };
  const LIFT_COL = '#f87171';
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, u) => a + (b - a) * u;
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const lerpC = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];
  const T = s => typeof I18N !== 'undefined' ? I18N.t(s) : s;
  const EN = () => typeof I18N !== 'undefined' && I18N.en();
  const fmtTime = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const isResort = () => typeof Course !== 'undefined' && Course.resort && typeof REVELSTOKE !== 'undefined';

  function mtnName() {
    const m = typeof Course !== 'undefined' && Course.mountainBySeed ? Course.mountainBySeed() : null;
    if (m) return EN() ? m.en : m.zh;
    return (EN() ? 'Mountain #' : '雪山 #') + (Course ? Course.seed : '');
  }
  function vcol(v, lo, hi) {
    const u = cl((v - lo) / Math.max(1, hi - lo), 0, 1);
    return u < 0.48 ? lerpC(COOL, SNOW, u / 0.48) : lerpC(SNOW, SUN, (u - 0.48) / 0.52);
  }
  function mkCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // ================================================================ REVELSTOKE REAL-WORLD NORTH-UP TOPO MAP
  function ensureResortBase(W, H) {
    const key = ['rev', Course.startId || 'stoke_top', W, H, EN() ? 'e' : 'z'].join('|');
    if (M.cacheKey === key && M.baseCanvas && M.meta) return M.meta;

    const R = REVELSTOKE;
    // Focus map tightly around the ski area (Village W -> Mt. Mackenzie E, South Bowl S -> North Bowl N)
    const lonA = -118.172, lonB = -118.068;
    const latA = 50.941, latB = 50.990;
    const midLat = (latA + latB) * 0.5;
    const lonSpanM = (lonB - lonA) * R.mLon;
    const latSpanM = (latB - latA) * R.mLat;
    const padX = Math.round(W * 0.045), padY = Math.round(H * 0.06);
    const scale = Math.min((W - padX * 2) / lonSpanM, (H - padY * 2) / latSpanM);
    const midLon = (lonA + lonB) * 0.5;

    const X = lon => W * 0.5 + (lon - midLon) * R.mLon * scale;
    const Y = lat => H * 0.5 - (lat - midLat) * R.mLat * scale; // North up!
    const IX = px => midLon + (px - W * 0.5) / (R.mLon * scale);
    const IY = py => midLat - (py - H * 0.5) / (R.mLat * scale);
    const u = W / 1200;

    const cv = mkCanvas(W, H), g = cv.getContext('2d');
    g.fillStyle = '#070b12';
    g.fillRect(0, 0, W, H);

    // 1. Real DEM hill shading
    const q = 2, sw = Math.ceil(W / q), sh = Math.ceil(H / q);
    const img = g.createImageData(sw, sh), D = img.data;
    const Hgrid = new Float32Array(sw * sh);
    let hMin = 1e9, hMax = -1e9;
    for (let j = 0; j < sh; j++) {
      const la = IY(j * q);
      for (let i = 0; i < sw; i++) {
        const lo = IX(i * q);
        const h = R.elevAtLL(la, lo);
        Hgrid[j * sw + i] = h;
        if (h < hMin) hMin = h;
        if (h > hMax) hMax = h;
      }
    }
    const hSpan = Math.max(1, hMax - hMin);
    for (let j = 0; j < sh; j++) {
      const la = IY(j * q);
      for (let i = 0; i < sw; i++) {
        const lo = IX(i * q);
        const h = Hgrid[j * sw + i];
        const iL = Math.max(0, i - 1), iR = Math.min(sw - 1, i + 1);
        const jU = Math.max(0, j - 1), jD = Math.min(sh - 1, j + 1);
        const dx = Math.max(1, (iR - iL) * q / scale);
        const dy = Math.max(1, (jD - jU) * q / scale);
        const hx = (Hgrid[j * sw + iR] - Hgrid[j * sw + iL]) / dx;
        const hy = (Hgrid[jU * sw + i] - Hgrid[jD * sw + i]) / dy;
        const nl = Math.hypot(hx, hy, 1);
        // Northwest alpine sunlight
        const lit = cl((-hx * 0.58 + hy * 0.56 + 0.59) / nl, 0, 1);
        const el = cl((h - hMin) / hSpan, 0, 1);
        // Fade cleanly into dark map background near DEM edges (prevents edge stretching)
        const fx = cl(Math.min(lo - R.lonMin, R.lonMax - lo) / 0.008, 0, 1);
        const fy = cl(Math.min(la - R.latMin, R.latMax - la) / 0.005, 0, 1);
        const fade = fx * fy;
        // Snowline tint: deep evergreen forest valley -> cool slate rock -> bright alpine snowpack
        const forest = 1 - cl((h - 1720) / 360, 0, 1);
        const v = (14 + 54 * Math.pow(lit, 1.3) + 22 * el) * fade + 7 * (1 - fade);
        const o = (j * sw + i) * 4;
        D[o] = cl(v * (0.76 - 0.14 * forest) + 5 + 14 * el * fade, 0, 255);
        D[o + 1] = cl(v * (0.89 + 0.04 * forest) + 8 + 14 * el * fade, 0, 255);
        D[o + 2] = cl(v * (1.08 - 0.08 * forest) + 12 + 16 * el * fade, 0, 255);
        D[o + 3] = 255;
      }
    }
    const shadeCv = mkCanvas(sw, sh);
    shadeCv.getContext('2d').putImageData(img, 0, 0);
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(shadeCv, 0, 0, W, H);
    g.restore();

    // 2. Real contour lines (50 m minor, 200 m major)
    const cStep = Math.max(3, Math.round(W / 260));
    const nx = Math.ceil(W / cStep) + 1, ny = Math.ceil(H / cStep) + 1;
    const G = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const la = IY(j * cStep);
      for (let i = 0; i < nx; i++) G[j * nx + i] = R.elevAtLL(la, IX(i * cStep));
    }
    const lev0 = Math.ceil(hMin / 50) * 50;
    g.save();
    g.lineCap = 'round';
    for (let lv = lev0; lv <= hMax; lv += 50) {
      const major = lv % 200 === 0;
      g.beginPath();
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const a = G[j * nx + i], b = G[j * nx + i + 1], c = G[(j + 1) * nx + i + 1], d = G[(j + 1) * nx + i];
          const mask = (a > lv) | (b > lv) << 1 | (c > lv) << 2 | (d > lv) << 3;
          if (mask === 0 || mask === 15) continue;
          const x0 = i * cStep, y0 = j * cStep, x1 = x0 + cStep, y1 = y0 + cStep;
          const pts2 = [];
          const interp = (va, vb, xa, ya, xb, yb) => { const t = (lv - va) / (vb - va); pts2.push(xa + (xb - xa) * t, ya + (yb - ya) * t); };
          if ((a > lv) !== (b > lv)) interp(a, b, x0, y0, x1, y0);
          if ((b > lv) !== (c > lv)) interp(b, c, x1, y0, x1, y1);
          if ((c > lv) !== (d > lv)) interp(c, d, x1, y1, x0, y1);
          if ((d > lv) !== (a > lv)) interp(d, a, x0, y1, x0, y0);
          for (let k = 0; k + 3 < pts2.length; k += 4) { g.moveTo(pts2[k], pts2[k + 1]); g.lineTo(pts2[k + 2], pts2[k + 3]); }
        }
      }
      g.strokeStyle = major ? 'rgba(226,236,250,.28)' : 'rgba(210,226,248,.09)';
      g.lineWidth = (major ? 1.05 : 0.65) * Math.max(0.7, u);
      g.stroke();
    }
    g.restore();

    // 3. All 114 real OpenStreetMap ski trails colored by difficulty
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const ps of R.pistes) {
      const p = ps.p; if (!p || p.length < 4) continue;
      const col = DIFF_COL[ps.d] || '#38bdf8';
      g.beginPath();
      g.moveTo(X(p[1]), Y(p[0]));
      for (let k = 2; k < p.length; k += 2) g.lineTo(X(p[k + 1]), Y(p[k]));
      g.strokeStyle = 'rgba(5,8,13,.45)';
      g.lineWidth = (ps.d === 'easy' ? 4.2 : 3.2) * Math.max(0.7, u);
      g.setLineDash([]);
      g.stroke();

      g.strokeStyle = col;
      g.globalAlpha = ps.d === 'easy' ? 0.92 : (ps.d === 'intermediate' ? 0.85 : 0.78);
      g.lineWidth = (ps.d === 'easy' ? 2.4 : 1.7) * Math.max(0.7, u);
      if (ps.d === 'expert') g.setLineDash([4 * Math.max(0.7, u), 3 * Math.max(0.7, u)]);
      else g.setLineDash([]);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.setLineDash([]);
    g.restore();

    // 4. Select iconic trail names (clean non-overlapping labels)
    const labelRuns = ['The Last Spike', 'Critical Path', 'Pitch Black', 'Snow Rodeo', 'Kill The Banker', 'Greely Bowl', 'Big Woody', 'Separate Reality', 'Powder Assault', 'Jalapeno', 'Hot Sauce', 'Cannonball', "Clyde's Secret Glades", 'Stihl Life Glades'];
    const placed = [];
    g.save();
    g.font = `500 ${Math.max(8, 10 * u)}px ${LAT}`;
    g.textAlign = 'center';
    for (const want of labelRuns) {
      const ps = R.pistes.find(p => p.n === want);
      if (!ps) continue;
      const mid = ((ps.p.length / 2) | 0) & ~1;
      const lx = X(ps.p[mid + 1]), ly = Y(ps.p[mid]);
      if (placed.some(q => Math.hypot(q[0] - lx, q[1] - ly) < 62 * Math.max(0.7, u))) continue;
      placed.push([lx, ly]);
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(5,8,13,.85)';
      g.strokeText(want, lx, ly - 5);
      g.fillStyle = 'rgba(244,247,251,.82)';
      g.fillText(want, lx, ly - 5);
    }
    g.restore();

    // 5. All 5 real chairlifts & gondolas in crisp red
    g.save();
    g.lineCap = 'round';
    for (const lf of R.lifts) {
      const p = lf.p; if (!p || p.length < 4) continue;
      g.beginPath();
      g.moveTo(X(p[1]), Y(p[0]));
      for (let k = 2; k < p.length; k += 2) g.lineTo(X(p[k + 1]), Y(p[k]));
      g.strokeStyle = 'rgba(5,8,13,.65)';
      g.lineWidth = 4.6 * Math.max(0.7, u);
      g.stroke();
      g.strokeStyle = LIFT_COL;
      g.lineWidth = 2.2 * Math.max(0.7, u);
      g.stroke();

      // Lift name at midpoint (nudged slightly away from nearby summit/lodge landmark labels)
      const mid = ((p.length / 2) | 0) & ~1;
      const lx = X(p[mid + 1]), ly = Y(p[mid]);
      const ln = lf.n.replace(' - Lower', '').replace(' - Upper', '');
      const lOff = ln === 'The Stoke' ? [0, 26] : (ln === 'Revelation Gondola' ? [-18, 16] : [0, 14]);
      g.font = `600 ${Math.max(8, 10.5 * u)}px ${LAT}`;
      g.textAlign = 'center';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(5,8,13,.92)';
      g.strokeText(ln, lx + lOff[0], ly + lOff[1]);
      g.fillStyle = '#fca5a5';
      g.fillText(ln, lx + lOff[0], ly + lOff[1]);
    }
    g.restore();

    // 6. Key Resort Landmarks (Village, Lodge, Outpost, Ripper, Stoke, Sub Peak, Mt. Mackenzie)
    const lmScreen = [];
    g.save();
    for (const lm of R.landmarks) {
      const px = X(lm.lon), py = Y(lm.lat);
      const isStart = lm.id === (Course.startId || 'stoke_top');
      const isVillage = lm.id === 'village';
      lmScreen.push({ id: lm.id, n: lm.n, e: lm.e, x: px, y: py });

      g.beginPath();
      g.arc(px, py, (isStart || isVillage ? 6.5 : 4.5) * Math.max(0.75, u), 0, Math.PI * 2);
      g.fillStyle = isStart ? rgb(SUN, 1) : (isVillage ? '#4ade80' : '#f4f7fb');
      g.fill();
      g.strokeStyle = '#05080d';
      g.lineWidth = 1.6;
      g.stroke();

      const label = `${lm.n} · ${lm.e}m`;
      g.font = `600 ${Math.max(9, 11 * u)}px ${LAT}`;
      const lmOff = {
        mt_mackenzie: [10, -10, 'left'],
        sub_peak: [0, -14, 'center'],
        stoke_top: [-10, 18, 'right'],
        ripper_top: [0, -12, 'center'],
        outpost: [0, -12, 'center'],
        lodge: [10, 16, 'left'],
        village: [10, -10, 'left'],
      }[lm.id] || [0, -10, 'center'];
      g.textAlign = lmOff[2];
      const tx = px + lmOff[0], ty = py + lmOff[1];
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(5,8,13,.92)';
      g.strokeText(label, tx, ty);
      g.fillStyle = isStart ? rgb(SUN, 1) : (isVillage ? '#86efac' : '#f4f7fb');
      g.fillText(label, tx, ty);
    }
    g.restore();

    // 7. North Arrow + Scale bar + GPS badge
    g.save();
    const nx0 = W - Math.max(28, 36 * u), ny0 = Math.max(32, 42 * u);
    g.strokeStyle = 'rgba(244,247,251,.7)';
    g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(nx0, ny0 + 14); g.lineTo(nx0, ny0 - 12); g.moveTo(nx0 - 5, ny0 - 5); g.lineTo(nx0, ny0 - 12); g.lineTo(nx0 + 5, ny0 - 5); g.stroke();
    g.fillStyle = 'rgba(244,247,251,.85)';
    g.font = `600 ${Math.max(9, 11 * u)}px ${LAT}`;
    g.textAlign = 'center';
    g.fillText('N', nx0, ny0 - 16);

    const bw = 1000 * scale;
    const bx = W - Math.max(24, 34 * u) - bw, by = H - Math.max(16, 22 * u);
    g.strokeStyle = 'rgba(244,247,251,.65)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(bx, by - 5); g.lineTo(bx, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw, by - 5); g.stroke();
    g.font = `500 ${Math.max(8, 10 * u)}px ${LAT}`;
    g.textAlign = 'right';
    g.fillText('1 KM', bx + bw, by - 8);

    g.textAlign = 'left';
    g.fillStyle = 'rgba(244,247,251,.48)';
    g.fillText('50.967°N  118.142°W · REVELSTOKE, BC', Math.max(18, 24 * u), by - 6);
    g.restore();

    g.strokeStyle = 'rgba(255,208,138,.25)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, W - 1, H - 1);

    M.cacheKey = key;
    M.baseCanvas = cv;
    M.meta = { X, Y, scale, W, H, landmarks: lmScreen };
    return M.meta;
  }

  function drawResortTopo(canvas) {
    const W = canvas.width, H = canvas.height;
    const meta = ensureResortBase(W, H);
    const g = canvas.getContext('2d');
    g.drawImage(M.baseCanvas, 0, 0);

    const R = REVELSTOKE, { X, Y } = meta, u = W / 1200;

    // Skied player trail mapped 1:1 to real GPS (lat, lon)
    const tr = M.track;
    if (tr.length > 1) {
      let vMax = 12;
      for (const p of tr) if (p[3] > vMax) vMax = p[3];
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const lw = Math.max(2.2, 3.4 * u);
      g.strokeStyle = rgb(SUN, 0.28);
      g.lineWidth = lw * 3.0;
      g.beginPath();
      for (let i = 0; i < tr.length; i++) {
        const [la, lo] = R.xzToLL(tr[i][0], tr[i][1]);
        const px = X(lo), py = Y(la);
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
      for (let i = 0; i < tr.length - 1; i++) {
        const a = tr[i], b = tr[i + 1];
        const [la0, lo0] = R.xzToLL(a[0], a[1]);
        const [la1, lo1] = R.xzToLL(b[0], b[1]);
        g.strokeStyle = rgb(vcol(a[3], 5, Math.max(16, vMax * 0.9)), 0.98);
        g.lineWidth = lw;
        g.beginPath(); g.moveTo(X(lo0), Y(la0)); g.lineTo(X(lo1), Y(la1)); g.stroke();
      }
      g.restore();
    }

    // Current skier dot (exact real GPS position)
    if (typeof Game !== 'undefined' && Game.s) {
      const [la, lo] = R.xzToLL(Game.s.p[0], Game.s.p[2]);
      const px = X(lo), py = Y(la), r = Math.max(5, 7 * u);
      g.save();
      g.fillStyle = rgb(SUN, 0.30);
      g.beginPath(); g.arc(px, py, r * 2.4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#05080d';
      g.lineWidth = 2;
      g.fillStyle = rgb(SUN, 1);
      g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
    }
  }

  function drawResortProfile(canvas) {
    const W = canvas.width, H = canvas.height, u = W / 1200, R = REVELSTOKE;
    const g = canvas.getContext('2d');
    g.fillStyle = '#070b12'; g.fillRect(0, 0, W, H);
    const padL = 64 * u, padR = 46 * u, padT = 46 * u, padB = 56 * u;
    const pW = W - padL - padR, pH = H - padT - padB;

    // Cross-section from Mt. Mackenzie (E) -> Village Base (W)
    const lmTop = R.landmarks.find(l => l.id === 'mt_mackenzie');
    const lmBot = R.landmarks.find(l => l.id === 'village');
    const N = 140;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const la = mix(lmTop.lat, lmBot.lat, t), lo = mix(lmTop.lon, lmBot.lon, t);
      pts.push([t, R.elevAtLL(la, lo), la, lo]);
    }
    const yMin = 450, yMax = 2480;
    const X = t => padL + t * pW;
    const Y = y => padT + (yMax - y) / (yMax - yMin) * pH;

    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#070d18'); sky.addColorStop(1, '#121d32');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);

    // Elevation grid
    g.font = `500 ${Math.max(8, 10 * u)}px ${LAT}`;
    g.textAlign = 'right';
    for (let y = 500; y <= 2400; y += 300) {
      const py = Y(y);
      g.strokeStyle = 'rgba(244,247,251,.08)';
      g.beginPath(); g.moveTo(padL, py); g.lineTo(W - padR, py); g.stroke();
      g.fillStyle = 'rgba(244,247,251,.48)';
      g.fillText(y + 'm', padL - 8, py + 3);
    }

    // Mountain silhouette
    g.fillStyle = '#0c1422';
    g.beginPath(); g.moveTo(padL, H - padB);
    for (const p of pts) g.lineTo(X(p[0]), Y(p[1]));
    g.lineTo(W - padR, H - padB); g.closePath(); g.fill();
    g.strokeStyle = rgb(SNOW, 0.78); g.lineWidth = 2;
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke();

    // Landmark pins along elevation profile
    for (const lm of R.landmarks) {
      const t = cl((lm.lon - lmTop.lon) / (lmBot.lon - lmTop.lon), 0, 1);
      const px = X(t), py = Y(lm.e);
      g.strokeStyle = 'rgba(244,247,251,.22)'; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(px, py); g.lineTo(px, H - padB); g.stroke(); g.setLineDash([]);
      g.fillStyle = lm.id === 'village' ? '#4ade80' : (lm.id === Course.startId ? rgb(SUN, 1) : rgb(SNOW, 0.9));
      g.beginPath(); g.arc(px, py, 4.5, 0, Math.PI * 2); g.fill();
      g.textAlign = 'center';
      g.font = `500 ${Math.max(8, 10 * u)}px ${LAT}`;
      g.fillText(lm.n, px, py - 10);
    }

    // Skier live elevation dot
    if (typeof Game !== 'undefined' && Game.s) {
      const [la, lo] = R.xzToLL(Game.s.p[0], Game.s.p[2]);
      const t = cl((lo - lmTop.lon) / (lmBot.lon - lmTop.lon), 0, 1);
      const el = R.elevAtLL(la, lo);
      g.fillStyle = rgb(SUN, 0.3); g.beginPath(); g.arc(X(t), Y(el), 11, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgb(SUN, 1); g.strokeStyle = '#05080d'; g.lineWidth = 1.6;
      g.beginPath(); g.arc(X(t), Y(el), 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    g.strokeStyle = 'rgba(255,208,138,.25)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, W - 1, H - 1);
  }

  // ---- compact live minimap in HUD
  let miniCv = null, miniFill = null, miniDist = null, miniLastT = 0;
  function drawMini() {
    if (!miniCv || typeof Course === 'undefined') return;
    const W = miniCv.width, H = miniCv.height, g = miniCv.getContext('2d');
    g.clearRect(0, 0, W, H);

    if (isResort()) {
      const R = REVELSTOKE;
      const lonA = -118.168, lonB = -118.082, latA = 50.945, latB = 50.986;
      const midLat = (latA + latB) * 0.5, midLon = (lonA + lonB) * 0.5;
      const scale = Math.min((W - 10) / ((lonB - lonA) * R.mLon), (H - 10) / ((latB - latA) * R.mLat));
      const X = lon => W * 0.5 + (lon - midLon) * R.mLon * scale;
      const Y = lat => H * 0.5 - (lat - midLat) * R.mLat * scale;

      // Subtle trails
      g.lineWidth = 0.8;
      for (const ps of R.pistes) {
        if (ps.d !== 'easy' && ps.d !== 'intermediate') continue;
        g.strokeStyle = ps.d === 'easy' ? 'rgba(74,222,128,.45)' : 'rgba(56,189,248,.32)';
        g.beginPath(); g.moveTo(X(ps.p[1]), Y(ps.p[0]));
        for (let k = 2; k < ps.p.length; k += 2) g.lineTo(X(ps.p[k + 1]), Y(ps.p[k]));
        g.stroke();
      }
      // Lifts
      g.strokeStyle = 'rgba(248,113,113,.75)'; g.lineWidth = 1.2;
      for (const lf of R.lifts) {
        g.beginPath(); g.moveTo(X(lf.p[1]), Y(lf.p[0]));
        for (let k = 2; k < lf.p.length; k += 2) g.lineTo(X(lf.p[k + 1]), Y(lf.p[k]));
        g.stroke();
      }
      // Skied track
      if (M.track.length > 1) {
        g.strokeStyle = rgb(SUN, 0.9); g.lineWidth = 1.8;
        g.beginPath();
        for (let i = 0; i < M.track.length; i++) {
          const [la, lo] = R.xzToLL(M.track[i][0], M.track[i][1]);
          if (i === 0) g.moveTo(X(lo), Y(la)); else g.lineTo(X(lo), Y(la));
        }
        g.stroke();
      }
      // Player dot + elevation readout
      if (typeof Game !== 'undefined' && Game.s) {
        const [la, lo] = R.xzToLL(Game.s.p[0], Game.s.p[2]);
        const elev = R.elevAtLL(la, lo);
        const px = X(lo), py = Y(la);
        g.fillStyle = rgb(SUN, 0.35); g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = rgb(SUN, 1); g.beginPath(); g.arc(px, py, 2.8, 0, Math.PI * 2); g.fill();
        const prog = cl((Course.summitY + R.baseElev - elev) / Math.max(1, Course.totalDrop), 0, 1);
        if (miniFill) miniFill.style.transform = `scaleX(${prog.toFixed(3)})`;
        if (miniDist) miniDist.textContent = Math.round(elev) + ' M';
      }
      return;
    }

    // Fallback for procedural single-trail mountains
    if (!Course.finishS) return;
    const sMax = Course.finishS, tmp = {};
    let xMin = 1e9, xMax = -1e9; const pts = [];
    for (let i = 0; i <= 40; i++) {
      const s = sMax * (i / 40), c = Course.at(s, tmp);
      pts.push([s, c.cx]); xMin = Math.min(xMin, c.cx - c.hw); xMax = Math.max(xMax, c.cx + c.hw);
    }
    const spanX = Math.max(260, xMax - xMin + 140), xm = (xMin + xMax) * 0.5, pad = 10;
    const X = x => W * 0.5 + (x - xm) / spanX * (W - pad * 2);
    const Y = s => pad + (s / sMax) * (H - pad * 2);
    g.strokeStyle = 'rgba(244,247,251,.22)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(X(p[1]), Y(p[0])) : g.moveTo(X(p[1]), Y(p[0]))); g.stroke();
    if (typeof Game !== 'undefined' && Game.s) {
      const s = cl(-Game.s.p[2], 0, sMax);
      g.fillStyle = rgb(SUN, 1); g.beginPath(); g.arc(X(Game.s.p[0]), Y(s), 3, 0, Math.PI * 2); g.fill();
      if (miniFill) miniFill.style.transform = `scaleX(${cl(s / sMax, 0, 1).toFixed(3)})`;
      if (miniDist) miniDist.textContent = Math.max(0, (sMax - s) / 1000).toFixed(2) + ' KM';
    }
  }

  // ---- UI modal
  let overlay = null, mapCanvas = null, titleEl = null, subEl = null, statsEl = null, actEl = null, tabTopo = null, tabProf = null, legendEl = null;
  function buildOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'trailmap';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML =
      '<div class="tm-scrim"></div>' +
      '<div class="tm-card">' +
        '<div class="tm-head">' +
          '<div class="tm-titles"><small id="tm-sub"></small><b id="tm-title"></b></div>' +
          '<div class="tm-tabs">' +
            '<button type="button" id="tm-topo" class="on"></button>' +
            '<button type="button" id="tm-prof"></button>' +
          '</div>' +
          '<button type="button" id="tm-close" aria-label="关闭">&times;</button>' +
        '</div>' +
        '<div class="tm-body"><canvas id="tm-cv" width="1200" height="620"></canvas></div>' +
        '<div class="tm-stats" id="tm-stats" hidden></div>' +
        '<div class="tm-foot">' +
          '<div class="tm-legend" id="tm-legend"></div>' +
          '<div class="tm-act" id="tm-act"></div>' +
        '</div>' +
      '</div>';
    document.getElementById('app').appendChild(overlay);
    mapCanvas = overlay.querySelector('#tm-cv');
    titleEl = overlay.querySelector('#tm-title');
    subEl = overlay.querySelector('#tm-sub');
    statsEl = overlay.querySelector('#tm-stats');
    actEl = overlay.querySelector('#tm-act');
    tabTopo = overlay.querySelector('#tm-topo');
    tabProf = overlay.querySelector('#tm-prof');
    legendEl = overlay.querySelector('#tm-legend');

    overlay.querySelector('.tm-scrim').addEventListener('click', () => M.close());
    overlay.querySelector('#tm-close').addEventListener('click', () => M.close());
    tabTopo.addEventListener('click', () => { M.mode = 'topo'; syncTabs(); renderModal(); });
    tabProf.addEventListener('click', () => { M.mode = 'profile'; syncTabs(); renderModal(); });
  }

  function syncTabs() {
    if (!tabTopo || !tabProf) return;
    tabTopo.classList.toggle('on', M.mode === 'topo');
    tabProf.classList.toggle('on', M.mode === 'profile');
    tabTopo.textContent = EN() ? 'Trail Map' : '雪场地图';
    tabProf.textContent = EN() ? 'Elevation' : '海拔剖面';
  }

  function renderModal() {
    if (!mapCanvas) return;
    if (isResort()) {
      if (M.mode === 'profile') drawResortProfile(mapCanvas);
      else drawResortTopo(mapCanvas);
    } else {
      // simple fallback message on procedural maps
      const g = mapCanvas.getContext('2d');
      g.fillStyle = '#070b12'; g.fillRect(0, 0, mapCanvas.width, mapCanvas.height);
      g.fillStyle = '#f4f7fb'; g.font = '20px ' + LAT; g.textAlign = 'center';
      g.fillText(mtnName() + ' — Switch to Revelstoke Resort for the real-world topographic map', mapCanvas.width / 2, mapCanvas.height / 2);
    }
  }

  function dropIn(lmId) {
    if (!isResort()) return;
    Course.setStartLandmark(lmId);
    // Start slightly uphill of the Village plaza so clicking Village lets you ski straight into the hotels & gondola
    if (lmId === 'village' && Course.startXZ) {
      Course.startXZ = [Course.startXZ[0] + 18, Course.startXZ[1] + 220];
    }
    M.cacheKey = '';
    M.close();
    if (typeof App !== 'undefined' && App.swap) {
      App.swap(() => {
        if (typeof Trees !== 'undefined' && Trees.reset) Trees.reset();
        Game.reset();
        M.reset();
      });
    } else {
      Game.reset();
      M.reset();
    }
  }

  function populateMeta(isFinish) {
    const elev = isResort() && Game.s ? Math.round(REVELSTOKE.elevAtXZ(Game.s.p[0], Game.s.p[2])) : 0;
    subEl.textContent = isFinish
      ? (EN() ? 'RUN COMPLETE · VILLAGE BASE 512 M' : '完滑 · 抵达山脚小镇 512 M')
      : isResort()
        ? (`REVELSTOKE, BC · 114 TRAILS · 5 LIFTS · NOW ${elev} M`)
        : (EN() ? 'TRAIL MAP' : '雪山地图');
    titleEl.textContent = mtnName();

    if (isResort()) {
      legendEl.innerHTML =
        '<span><i style="background:#4ade80"></i>' + (EN() ? 'Easy' : '绿道') + '</span>' +
        '<span><i style="background:#38bdf8"></i>' + (EN() ? 'Inter.' : '蓝道') + '</span>' +
        '<span><i style="background:#e2e8f0"></i>' + (EN() ? 'Advanced' : '黑道') + '</span>' +
        '<span><i style="background:#fbbf24"></i>' + (EN() ? 'Expert' : '双黑/野雪') + '</span>' +
        '<span><i style="background:#f87171"></i>' + (EN() ? 'Lifts' : '缆车') + '</span>';
    } else {
      legendEl.innerHTML = '<span><i class="c-lo"></i>Slow</span><span><i class="c-mid"></i>Mid</span><span><i class="c-hi"></i>Fast</span>';
    }

    if (isFinish) {
      statsEl.hidden = false;
      const items = [
        [fmtTime(Game.runT || 0), EN() ? 'TIME' : '用时'],
        [(Math.max(0, Game.dist) / 1000).toFixed(2) + ' km', EN() ? 'DISTANCE' : '距离'],
        [Math.max(0, Math.round(Game.drop || 0)) + ' m', EN() ? 'DROP' : '落差'],
        [Math.round((Game.topSpeed || 0) * 3.6) + ' km/h', EN() ? 'TOP SPEED' : '极速'],
      ];
      if (M.maxAir > 1) items.push([Math.round(M.maxAir) + ' m', EN() ? 'LONGEST AIR' : '最远飞行']);
      statsEl.innerHTML = items.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
    } else {
      statsEl.hidden = true;
      statsEl.innerHTML = '';
    }

    actEl.innerHTML = '';
    const mk = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; if (cls) b.className = cls; b.textContent = label;
      b.addEventListener('click', fn); actEl.appendChild(b);
    };
    if (isResort()) {
      mk('Sub Peak', 'ghost', () => dropIn('sub_peak'));
      mk('The Stoke', Course.startId === 'stoke_top' ? 'primary' : 'ghost', () => dropIn('stoke_top'));
      mk('North Bowl', Course.startId === 'ripper_top' ? 'primary' : 'ghost', () => dropIn('ripper_top'));
      mk('Outpost', Course.startId === 'outpost' ? 'primary' : 'ghost', () => dropIn('outpost'));
      mk('Lodge', Course.startId === 'lodge' ? 'primary' : 'ghost', () => dropIn('lodge'));
      mk('Village', Course.startId === 'village' ? 'primary' : 'ghost', () => dropIn('village'));
    }
    mk(EN() ? 'Save Map' : '保存地图', 'ghost', () => {
      try { const a = document.createElement('a'); a.download = `revelstoke-map.png`; a.href = mapCanvas.toDataURL('image/png'); a.click(); } catch (e) {}
    });
    mk(EN() ? (isFinish ? 'Ski Again' : 'Close') : (isFinish ? '再滑一次' : '返回'), 'primary', () => {
      if (isFinish) dropIn(Course.startId || 'stoke_top');
      else M.close();
    });
  }

  M.show = function (isFinish = false) {
    buildOverlay();
    M.finishOpen = !!isFinish;
    M.open = true;
    syncTabs();
    populateMeta(isFinish);
    overlay.classList.add('on');
    overlay.classList.toggle('finish', !!isFinish);
    overlay.setAttribute('aria-hidden', 'false');
    if (typeof UI !== 'undefined' && UI.state === 'run' && Game.mode === 'run') {
      Game.mode = 'hold'; M.heldGame = true;
    } else { M.heldGame = false; }
    if (typeof UI !== 'undefined' && UI.layer) UI.layer('map', true, () => M.close());
    requestAnimationFrame(() => renderModal());
  };

  M.close = function () {
    if (!M.open || !overlay) return;
    M.open = false; M.finishOpen = false;
    overlay.classList.remove('on', 'finish');
    overlay.setAttribute('aria-hidden', 'true');
    if (M.heldGame && typeof Game !== 'undefined' && Game.mode === 'hold' && !(typeof UI !== 'undefined' && UI.open)) Game.mode = 'run';
    M.heldGame = false;
    if (typeof UI !== 'undefined' && UI.layer) UI.layer('map', false);
  };

  M.toggle = () => { if (M.open) M.close(); else M.show(false); };

  M.reset = function () {
    M.track = []; M.maxAir = 0; M.airStart = null; M.sampleT = 0;
    M.lastSeed = typeof Course !== 'undefined' ? Course.seed : 0;
    if (typeof Game !== 'undefined' && Game.s) M.lastP = Game.s.p.slice();
    if (miniFill) miniFill.style.transform = 'scaleX(0)';
    drawMini();
  };

  M.tick = function (dt) {
    if (typeof Course === 'undefined' || typeof Game === 'undefined' || !Game.s) return;
    if (M.lastSeed !== Course.seed) { M.cacheKey = ''; M.reset(); }
    if (Game.mode === 'run') {
      const p = Game.s.p;
      if (Math.hypot(p[0] - M.lastP[0], p[2] - M.lastP[2]) > 60) M.reset();
      M.lastP[0] = p[0]; M.lastP[1] = p[1]; M.lastP[2] = p[2];
      if (Game.s.air && !M.airStart) M.airStart = p.slice();
      else if (!Game.s.air && M.airStart) {
        const d = Math.hypot(p[0] - M.airStart[0], p[1] - M.airStart[1], p[2] - M.airStart[2]);
        if (d > M.maxAir) M.maxAir = d;
        M.airStart = null;
      }
      M.sampleT += dt;
      if (M.sampleT >= 0.16 || !M.track.length) {
        M.sampleT = 0;
        M.track.push([p[0], p[2], p[1], Game.s.speed, Game.s.air ? 1 : 0]);
        if (M.track.length > 5000) M.track.shift();
      }
    }
    const now = performance.now();
    if (now - miniLastT > 180) { miniLastT = now; drawMini(); }
  };

  M.init = function () {
    miniCv = document.getElementById('mini-cv');
    miniFill = document.getElementById('mini-fill');
    miniDist = document.getElementById('mini-dist');
    const mini = document.getElementById('minimap');
    if (mini) mini.addEventListener('click', e => { e.stopPropagation(); M.show(false); });
    const btn = document.getElementById('map-btn');
    if (btn) btn.addEventListener('click', e => { e.stopPropagation(); M.toggle(); if (e.detail) btn.blur(); });

    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Tab' && typeof UI !== 'undefined' && (UI.state === 'run' || UI.state === 'title')) {
        e.preventDefault(); M.toggle();
      }
    });

    if (typeof App !== 'undefined' && App.onTick) App.onTick.push(M.tick);
    if (typeof App !== 'undefined' && App.onMountain) App.onMountain.push(() => { M.cacheKey = ''; M.reset(); });
    if (typeof Game !== 'undefined') Game.onFinish = () => {
      setTimeout(() => { if (Game.finished && !M.open) M.show(true); }, 1100);
    };
    if (typeof I18N !== 'undefined' && I18N.on) I18N.on(() => {
      M.cacheKey = '';
      if (M.open) { syncTabs(); populateMeta(M.finishOpen); renderModal(); }
      drawMini();
    });
  };

  return M;
})();

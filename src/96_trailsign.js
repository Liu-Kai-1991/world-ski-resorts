// ---------------------------------------------------------------- Ski Resort Trail Intersection Sign Overlay
// Detects real-world trail junctions / forks from REVELSTOKE.pistes polylines.
// As the skier approaches an intersection, displays an iconic stacked ski-resort directional sign as a temporary HUD overlay
// (green circle = easy, blue square = intermediate, black diamond = advanced, double black = expert) with live relative arrows.
const TrailSign = (() => {
  const TS = { junctions: [], ready: false, lastShown: -1, cooldown: new Map(), hideT: 0 };
  let el = null, acc = 0;

  function buildJunctions() {
    if (TS.ready || typeof REVELSTOKE === 'undefined') return;
    TS.ready = true;
    const R = REVELSTOKE;
    // Precompute named pistes in world XZ with elevation per vertex
    const named = [];
    for (const ps of R.pistes) {
      if (!ps.n || !ps.p || ps.p.length < 4) continue;
      const pts = [];
      for (let k = 0; k < ps.p.length; k += 2) {
        const [x, z] = R.llToXZ(ps.p[k], ps.p[k + 1]);
        pts.push([x, z, R.elevAtXZ(x, z)]);
      }
      named.push({ n: ps.n, d: ps.d || 'intermediate', pts });
    }

    const clusters = [];
    const DIST_TH = 55; // metres between two different named trails to count as a connected junction
    const MERGE_TH = 95; // merge nearby intersections into one sign

    // Downhill unit direction along a piste near vertex index idx
    function downhillDir(pts, idx) {
      const i0 = Math.max(0, idx - 1), i1 = Math.min(pts.length - 1, idx + 1);
      let dx = pts[i1][0] - pts[i0][0], dz = pts[i1][1] - pts[i0][1];
      if (pts[i1][2] > pts[i0][2]) { dx = -dx; dz = -dz; } // ensure pointing downhill
      const l = Math.hypot(dx, dz) || 1;
      return [dx / l, dz / l];
    }

    for (let a = 0; a < named.length; a++) {
      const pa = named[a];
      for (let b = a + 1; b < named.length; b++) {
        const pb = named[b];
        if (pa.n === pb.n) continue;
        // Sample every vertex (polylines are already simplified)
        for (let i = 0; i < pa.pts.length; i++) {
          const A = pa.pts[i];
          for (let j = 0; j < pb.pts.length; j++) {
            const B = pb.pts[j];
            const dist = Math.hypot(A[0] - B[0], A[1] - B[1]);
            if (dist > DIST_TH) continue;
            const mx = (A[0] + B[0]) * 0.5, mz = (A[1] + B[1]) * 0.5;
            const dA = downhillDir(pa.pts, i), dB = downhillDir(pb.pts, j);

            let cl = null;
            for (let k = 0; k < clusters.length; k++) {
              if (Math.hypot(clusters[k].x - mx, clusters[k].z - mz) < MERGE_TH) { cl = clusters[k]; break; }
            }
            if (!cl) {
              cl = { id: clusters.length, x: mx, z: mz, branches: new Map() };
              clusters.push(cl);
            }
            if (!cl.branches.has(pa.n)) cl.branches.set(pa.n, { n: pa.n, d: pa.d, dx: dA[0], dz: dA[1] });
            if (!cl.branches.has(pb.n)) cl.branches.set(pb.n, { n: pb.n, d: pb.d, dx: dB[0], dz: dB[1] });
            break;
          }
        }
      }
    }

    TS.junctions = clusters.map(c => ({
      id: c.id,
      x: c.x,
      z: c.z,
      branches: Array.from(c.branches.values()).slice(0, 4),
    }));
  }

  function ensureDOM() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'trailsign';
    el.setAttribute('aria-live', 'polite');
    const app = document.getElementById('app');
    if (app) app.appendChild(el);
  }

  function badgeHtml(diff) {
    if (diff === 'easy') return '<i class="ts-sym ts-easy"></i>';
    if (diff === 'intermediate') return '<i class="ts-sym ts-inter"></i>';
    if (diff === 'expert') return '<span class="ts-sym ts-exp"><b></b><b></b></span>';
    return '<i class="ts-sym ts-adv"></i>';
  }

  function arrowChar(relAngle) {
    // relAngle: radians right (+) or left (-) of skier's heading
    if (relAngle < -0.78) return '←';
    if (relAngle < -0.26) return '↖';
    if (relAngle > 0.78) return '→';
    if (relAngle > 0.26) return '↗';
    return '↑';
  }

  function showJunction(jc, vx, vz) {
    ensureDOM();
    if (!el) return;
    const fLen = Math.hypot(vx, vz) || 1;
    const fx = vx / fLen, fz = vz / fLen;
    // Right vector in XZ plane: (fx, fz) turned 90° clockwise => (-fz, fx)
    const rx = -fz, rz = fx;

    const rows = jc.branches.map(br => {
      const fwd = br.dx * fx + br.dz * fz;
      const side = br.dx * rx + br.dz * rz;
      const ang = Math.atan2(side, fwd);
      return { ...br, ang, arrow: arrowChar(ang) };
    });
    // Sort left -> straight -> right
    rows.sort((a, b) => a.ang - b.ang);

    el.innerHTML = rows.map(r => {
      const cls = r.d === 'easy' ? 'easy' : r.d === 'intermediate' ? 'inter' : 'adv';
      return `<div class="ts-row ${cls}"><span class="ts-badge">${badgeHtml(r.d)}</span><span class="ts-name">${r.n}</span><span class="ts-arr">${r.arrow}</span></div>`;
    }).join('');
    el.classList.add('on');
    TS.hideT = 4.6;
  }

  function tick(dt) {
    if (typeof Course === 'undefined' || !Course.resort || typeof Game === 'undefined' || !Game.s) {
      if (el && el.classList.contains('on')) el.classList.remove('on');
      return;
    }
    if (!TS.ready) buildJunctions();
    if (TS.hideT > 0) {
      TS.hideT -= dt;
      if (TS.hideT <= 0 && el) el.classList.remove('on');
    }
    if (Game.mode !== 'run') return;

    acc += dt;
    if (acc < 0.18) return;
    acc = 0;

    const S = Game.s, px = S.p[0], pz = S.p[2], vx = S.v[0], vz = S.v[2];
    const now = performance.now();
    let best = null, bestD = 98;
    for (let i = 0; i < TS.junctions.length; i++) {
      const jc = TS.junctions[i];
      const d = Math.hypot(jc.x - px, jc.z - pz);
      if (d < bestD) {
        const last = TS.cooldown.get(jc.id) || 0;
        if (now - last < 24000) continue;
        // Prefer junctions ahead of or right beside the skier
        const sp = Math.hypot(vx, vz);
        if (sp > 2) {
          const dot = ((jc.x - px) * vx + (jc.z - pz) * vz) / (d * sp + 1e-4);
          if (dot < -0.25 && d > 25) continue;
        }
        bestD = d;
        best = jc;
      }
    }
    if (best) {
      TS.cooldown.set(best.id, now);
      TS.lastShown = best.id;
      showJunction(best, vx, vz);
    }
  }

  TS.init = function () {
    ensureDOM();
    if (typeof App !== 'undefined' && App.onTick) App.onTick.push(tick);
    if (typeof App !== 'undefined' && App.onMountain) App.onMountain.push(() => { TS.cooldown.clear(); TS.hideT = 0; if (el) el.classList.remove('on'); });
  };
  TS.preview = function () {
    if (!TS.ready) buildJunctions();
    if (TS.junctions.length) showJunction(TS.junctions[0], Game.s ? Game.s.v[0] : 0, Game.s ? Game.s.v[2] : -1);
  };
  return TS;
})();

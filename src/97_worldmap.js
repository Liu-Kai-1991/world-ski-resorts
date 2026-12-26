// ---------------------------------------------------------------- Ski Resort Explorer: Interactive World Map Home Page
// Full-screen world atlas rendered offline on Canvas2D (no external tile dependencies).
// Users explore real GPS-pinned ski resorts across continents and click to launch straight into skiing.
const WorldMap = (() => {
  const WM = { open: false, selectedId: 'revelstoke', region: 'ALL', hoveredId: null };
  const BASE_PATH = (() => {
    try { return location.pathname.replace(/\/revelstoke\/?$/i, '').replace(/\/index\.html$/i, '').replace(/\/$/, ''); }
    catch (e) { return ''; }
  })();

  const RESORTS = [
    {
      id: 'revelstoke',
      name: 'Revelstoke Mountain Resort',
      region: 'NORTH AMERICA',
      loc: 'British Columbia, Canada',
      lat: 50.967, lon: -118.142,
      seed: 261130,
      playable: true,
      badge: 'REAL DEM · 114 TRAILS',
      stats: [['2,229 M', 'SUMMIT'], ['1,713 M', 'VERTICAL'], ['114', 'TRAILS'], ['5', 'LIFTS']],
      desc: 'Full real-world Mt. Mackenzie topography, 5 moving lift lines, base village hotels, live intersection signage, and 3D mountain zoom-out.',
    },
  ];

  // Simplified offline continent outlines [lon, lat] pairs for a crisp modern atlas map
  const LAND = [
    // North America
    [[-168,66],[-162,70],[-140,70],[-124,69],[-110,68],[-95,70],[-82,68],[-78,63],[-64,60],[-55,52],[-60,46],[-66,44],[-70,41],[-75,35],[-80,25],[-83,29],[-90,29],[-97,26],[-96,19],[-90,21],[-87,18],[-84,10],[-78,8],[-82,11],[-90,15],[-98,16],[-105,20],[-110,24],[-112,31],[-117,32],[-122,37],[-124,43],[-125,49],[-132,54],[-140,59],[-152,58],[-162,55],[-166,60]],
    // Greenland
    [[-52,60],[-43,60],[-34,66],[-22,70],[-18,77],[-26,82],[-46,83],[-64,79],[-70,75],[-58,69]],
    // South America
    [[-78,9],[-72,11],[-62,10],[-50,1],[-35,-6],[-38,-14],[-42,-23],[-48,-28],[-53,-34],[-62,-40],[-67,-50],[-68,-55],[-74,-52],[-73,-41],[-71,-30],[-71,-18],[-81,-5],[-78,3]],
    // Europe
    [[-9,37],[-9,43],[-2,43],[-4,48],[2,51],[8,54],[10,58],[5,61],[12,66],[22,70],[30,70],[36,65],[40,66],[48,68],[60,68],[60,55],[46,48],[40,46],[32,46],[28,41],[24,38],[18,40],[15,44],[10,44],[4,43],[-1,38]],
    // UK / Ireland
    [[-6,50],[1,51],[0,54],[-3,58],[-6,57],[-5,53]],
    // Africa
    [[-17,15],[-12,26],[-6,35],[4,37],[11,36],[20,32],[32,31],[36,22],[42,12],[51,12],[48,3],[41,-5],[40,-15],[35,-24],[28,-33],[18,-34],[14,-22],[11,-6],[9,4],[0,5],[-10,6],[-15,10]],
    // Asia
    [[28,41],[35,36],[42,40],[48,40],[55,44],[60,55],[60,68],[80,72],[105,74],[130,72],[152,69],[170,66],[162,56],[150,59],[140,54],[132,44],[126,38],[121,31],[120,24],[112,21],[108,16],[104,10],[101,13],[98,16],[92,22],[84,18],[78,8],[72,18],[64,25],[56,26],[50,28],[44,13],[36,20],[33,31],[28,37]],
    // Japan
    [[130,31],[133,34],[137,35],[141,38],[144,44],[141,45],[139,39],[135,35],[131,33]],
    // Australia
    [[114,-22],[122,-17],[132,-12],[141,-12],[145,-15],[152,-25],[150,-36],[141,-38],[132,-32],[122,-34],[115,-34],[113,-27]],
    // New Zealand
    [[167,-46],[172,-42],[175,-37],[178,-37],[174,-43],[170,-46]],
  ];

  let el = null, cv = null, cardEl = null, tipEl = null, pinPos = [];

  // Equirectangular-styled slight crop for better alpine focus (-170..175 lon, -55..78 lat)
  function proj(lon, lat, W, H) {
    const x = ((lon + 172) / 352) * W;
    const y = ((80 - lat) / 138) * H;
    return [x, y];
  }

  function drawMap() {
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = cv.getBoundingClientRect();
    const W = Math.max(300, Math.round(rect.width * dpr));
    const H = Math.max(200, Math.round(rect.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');

    // Deep alpine-slate ocean gradient
    const bg = g.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, W * 0.65);
    bg.addColorStop(0, '#132036');
    bg.addColorStop(1, '#070d19');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Subtle lat/lon graticule grid
    g.save();
    g.strokeStyle = 'rgba(148, 163, 184, .09)';
    g.lineWidth = Math.max(1, dpr);
    for (let lon = -150; lon <= 150; lon += 30) {
      const [x] = proj(lon, 0, W, H);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }
    for (let lat = -40; lat <= 70; lat += 20) {
      const [, y] = proj(0, lat, W, H);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    g.restore();

    // Real country boundary polygons (Natural Earth / world.geo.json)
    g.save();
    if (typeof WORLD_COUNTRIES !== 'undefined' && WORLD_COUNTRIES.length) {
      g.fillStyle = '#1b2b44';
      g.strokeStyle = 'rgba(148, 184, 218, .38)';
      g.lineWidth = Math.max(0.75, 0.9 * dpr);
      g.lineJoin = 'round';
      for (let p = 0; p < WORLD_COUNTRIES.length; p++) {
        const ring = WORLD_COUNTRIES[p];
        if (!ring || ring.length < 6) continue;
        g.beginPath();
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y] = proj(ring[i], ring[i + 1], W, H);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        g.fill();
        g.stroke();
      }
    } else {
      for (const poly of LAND) {
        g.beginPath();
        for (let i = 0; i < poly.length; i++) {
          const [x, y] = proj(poly[i][0], poly[i][1], W, H);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        g.fillStyle = '#1b2b44';
        g.fill();
        g.strokeStyle = 'rgba(125, 211, 252, .22)';
        g.lineWidth = 1.2 * dpr;
        g.stroke();
      }
    }
    g.restore();

    // Resort pins
    pinPos = [];
    const now = performance.now() * 0.001;
    for (const r of RESORTS) {
      if (WM.region !== 'ALL' && r.region !== WM.region) continue;
      const [x, y] = proj(r.lon, r.lat, W, H);
      pinPos.push({ r, x: x / dpr, y: y / dpr });
      const sel = r.id === WM.selectedId;
      const hov = r.id === WM.hoveredId;
      const rad = (sel ? 9 : (hov ? 7.5 : 6)) * dpr;

      // Animated pulse ring for playable / selected pins
      if (r.playable || sel) {
        const pulse = (now * 0.7 + (r.id === 'revelstoke' ? 0 : 0.35)) % 1;
        g.beginPath();
        g.arc(x, y, rad + pulse * 18 * dpr, 0, Math.PI * 2);
        g.strokeStyle = r.id === 'revelstoke' || sel
          ? `rgba(255, 90, 31, ${(1 - pulse) * 0.65})`
          : `rgba(56, 189, 248, ${(1 - pulse) * 0.45})`;
        g.lineWidth = 1.8 * dpr;
        g.stroke();
      }

      // Pin core
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fillStyle = sel ? '#ff5a1f' : (r.playable ? '#38bdf8' : '#64748b');
      g.fill();
      g.strokeStyle = '#f8fafc';
      g.lineWidth = (sel ? 2.5 : 1.8) * dpr;
      g.stroke();

      // Label
      g.save();
      g.font = `${sel ? '700' : '600'} ${(sel ? 12.5 : 10.5) * dpr}px "Avenir Next","SF Pro Display",system-ui,sans-serif`;
      const lbl = r.id === 'revelstoke' ? 'REVELSTOKE ★' : r.name.toUpperCase();
      const alignLeft = r.lon > -20 && r.lon < 120;
      g.textAlign = alignLeft ? 'left' : (r.lon < -100 ? 'right' : 'left');
      const ox = (alignLeft ? 13 : (r.lon < -100 ? -13 : 13)) * dpr;
      const oy = (r.id === 'tianji' ? 16 : (r.id === 'zermatt' ? -14 : 4)) * dpr;
      g.lineWidth = 3.5 * dpr;
      g.strokeStyle = 'rgba(7, 13, 25, .92)';
      g.strokeText(lbl, x + ox, y + oy);
      g.fillStyle = sel ? '#fff' : (r.playable ? '#e2e8f0' : '#94a3b8');
      g.fillText(lbl, x + ox, y + oy);
      g.restore();
    }
  }

  function renderCard() {
    if (!cardEl) return;
    const r = RESORTS.find(q => q.id === WM.selectedId) || RESORTS[0];
    const statsHtml = r.stats.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
    cardEl.innerHTML =
      `<div class="wm-badge ${r.playable ? 'live' : 'soon'}">${r.badge}</div>` +
      `<h2>${r.name}</h2>` +
      `<p class="wm-loc">${r.loc} · ${Math.abs(r.lat).toFixed(2)}°${r.lat >= 0 ? 'N' : 'S'}, ${Math.abs(r.lon).toFixed(2)}°${r.lon >= 0 ? 'E' : 'W'}</p>` +
      `<p class="wm-desc">${r.desc}</p>` +
      `<div class="wm-stats">${statsHtml}</div>` +
      `<button type="button" id="wm-launch" class="${r.playable ? '' : 'disabled'}">${r.playable ? 'SKI THIS RESORT →' : 'COMING SOON'}</button>`;
    const btn = cardEl.querySelector('#wm-launch');
    if (btn && r.playable) btn.addEventListener('click', () => WM.launch(r));
  }

  WM.launch = function (resort) {
    if (!resort || !resort.playable) return;
    try {
      const target = BASE_PATH + '/' + resort.id;
      if (location.pathname !== target) history.pushState({ resort: resort.id }, '', target);
    } catch (e) {}
    WM.hide();
    const enterOverview = () => {
      if (typeof UI !== 'undefined' && UI.state === 'title') UI.go();
      else if (typeof UI !== 'undefined' && UI.menu) UI.menu(false);
      // Default to 3D Overhead Zoom-Out view so player can pick a lift top to drop in!
      setTimeout(() => {
        if (typeof ResortProps !== 'undefined' && ResortProps.toggleZoom && Course.resort) ResortProps.toggleZoom(true, true);
      }, 120);
    };
    if (typeof Course !== 'undefined' && Course.seed !== resort.seed && typeof App !== 'undefined' && App.newMountain) {
      App.newMountain(resort.seed);
      setTimeout(enterOverview, 320);
    } else {
      enterOverview();
    }
  };

  WM.show = function () {
    buildDOM();
    WM.open = true;
    el.classList.add('on');
    el.setAttribute('aria-hidden', 'false');
    document.getElementById('app').classList.add('wm-open');
    renderCard();
    drawMap();
    if (!WM._raf) {
      const loop = () => {
        if (!WM.open) { WM._raf = 0; return; }
        drawMap();
        WM._raf = requestAnimationFrame(loop);
      };
      WM._raf = requestAnimationFrame(loop);
    }
  };

  WM.hide = function () {
    if (!el) return;
    WM.open = false;
    el.classList.remove('on');
    el.setAttribute('aria-hidden', 'true');
    const app = document.getElementById('app');
    if (app) app.classList.remove('wm-open');
  };

  function buildDOM() {
    if (el) return;
    el = document.createElement('section');
    el.id = 'world-home';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="wm-top">' +
        '<div class="wm-brand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19l6.5-11 4 6.5 3-4.5 4.5 9z"/></svg><div><b>SKI RESORT EXPLORER</b><small>GLOBAL ALPINE ATLAS</small></div></div>' +
        '<div class="wm-regions">' +
          '<button type="button" data-reg="ALL" class="on">ALL</button>' +
          '<button type="button" data-reg="NORTH AMERICA">NORTH AMERICA</button>' +
          '<button type="button" data-reg="EUROPE">EUROPE</button>' +
          '<button type="button" data-reg="ASIA">ASIA</button>' +
        '</div>' +
      '</div>' +
      '<div class="wm-stage"><canvas id="wm-cv"></canvas><div id="wm-tip"></div></div>' +
      '<div class="wm-card" id="wm-card"></div>' +
      '<div class="wm-foot">SELECT A RESORT PIN TO DROP IN · REAL-WORLD ELEVATION & TRAIL MAPS</div>';
    document.getElementById('app').appendChild(el);

    cv = el.querySelector('#wm-cv');
    cardEl = el.querySelector('#wm-card');
    tipEl = el.querySelector('#wm-tip');

    el.querySelector('.wm-regions').addEventListener('click', e => {
      const b = e.target.closest('button[data-reg]');
      if (!b) return;
      WM.region = b.dataset.reg;
      for (const q of el.querySelectorAll('.wm-regions button')) q.classList.toggle('on', q === b);
      drawMap();
    });

    const hitTest = e => {
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      let best = null, bd = 26;
      for (const p of pinPos) {
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };

    cv.addEventListener('mousemove', e => {
      const hit = hitTest(e);
      WM.hoveredId = hit ? hit.r.id : null;
      cv.style.cursor = hit ? 'pointer' : 'default';
      if (hit && tipEl) {
        tipEl.textContent = hit.r.name + (hit.r.playable ? ' · Play' : ' · Soon');
        tipEl.style.left = hit.x + 'px';
        tipEl.style.top = (hit.y - 30) + 'px';
        tipEl.classList.add('on');
      } else if (tipEl) tipEl.classList.remove('on');
    });

    cv.addEventListener('click', e => {
      const hit = hitTest(e);
      if (hit) { WM.selectedId = hit.r.id; renderCard(); drawMap(); }
    });

    addEventListener('resize', () => { if (WM.open) drawMap(); });
  }

  WM.init = function () {
    buildDOM();
    // Wire top-right globe button to reopen the World Map anytime and update URL back to /
    const homeBtn = document.getElementById('wm-home-btn');
    if (homeBtn) homeBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof UI !== 'undefined' && UI.open) UI.menu(false);
      if (typeof ResortProps !== 'undefined' && ResortProps.zoomOut) ResortProps.toggleZoom(false);
      try { const home = BASE_PATH + '/'; if (location.pathname !== home) history.pushState({}, '', home); } catch (err) {}
      WM.show();
      if (e.detail) homeBtn.blur();
    });
    addEventListener('popstate', () => {
      if (/\/revelstoke\/?$/i.test(location.pathname)) {
        WM.hide();
        if (typeof UI !== 'undefined' && UI.state === 'title') UI.go();
      } else {
        WM.show();
      }
    });
  };

  return WM;
})();

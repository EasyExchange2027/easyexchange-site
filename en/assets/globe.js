{
const box = document.querySelector('.globe-box'); if (box) {
const cv = box.querySelector('canvas'), tip = box.querySelector('.globe-tip'), ctx = cv.getContext('2d');
const C = JSON.parse(document.getElementById('globe-countries').textContent);
const STILL = document.documentElement.classList.contains('globe-still');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
const D2R = Math.PI / 180;
let tLam = null, tPhi = null, G = null, W = 0, R = 0, dpr = 1, lam = -10, phi = 22, vel = .06, drag = null, hold = 0, hover = null, t0 = performance.now();
const HOME = (() => { const c = window.EE && EE.campus && EE.campus.get(); return c && c.ll ? c.ll : [5.37, 43.3]; })(); // campus de l'étudiant (Marseille par défaut)
const arcs = [];
fetch(box.dataset.src).then(r => r.json()).then(g => {
  G = g; G.n = g.p.length / 3; G.xyz = new Float32Array(G.n * 3); G.cc = new Uint8Array(G.n);
  for (let i = 0; i < G.n; i++) { const la = g.p[i * 3] / 10 * D2R, lo = g.p[i * 3 + 1] / 10 * D2R; G.xyz[i * 3] = Math.cos(la) * Math.sin(lo); G.xyz[i * 3 + 1] = Math.sin(la); G.xyz[i * 3 + 2] = Math.cos(la) * Math.cos(lo); G.cc[i] = g.p[i * 3 + 2]; }
  G.partner = new Set(Object.keys(C));
  G.kind = new Uint8Array(G.n); for (let i = 0; i < G.n; i++) { const c = G.cc[i], code = c ? G.codes[c - 1] : ''; G.kind[i] = code === 'FRA' ? 2 : code && G.partner.has(code) ? 1 : 0; }
  G.markers = Object.entries(C).map(([code, c]) => ({code, ...c, ll: g.c[code]})).filter(m => m.ll);
  // contours des pays : chaque anneau devient une suite de vecteurs 3D unitaires (calculés une seule fois)
  if (g.poly) G.land = g.poly.map(([k, rings]) => {
    const code = k ? (k === g.fra ? 'FRA' : G.codes[k - 1]) : '';
    return {code, kind: code === 'FRA' ? 2 : code && G.partner.has(code) ? 1 : 0, rings: rings.map(r => {
      const n = r.length / 2, v = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const lo = r[i * 2] / 100 * D2R, la = r[i * 2 + 1] / 100 * D2R; v[i * 3] = Math.cos(la) * Math.sin(lo); v[i * 3 + 1] = Math.sin(la); v[i * 3 + 2] = Math.cos(la) * Math.cos(lo); }
      return v; })};
  });
  size(); requestAnimationFrame(frame);
});
let SPH = null, Z = 1, tZ = null, R0 = 0, lastTouch = 0; const ZMIN = 1, ZMAX = 5, IDLE = 10000;
const touched = () => { lastTouch = performance.now(); };
function grad() { SPH = ctx.createRadialGradient(W / 2 - R * .35, W / 2 - R * .4, R * .1, W / 2, W / 2, R); SPH.addColorStop(0, '#ffffff'); SPH.addColorStop(.65, '#f0f6fd'); SPH.addColorStop(1, '#dce8f6'); }
// zoom autour d'un point (ax, ay = décalage depuis le centre, en px) : le point sous le doigt reste sous le doigt
function setZoom(nz, ax = 0, ay = 0) {
  nz = Math.max(ZMIN, Math.min(ZMAX, nz)); if (Math.abs(nz - Z) < 1e-4) return;
  const R1 = R0 * Z, R2 = R0 * nz, ang = (d, r) => Math.asin(Math.max(-1, Math.min(1, d / r))) / D2R;
  const dl = ang(ax, R1) - ang(ax, R2), dp = ang(ay, R1) - ang(ay, R2);
  lam += dl; phi = Math.max(-60, Math.min(60, phi - dp)); if (tLam !== null) { tLam += dl; tPhi = Math.max(-60, Math.min(60, tPhi - dp)); }
  Z = nz; R = R2; grad(); zoomUI();
}
function size() { const r = box.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; cv.width = W * dpr; cv.height = W * dpr; R0 = W * .42; R = R0 * Z;
  grad(); }
addEventListener('resize', size);
function rot(x, y, z) { // rotate by lam (y axis) then phi (x axis)
  const cl = Math.cos(lam * D2R), sl = Math.sin(lam * D2R), cp = Math.cos(phi * D2R), sp = Math.sin(phi * D2R);
  const x1 = x * cl - z * sl, z1 = x * sl + z * cl;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  return [x1, y2, z2];
}
function proj(lo, la, alt = 1) { const a = la * D2R, b = lo * D2R; const p = rot(Math.cos(a) * Math.sin(b) * alt, Math.sin(a) * alt, Math.cos(a) * Math.cos(b) * alt); return [W / 2 + p[0] * R, W / 2 - p[1] * R, p[2]]; }
function slerp(a, b, t) { // great circle between lon/lat pairs
  const A = [Math.cos(a[1] * D2R) * Math.sin(a[0] * D2R), Math.sin(a[1] * D2R), Math.cos(a[1] * D2R) * Math.cos(a[0] * D2R)];
  const B = [Math.cos(b[1] * D2R) * Math.sin(b[0] * D2R), Math.sin(b[1] * D2R), Math.cos(b[1] * D2R) * Math.cos(b[0] * D2R)];
  const d = Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])) || 1e-6;
  const s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d);
  const v = [A[0] * s1 + B[0] * s2, A[1] * s1 + B[1] * s2, A[2] * s1 + B[2] * s2];
  return [Math.atan2(v[0], v[2]) / D2R, Math.asin(v[1]) / D2R, d];
}
function spawn() {
  if (!G) return; const m = G.markers[Math.floor(Math.random() * G.markers.length)];
  arcs.push({to: m.ll, code: m.code, t: 0, sp: .0045 + Math.random() * .003});
}
// ---------- pays remplis (remplace les points) ----------
// Un anneau est projeté sommet par sommet ; la partie cachée derrière le globe est rabattue sur le bord du disque,
// ce qui ferme proprement les pays coupés par l'horizon.
const GRAT = []; // graticule léger tous les 30°
for (let lo = -180; lo < 180; lo += 30) { const v = []; for (let la = -80; la <= 80; la += 4) v.push([lo, la]); GRAT.push(v); }
for (let la = -60; la <= 60; la += 30) { const v = []; for (let lo = -180; lo <= 180; lo += 4) v.push([lo, la]); GRAT.push(v); }
function drawLand(cl, sl, cp, sp) {
  const cx = W / 2, hc = hover ? hover.code : '';
  const COL = ['#c4d8ef', '#3b7bc9', '#d29a1b'], B = new Path2D();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cx, R, 0, Math.PI * 2); ctx.clip();
  for (const c of G.land) {
    const tgt = new Path2D(); // un tracé par pays : les morceaux rabattus d'un pays n'effacent pas son voisin
    for (const v of c.rings) {
      const n = v.length / 3; let vis = false, started = false;
      for (let i = 0; i < n; i++) { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2]; if (y * sp + (x * sl + z * cl) * cp > 0) { vis = true; break; } }
      if (!vis) continue;
      for (let i = 0; i < n; i++) {
        const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
        const z1 = x * sl + z * cl; let px = x * cl - z * sl, py = y * cp - z1 * sp; const pz = y * sp + z1 * cp;
        if (pz < 0) { const h = Math.hypot(px, py) || 1; px /= h; py /= h; } // rabattu sur le bord
        const X = cx + px * R, Y = cx - py * R;
        if (started) { tgt.lineTo(X, Y); B.lineTo(X, Y); } else { tgt.moveTo(X, Y); B.moveTo(X, Y); started = true; }
      }
      tgt.closePath(); B.closePath();
    }
    // bleu ciel pour les autres pays, bleu pour les partenaires, or pour la France, bleu nuit pour le pays survolé
    ctx.fillStyle = hc && c.code === hc ? '#0d2e52' : COL[c.kind]; ctx.fill(tgt);
  }
  // graticule (léger, sur l'océan comme sur les terres)
  ctx.beginPath();
  for (const line of GRAT) { let on = false; for (const [lo, la] of line) { const q = proj(lo, la); if (q[2] < 0) { on = false; continue; } on ? ctx.lineTo(q[0], q[1]) : (ctx.moveTo(q[0], q[1]), on = true); } }
  ctx.lineWidth = .7; ctx.strokeStyle = 'rgba(66,137,209,.10)'; ctx.stroke();
  ctx.lineWidth = Math.min(1.2, .45 + (Z - 1) * .15); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.stroke(B); // frontières
  ctx.restore();
}
function drawDots(cl, sl, cp, sp) {
  const ds = Math.max(1.6, R0 / 105) * Math.pow(Z, .55), NB = 4, hc = hover ? hover.code : '', paths = [];
  for (let j = 0; j < 3 * NB; j++) paths.push(new Path2D());
  const hp = new Path2D(), cx0 = W / 2;
  for (let i = 0; i < G.n; i++) {
    const x = G.xyz[i * 3], y = G.xyz[i * 3 + 1], z = G.xyz[i * 3 + 2];
    const z1 = x * sl + z * cl, z2 = y * sp + z1 * cp; if (z2 < 0) continue;
    const k = G.kind[i], band = z2 >= 1 ? NB - 1 : (z2 * NB) | 0;
    const x1 = x * cl - z * sl, y2 = y * cp - z1 * sp, sz = (k ? ds * 1.25 : ds) * (.6 + (band + .5) / NB * .4);
    const tgt = hc && k === 1 && G.codes[G.cc[i] - 1] === hc ? hp : paths[k * NB + band];
    tgt.rect(cx0 + x1 * R - sz / 2, cx0 - y2 * R - sz / 2, sz, sz);
  }
  for (let k = 0; k < 3; k++) for (let band = 0; band < NB; band++) {
    const zz = (band + .5) / NB;
    ctx.fillStyle = k === 2 ? '#d29a1b' : k === 1 ? `rgba(47,114,189,${.7 + zz * .3})` : `rgba(150,170,195,${.25 + zz * .3})`;
    ctx.fill(paths[k * NB + band]);
  }
  if (hc) { ctx.fillStyle = '#0d2e52'; ctx.fill(hp); }
}
function frame(now) {
  const dt = Math.min(50, now - t0); t0 = now;
  if (tLam !== null) { const f = 1 - Math.pow(.001, dt / 1000 * 2.2); lam += (tLam - lam) * Math.min(1, f * 3.2); phi += (tPhi - phi) * Math.min(1, f * 3.2); if (!drag && Math.abs(tLam - lam) < .01 && Math.abs(tPhi - phi) < .01) tLam = tPhi = null; }
  if (tZ !== null) { const nz = Z + (tZ - Z) * Math.min(1, dt / 90); setZoom(Math.abs(tZ - nz) < .005 ? tZ : nz); if (Z === tZ) tZ = null; }
  // zoomé et plus touché depuis 10 s : retour en douceur à la vue normale (et la rotation reprend)
  if (Z > 1.05 && tZ === null && !drag && !pinch && now - lastTouch > IDLE) { tZ = 1; tPhi = 22; tLam = lam; if (sel) { sel = null; hover = null; showTip(null); } }
  if (drag || hover || sel || now < hold || pinch || Z > 1.05 || (tZ !== null && tZ > 1.05)) vel = 0; // pause : drag, survol, 2 s après un mouvement, et tant que le globe est zoomé
  else if (!reduce && !STILL) lam += vel * dt * .3, vel += (.06 - vel) * .02;
  if (!reduce && arcs.length < 5 && Math.random() < .03) spawn();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, W);
  // sphere
  ctx.beginPath(); ctx.arc(W / 2, W / 2, R, 0, Math.PI * 2); ctx.fillStyle = SPH; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(66,137,209,.25)'; ctx.stroke();
  const cl = Math.cos(lam * D2R), sl = Math.sin(lam * D2R), cp = Math.cos(phi * D2R), sp = Math.sin(phi * D2R);
  if (G.land) drawLand(cl, sl, cp, sp); else drawDots(cl, sl, cp, sp);
  // arcs
  for (let k = arcs.length - 1; k >= 0; k--) {
    const a = arcs[k]; a.t += a.sp * dt / 16; if (a.t > 1.6) { arcs.splice(k, 1); continue; }
    const head = Math.min(1, a.t), tail = Math.max(0, a.t - .45);
    ctx.beginPath(); let started = false;
    for (let s = tail; s <= head + 1e-6; s += .02) {
      const p = slerp(HOME, a.to, s); const alt = 1 + Math.sin(Math.PI * s) * Math.min(.18, p[2] * .12);
      const q = proj(p[0], p[1], alt);
      if (q[2] < -.05) { started = false; continue; }
      started ? ctx.lineTo(q[0], q[1]) : (ctx.moveTo(q[0], q[1]), started = true);
    }
    const gr = ctx.createLinearGradient(0, 0, W, W);
    ctx.strokeStyle = `rgba(31,87,150,${a.t > 1 ? Math.max(0, 1 - (a.t - 1) / .6) : .9})`; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
    if (a.t >= 1) { const q = proj(a.to[0], a.to[1]); if (q[2] > 0) { const rr = (a.t - 1) * 40; ctx.beginPath(); ctx.arc(q[0], q[1], rr, 0, Math.PI * 2); ctx.strokeStyle = `rgba(66,137,209,${1 - (a.t - 1) / .6})`; ctx.lineWidth = 2; ctx.stroke(); } }
    else { const p = slerp(HOME, a.to, head), alt = 1 + Math.sin(Math.PI * head) * Math.min(.18, p[2] * .12), q = proj(p[0], p[1], alt); if (q[2] > 0) { ctx.beginPath(); ctx.arc(q[0], q[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = '#1f5796'; ctx.fill(); } }
  }
  // home marker
  const h = proj(HOME[0], HOME[1]);
  if (h[2] > 0) { ctx.beginPath(); ctx.arc(h[0], h[1], 5, 0, Math.PI * 2); ctx.fillStyle = '#d29a1b'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  // markers
  G.vis = [];
  for (const m of G.markers) {
    const q = proj(m.ll[0], m.ll[1]); if (q[2] < .15 || q[0] < -10 || q[1] < -10 || q[0] > W + 10 || q[1] > W + 10) continue;
    G.vis.push([m, q]);
    const big = hover === m;
    ctx.beginPath(); ctx.arc(q[0], q[1], (big ? 7 : 3.4) * (1 + (Z - 1) * .18), 0, Math.PI * 2);
    ctx.fillStyle = m.t ? '#1f5796' : '#fff'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = m.t ? '#fff' : '#4289d1'; ctx.stroke();
  }
  if (hover) {
    const q = proj(hover.ll[0], hover.ll[1]);
    if (q[2] < .15) { hover = null; sel = null; showTip(null); }
    else { const hw = tip.offsetWidth / 2 + 4, vw = document.documentElement.clientWidth, bl = box.getBoundingClientRect().left; tip.style.left = Math.max(hw - bl, Math.min(vw - bl - hw, q[0])) + 'px'; tip.style.top = q[1] + 'px'; }
  }
  requestAnimationFrame(frame);
}
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const pick = (p, rad) => { let best = null, bd = rad; if (G && G.vis) for (const [m, q] of G.vis) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = m; } } return best; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const go = m => location.href = 'temoignages/#c-' + m.s;
let sel = null; // pays sélectionné au doigt (1er toucher = aperçu, 2e = ouvrir)
function showTip(m, touch) {
  if (!m) { tip.style.opacity = 0; tip.classList.remove('on'); return; }
  tip.innerHTML = `${esc(m.n)}<small>${m.u} universit${m.u > 1 ? 'ies' : 'y'}${m.t ? ' · ' + m.t + ' testimonial' + (m.t > 1 ? 's' : '') : ''}</small>` + (touch ? '<b>See the country →</b>' : '');
  tip.style.opacity = 1; tip.classList.toggle('on', !!touch);
}
tip.addEventListener('click', () => { if (sel) go(sel); });
const pts = new Map(); let pinch = null;
const mid = () => { const [a, b] = [...pts.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; };
cv.addEventListener('pointerdown', e => {
  touched(); pts.set(e.pointerId, pos(e));
  if (pts.size === 2) { const m = mid(); pinch = {d: m[2] || 1, z: Z}; drag = null; tZ = null; if (sel) { sel = null; hover = null; showTip(null); } return; }

  if (!e.isPrimary) return;
  tLam = lam; tPhi = phi; drag = {p: pos(e), lam, phi, moved: 0, touch: e.pointerType !== 'mouse', id: e.pointerId};
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
});
cv.addEventListener('pointermove', e => {
  touched(); const p = pos(e); if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
  if (pinch && pts.size === 2) { const m = mid(); setZoom(pinch.z * m[2] / pinch.d, m[0] - W / 2, m[1] - W / 2); return; }
  if (drag && e.pointerId === drag.id) {
    const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1]; drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    if (drag.moved < (drag.touch ? 8 : 4)) return; // petit tremblement du doigt = toucher, pas rotation
    const k = 180 / (Math.PI * R); // le point sous le doigt suit le doigt
    tLam = drag.lam - dx * k; tPhi = Math.max(-60, Math.min(60, drag.phi + dy * k)); // haut/bas incline le globe, au doigt aussi
    if (sel) { sel = null; hover = null; showTip(null); }
    return;
  }
  if (e.pointerType !== 'mouse' || drag) return;
  const best = pick(p, 18);
  hover = best; cv.style.cursor = best ? 'pointer' : 'grab'; showTip(best, false);
});
function end(e, cancelled) {
  pts.delete(e.pointerId);
  if (pinch) { if (pts.size < 2) { pinch = null; hold = performance.now() + 2000; } return; }
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag, moved = cancelled || d.moved > (d.touch ? 10 : 6); drag = null;
  hold = performance.now() + 2000; // pause 2 s pour laisser regarder la zone
  if (moved) return;
  if (!d.touch) { if (hover) go(hover); else if (G) spawn(); return; }
  const m = pick(pos(e), Math.max(30, R * .1)); // zone de toucher large au doigt
  if (m && m === sel) return go(m);
  sel = m; hover = m; showTip(m, true);
  if (!m && G) spawn();
}
cv.addEventListener('pointerup', e => end(e, false));
cv.addEventListener('pointercancel', e => end(e, true));
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; showTip(null); } });
cv.addEventListener('wheel', e => {
  const nz = Z * Math.exp(-e.deltaY * .0015);
  if ((e.deltaY > 0 && Z <= ZMIN) || (e.deltaY < 0 && Z >= ZMAX)) return; // au bout du zoom, la page défile normalement
  e.preventDefault(); touched(); const p = pos(e); tZ = null; setZoom(nz, p[0] - W / 2, p[1] - W / 2); hold = performance.now() + 2000;
}, {passive: false});
// boutons + / − discrets
const zb = box.querySelector('.globe-zoom');
function zoomUI() { if (!zb) return; zb.querySelector('[data-z="-1"]').disabled = Z <= ZMIN + .01; zb.querySelector('[data-z="1"]').disabled = Z >= ZMAX - .01; box.classList.toggle('zoomed', Z > 1.05); }
if (zb) zb.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; touched(); tZ = Math.max(ZMIN, Math.min(ZMAX, (tZ || Z) * (b.dataset.z === '1' ? 1.8 : 1 / 1.8))); if (tZ < 1.05) tZ = 1; hold = performance.now() + 2000; });
}
}

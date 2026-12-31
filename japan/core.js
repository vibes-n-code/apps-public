"use strict";
// The trip app. This page holds no trip details: it reads trip.json, places.json, maps/ and photos/
// from a private repository. See ../common/store.js.
const DATA = { trip: null, places: null, stops: [] };
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const date = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const md = s => MON[date(s).getMonth()] + " " + date(s).getDate();
const dow = s => DOW[date(s).getDay()] + " " + md(s);
const range = (a, b) => date(a).getMonth() === date(b).getMonth() ? md(a) + "–" + date(b).getDate() : md(a) + " – " + md(b);
const nights = s => Math.round((date(s.checkOut) - date(s.checkIn)) / 864e5);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function today() {
  const q = new URLSearchParams(location.search).get("date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(q || "")) return q;
  const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
// Joins each place with its hotel and its days. A day belongs to the place where the night is spent.
function load(trip, places) {
  DATA.trip = trip; DATA.places = places;
  DATA.stops = places.stops.map(p => ({ ...p, hotel: trip.stays.find(s => s.id === p.stay) })).filter(p => p.hotel);
  for (const s of DATA.stops) s.days = [];
  for (const d of trip.days) {
    const at = DATA.stops.filter(s => s.hotel.checkIn <= d.date);
    (at[at.length - 1] || DATA.stops[0]).days.push(d);
  }
}
function when() {
  const t = today(), { start, end } = DATA.trip, n = Math.round((date(start) - date(t)) / 864e5);
  if (t < start) return { n, label: n === 1 ? "day to go" : "days to go", stop: 0, before: true };
  const i = DATA.stops.findIndex(s => s.days.some(d => d.date === t));
  if (t <= (DATA.trip.homeBy || end)) return { n: 1 - n, label: "day " + (1 - n), stop: i < 0 ? DATA.stops.length - 1 : i, day: t };
  return { n: 0, label: "Home again", stop: 0, after: true };
}
const mapsUrl = q => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
const TAG = { todo: "to book", maybe: "maybe" };
const tag = s => TAG[s] ? ` <span class="tag ${s}">${TAG[s]}</span>` : "";
const plan = (d, between = "") => `<section class="day${d.date === today() ? " is-today" : ""}"><h4>${d.date === today() ? "Today, " : ""}${esc(dow(d.date))}<span>${esc(d.title)}</span></h4>${between}
  <ul>${d.items.map(i => `<li>${i.time ? `<b>${esc(i.time)}</b> ` : ""}${esc(i.t)}${tag(i.status)}</li>`).join("")}${d.sleep ? `<li><b>Night</b> ${esc(d.sleep)}</li>` : ""}</ul></section>`;
// What you need at the front desk. The first three rows and anything still missing always show; the rest folds away.
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const COPY = icon('<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M5.5 15.5h-.3a1.7 1.7 0 0 1-1.7-1.7V5.2a1.7 1.7 0 0 1 1.7-1.7h8.6a1.7 1.7 0 0 1 1.7 1.7v.3"/>'), TICK = icon('<path d="M5 12.8l4.6 4.7L19.5 7"/>');
const infoRow = r => `<div class="${r.need ? "need" : ""}"><dt>${esc(r.k)}</dt><dd>${r.tel ? `<a href="tel:${esc(r.tel)}">${esc(r.v)}</a>` : r.mail ? `<a href="mailto:${esc(r.mail)}">${esc(r.v)}</a>` : `<span>${esc(r.v)}</span>`}${r.copy ? `<button class="copy" data-copy="${esc(r.v)}" aria-label="Copy ${esc(r.k)}">${COPY}</button>` : ""}</dd></div>`;
function info(s) {
  const all = s.info || [], top = all.filter((r, i) => i < 3 || r.need), rest = all.filter(r => !top.includes(r));
  return all.length ? `<dl class="info">${top.map(infoRow).join("")}</dl>${rest.length ? `<details class="more"><summary>Phone, address and more</summary><dl class="info">${rest.map(infoRow).join("")}</dl></details>` : ""}` : "";
}
const hotel = s => `<div class="stay"><div class="hotel"><div><b>${esc(s.hotel.name)}</b>${tag(s.hotel.status)}<p>${esc([s.hotel.room, /^none/i.test(s.hotel.meals || "") ? "" : s.hotel.meals].filter(Boolean).join(". ") || s.hotel.details)}</p>${/^https:/.test(s.hotel.url || "") ? `<a class="site" href="${esc(s.hotel.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(s.hotel.name)} website">Website</a>` : ""}</div><a href="${esc(mapsUrl(s.hotel.map))}" target="_blank" rel="noopener noreferrer">Directions</a></div>${info({ info: [...(s.hotel.info || []), ...[["Cost", s.hotel.cost], ["Cancel", s.hotel.cancel], ["Good to know", s.hotel.room || s.hotel.meals ? s.hotel.details : ""]].filter(r => r[1]).map(([k, v]) => ({ k, v }))] })}</div>`;
async function copy(b) {
  try { await navigator.clipboard.writeText(b.dataset.copy); b.innerHTML = TICK; b.classList.add("ok"); }
  catch { getSelection().selectAllChildren(b.previousElementSibling); b.textContent = "Selected"; }
  const said = b.dataset.said ||= b.getAttribute("aria-label"); b.setAttribute("aria-label", b.classList.contains("ok") ? "Copied" : "Selected");
  clearTimeout(b.later); b.later = setTimeout(() => { b.innerHTML = COPY; b.classList.remove("ok"); b.setAttribute("aria-label", said); }, 1600);
}
const facts = s => s.history.map(([h, p]) => `<div class="fact"><h4>${esc(h)}</h4><p>${esc(p)}</p></div>`).join("");

// Hides a place name where it would sit on top of another. The first ones win, and the hotel always shows.
// Pictures count as obstacles too: a label under one can't be read.
function unclutter(els, solid = []) {
  const kept = [], hit = (a, b) => a.left < b.right + 2 && b.left < a.right + 2 && a.top < b.bottom && b.top < a.bottom;
  const boxes = els.map(e => e.getBoundingClientRect()), pts = solid.map(d => ({ d, b: d.getBoundingClientRect() }));
  els.forEach((e, i) => { const ok = e.parentNode.classList.contains("home") || !kept.some(k => hit(k, boxes[i])) && !pts.some(p => p.d.parentNode !== e.parentNode && hit(p.b, boxes[i])); if (ok) kept.push(boxes[i]); e.style.opacity = ok ? "" : 0; });
}

// ---- Pictures ----
// Private files are fetched once with the key, then kept on the phone so they show without signal.
const FILES = window.INLINE || {}, got = {};
function file(path) {
  if (FILES[path]) return Promise.resolve(FILES[path]);
  return got[path] ||= grab(path).then(async r => URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: "image/webp" }))).catch(e => { delete got[path]; throw e; });
}
// A changed picture needs a new name, since the copy on the phone is never fetched again.
const BOX = "japan2-files";
async function grab(path) {
  const url = `https://api.github.com/repos/${store.repo}/contents/${store.dir}/${path}`, box = await caches.open(BOX).catch(() => null);
  let r = await box?.match(url);
  if (!r) {
    r = await fetch(url, { headers: { Accept: "application/vnd.github.raw+json", Authorization: "Bearer " + store.key } });
    if (!r.ok) throw new Error(r.status);
    await box?.put(url, r.clone()).catch(() => {});
  }
  return r;
}
// Saves every map and picture ahead of time, one by one, so the whole trip works without signal.
async function stock() {
  const P = DATA.places, names = new Set(Object.keys(P.maps).map(m => "maps/" + m));
  for (const s of P.stops) { names.add("photos/" + s.id + "-now"); if (s.then) { names.add("photos/" + s.id + "-then"); if (s.then.match) names.add("photos/" + s.then.match); } for (const p of s.spots) if (p.photo) names.add("photos/" + p.photo); }
  // A missing file is skipped. No signal ends it, and it starts again when the signal is back.
  for (const n of names) try { await grab(n + ".webp"); } catch (e) { if (!/^\d+$/.test(e.message)) return; }
}
const pic = (key, alt = "", cls = "") => `<img class="${cls}" data-pic="${esc(key || "")}" alt="${esc(alt)}">`;
// Who made each picture, folded away at the end of a page
const credits = () => `<details class="credits"><summary>Picture and map credits</summary><p>Maps © OpenStreetMap contributors, Overture Maps.</p><ul>${(DATA.places.credits || []).map(c => `<li>${esc(c.what)}: ${c.src ? `<a href="${esc(c.src)}" target="_blank" rel="noopener noreferrer">${esc(c.by)}</a>` : esc(c.by)}, ${esc(c.lic)}</li>`).join("")}</ul></details>`;
function fill(root) {
  for (const im of $$("img[data-pic]", root)) {
    const k = im.dataset.pic; im.removeAttribute("data-pic");
    if (k) file("photos/" + k + ".webp").then(u => { im.src = u; im.classList.add("in"); }).catch(() => { im.classList.add("none"); im.dataset.miss = k; });
  }
}
// Another try for pictures that failed to load
function refill() { for (const im of $$("img[data-miss]")) { im.dataset.pic = im.dataset.miss; im.removeAttribute("data-miss"); im.classList.remove("none"); } fill(document); }

// ---- Map ----
// A small canvas map: one relief map of Japan with detailed local maps laid on top. World units are
// Mercator, 0 to 1 across the globe.
// All of Japan, and how far past it the map can be dragged
const JAPAN = [122.5, 24, 146.5, 45.7], REACH = [121, 22, 148.5, 47], CLEAR = { t: 120, b: 282, l: 6, r: 6 };
const mx = lon => (lon + 180) / 360, my = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
// Half and quarter size copies of a map, so zooming out never has to squeeze the full picture on every frame
function shrink(im) {
  const all = [im]; let w = im.naturalWidth, h = im.naturalHeight;
  for (let i = 0; i < 2; i++) { const c = document.createElement("canvas"), g = (w = w >> 1, h = h >> 1, c.width = w, c.height = h, c.getContext("2d")); g.imageSmoothingQuality = "high"; g.drawImage(all[i], 0, 0, w, h); all.push(c); }
  return all;
}
class TripMap {
  constructor(cv, { pad = {}, still = false, over = null, onmove = () => {}, onzoom = () => {}, line = "#fff", done = "#ffd84a" } = {}) {
    Object.assign(this, { cv, pad, still, over, onmove, onzoom, line, done, cx: mx(137.6), cy: my(35.8), k: 40000, layers: [], lost: new Set(), prog: 1, leg: -1 });
    this.g = cv.getContext("2d");
    this.route = DATA.places.route.map(l => l.map(([a, b]) => [mx(a), my(b)]));
    this.ro = new ResizeObserver(() => { this.size(); this.view && this.jump(this.view); this.draw(); }); this.ro.observe(cv);
    this.size();
    if (!still) this.touch();
  }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 3); this.w = r.width; this.h = r.height; this.full = d; this.d = 0; this.fine(); }
  // Two dots per point while it moves, every dot the screen has when it rests
  fine() { const d = this.moving ? Math.min(this.full, 2) : this.full; if (d === this.d) return; this.d = d; this.cv.width = this.w * d; this.cv.height = this.h * d; }
  add(name) {
    if (this.layers.some(l => l.name === name)) return;
    const b = DATA.places.maps[name], l = { name, x: mx(b[0]), y: my(b[3]), w: mx(b[2]) - mx(b[0]), h: my(b[1]) - my(b[3]), im: new Image(), t0: 0 };
    this.layers.push(l); this.layers.sort((a, b) => b.w - a.w);
    file("maps/" + name + ".webp").then(u => { l.im.src = u; return l.im.decode().catch(e => { if (!l.im.naturalWidth) throw e; }); }).then(() => { l.cut = shrink(l.im); l.t0 = performance.now(); l.ok = true; this.loop(); }).catch(() => { this.layers = this.layers.filter(x => x !== l); this.lost.add(name); });
  }
  retry() { const again = [...this.lost]; this.lost.clear(); again.forEach(n => this.add(n)); }
  // Keeps the picture edge to edge: no farther out than all of Japan, and no farther to the side than the seas around it
  least() {
    const all = Object.values(DATA.places.maps), m = all.reduce((a, b) => b[2] - b[0] > a[2] - a[0] ? b : a); this.edge = [mx(m[0]), my(m[3]), mx(m[2]), my(m[1])];
    const [x, y, X, Y] = this.edge, [a, b, c, d] = JAPAN;
    return Math.max(this.w / (X - x), this.h / (Y - y), Math.min((this.w - CLEAR.l - CLEAR.r) / (mx(c) - mx(a)), Math.max(1, this.h - CLEAR.t - CLEAR.b) / (my(b) - my(d))));
  }
  limit() {
    this.k = Math.max(this.k, this.least());
    const hold = (c, lo, hi) => lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, c)), k = this.k, W = this.w / 2, H = this.h / 2, [x, y, X, Y] = this.edge, [a, b, c, d] = REACH;
    this.cx = hold(hold(this.cx, mx(a) + (W - CLEAR.l) / k, mx(c) - (W - CLEAR.r) / k), x + W / k, X - W / k);
    this.cy = hold(hold(this.cy, my(d) + (H - CLEAR.t) / k, my(b) - (H - CLEAR.b) / k), y + H / k, Y - H / k);
  }
  // Loads each finer map as it comes into view and grows large enough to show
  want() {
    for (const [n, b] of Object.entries(DATA.places.maps)) {
      if (this.lost.has(n) || this.layers.some(l => l.name === n) || (b[2] - b[0]) / 360 * this.k < this.w * .35) continue;
      const [x, y] = this.xy([b[0], b[3]]), [X, Y] = this.xy([b[2], b[1]]); if (x < this.w && y < this.h && X > 0 && Y > 0) this.add(n);
    }
  }
  // A view is {at: [lon, lat], z: degrees of longitude across} or {box: [w, s, e, n]}
  frame(v) {
    const p = { t: 0, r: 0, b: 0, l: 0, ...(v.pad || this.pad) }, W = this.w - p.l - p.r, H = this.h - p.t - p.b;
    let x, y, k;
    if (v.box) { const [a, b, c, d] = v.box; x = (mx(a) + mx(c)) / 2; y = (my(b) + my(d)) / 2; k = Math.min(W / (mx(c) - mx(a)), H / (my(b) - my(d)), W / (.011 / 360)); }
    else { x = mx(v.at[0]); y = my(v.at[1]); k = Math.min(W, H * 1.15) / (v.z / 360); }
    return { x: x + (p.r - p.l) / 2 / k, y: y + (p.b - p.t) / 2 / k, k };
  }
  jump(v) { this.view = v; const f = this.frame(v); this.cx = f.x; this.cy = f.y; this.k = f.k; this.draw(); }
  fly(v, ms) {
    this.view = v; const a = { x: this.cx, y: this.cy, k: this.k }, b = this.frame(v);
    if (calm.matches) return this.jump(v);
    // Pull back far enough to see both ends, travel, then drop in
    const far = Math.hypot(b.x - a.x, b.y - a.y), la = Math.log(a.k), lb = Math.log(b.k), top = Math.min(la, lb, Math.log(this.w / Math.max(far * 1.6, 1e-9)));
    const dip = Math.max(0, Math.min(la, lb) - top), T = ms || 900 + dip * 420 + Math.abs(la - lb) * 160, t0 = performance.now(), id = this.id = {};
    const step = now => {
      if (this.id !== id) return;
      const t = Math.min(1, (now - t0) / T), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const L = la + (lb - la) * e - dip * Math.sin(Math.PI * e), k = Math.exp(L);
      const m = dip ? e : Math.abs(la - lb) < .01 ? e : (1 / a.k - 1 / k) / (1 / a.k - 1 / b.k);
      this.cx = a.x + (b.x - a.x) * m; this.cy = a.y + (b.y - a.y) * m; this.k = k; this.soon();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // While the map moves: one draw per frame however many fingers report, then a sharper one when it rests
  soon() {
    this.moving = true; clearTimeout(this.rest); this.rest = setTimeout(() => { this.moving = false; this.draw(); }, 140);
    this.due ||= requestAnimationFrame(() => { this.due = 0; this.draw(); });
  }
  loop() { this.soon(); if (this.layers.some(l => l.ok && performance.now() - l.t0 < 400)) requestAnimationFrame(() => this.loop()); }
  at(x, y) { return [(x - this.cx) * this.k + this.w / 2, (y - this.cy) * this.k + this.h / 2]; }
  xy(p) { return this.at(mx(p[0]), my(p[1])); }
  // Draws the route up to one leg, with that leg partly drawn
  trace(leg) {
    const from = this.leg; this.leg = leg; this.prog = 1; const id = this.tr = {};
    if (leg < 0 || leg === from || calm.matches) return this.draw();
    this.prog = 0; const t0 = performance.now();
    const step = n => { if (this.tr !== id) return; this.prog = Math.min(1, (n - t0) / 900); this.soon(); if (this.prog < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
  draw() {
    if (!this.w) return; this.limit(); this.fine(); const { g, d, w, h, k } = this;
    g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.fillStyle = "#0a2a3e"; g.fillRect(0, 0, w, h);
    this.want();
    let show = [];
    for (const l of this.layers) {
      if (!l.ok) continue;
      const [x, y] = this.at(l.x, l.y), W = l.w * k, H = l.h * k; if (x > w || y > h || x + W < 0 || y + H < 0) continue;
      const a = (l === this.layers[0] ? 1 : Math.max(0, Math.min(1, (W - w * .35) / (w * .55)))) * (calm.matches ? 1 : Math.min(1, (performance.now() - l.t0) / 350)); if (!a) continue;
      // A map that fills the screen, soft edges aside, hides the ones below it
      if (a === 1 && x + W * .13 <= 0 && y + H * .13 <= 0 && x + W * .87 >= w && y + H * .87 >= h) show = [];
      show.push([l, x, y, W, H, a]);
    }
    g.imageSmoothingQuality = this.moving ? "low" : "high";
    for (const [l, x, y, W, H, a] of show) {
      // Only the part on screen, from the smallest copy that is still sharp
      const im = l.cut.findLast(c => (c.naturalWidth || c.width) >= W * d) || l.im, r = (im.naturalWidth || im.width) / W, q = (im.naturalHeight || im.height) / H;
      const X = Math.max(x, -2), Y = Math.max(y, -2), R = Math.min(x + W, w + 2) - X, B = Math.min(y + H, h + 2) - Y;
      g.globalAlpha = a; g.drawImage(im, (X - x) * r, (Y - y) * q, R * r, B * q, X, Y, R, B);
    }
    g.globalAlpha = 1; g.lineJoin = g.lineCap = "round";
    const near = k > 700000 ? .55 : 1;
    const arrows = [];
    this.route.forEach((r, i) => {
      const on = i <= this.leg, n = i === this.leg ? Math.max(2, Math.ceil(r.length * this.prog)) : r.length;
      // Keep to one side of the track, like traffic, so there and back stay two separate lines
      const q = r.map(p => this.at(p[0], p[1])), side = k > 700000 ? 0 : 4, way = j => { const a = q[Math.max(0, j - 4)], b = q[Math.min(q.length - 1, j + 4)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
      const o = q.map(([x, y], j) => { const a = way(j), s = side * Math.min(1, j / 3, (q.length - 1 - j) / 3); return [x - Math.sin(a) * s, y + Math.cos(a) * s]; });
      const line = m => { g.beginPath(); for (let j = 0; j < m; j++) j ? g.lineTo(...o[j]) : g.moveTo(...o[j]); };
      g.globalAlpha = near;
      line(r.length); g.strokeStyle = "rgba(4,20,32,.55)"; g.lineWidth = 6; g.setLineDash([]); g.stroke();
      g.strokeStyle = this.line; g.lineWidth = 2.5; g.setLineDash([1, 6]); g.stroke(); g.setLineDash([]);
      if (on) { line(n); g.strokeStyle = this.done; g.lineWidth = 3.5; g.stroke(); }
      arrows.push([o, on && this.prog === 1 || i < this.leg]);
    });
    // Arrowheads show which way you travel. Long legs get more than one, very short ones none.
    for (const [o, on] of arrows) {
      let len = 0; const run = o.map((p, j) => len += j ? Math.hypot(p[0] - o[j - 1][0], p[1] - o[j - 1][1]) : 0); if (len < 44) continue;
      const n = Math.max(1, Math.min(6, Math.round(len / 95)));
      for (let i = 0; i < n; i++) {
        const want = len * (i + .5) / n, j = run.findIndex(d => d >= want), [x, y] = o[j]; if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
        const a = o[Math.max(0, j - 3)], b = o[Math.min(o.length - 1, j + 3)];
        g.save(); g.translate(x, y); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -7.5); g.lineTo(-3, 0); g.lineTo(-6, 7.5); g.closePath();
        g.lineWidth = 4; g.strokeStyle = "rgba(4,20,32,.85)"; g.stroke(); g.fillStyle = on ? this.done : this.line; g.fill(); g.restore();
      }
    }
    g.globalAlpha = 1; this.onmove(this);
  }
  // Drag, pinch, wheel and double tap. Pins and the clear part of the tray sit above the canvas, so gestures
  // that begin on them count too. `dragged` tells a drag from a tap.
  touch() {
    const P = new Map(), c = this.cv; let gap = 0, start = null, tap = null;
    const spot = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const spread = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const zoom = (f, x, y) => { const k = Math.max(this.least(), Math.min(14e6, this.k * f)); f = k / this.k; x -= this.w / 2; y -= this.h / 2; this.cx += x / this.k * (1 - 1 / f); this.cy += y / this.k * (1 - 1 / f); this.k = k; this.onzoom(f); };
    const step = (x, y) => { const id = this.id = {}, t0 = performance.now(); let was = 0; const go = n => { if (this.id !== id) return; const t = Math.min(1, (n - t0) / 260), e = 1 - (1 - t) ** 3; zoom(2 ** (e - was), x, y); was = e; this.soon(); if (t < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); };
    const clear = e => !e.target.closest(".tray"), bare = e => e.target === c || e.target.classList.contains("gap");
    const down = e => { if (e.button || !clear(e)) return; if (P.size) this.id = null; this.dragged = P.size > 0; P.set(e.pointerId, spot(e)); start = P.size === 1 ? spot(e) : null; if (P.size === 2) gap = spread(); if (e.target === c) c.setPointerCapture(e.pointerId); };
    const move = e => {
      const o = P.get(e.pointerId); if (!o) return; const n = spot(e), s = P.size;
      if (start && Math.hypot(n[0] - start[0], n[1] - start[1]) < 10) return;
      if (start) { start = null; this.id = null; this.dragged = true; if (e.target !== c) c.setPointerCapture(e.pointerId); }
      this.cx -= (n[0] - o[0]) / s / this.k; this.cy -= (n[1] - o[1]) / s / this.k; P.set(e.pointerId, n);
      if (s === 2) { const q = spread(), [a, b] = [...P.values()]; zoom(q / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = q; }
      this.soon();
    };
    const up = e => {
      if (!P.delete(e.pointerId)) return; if (P.size === 2) gap = spread();
      if (e.type !== "pointerup" || !start || !bare(e)) return void (tap = null);
      const n = spot(e); if (tap && e.timeStamp - tap.t < 320 && Math.hypot(n[0] - tap.at[0], n[1] - tap.at[1]) < 30) { tap = null; step(...n); } else tap = { t: e.timeStamp, at: n };
    };
    const wheel = e => { if (!clear(e)) return; e.preventDefault(); this.id = null; zoom(Math.exp(-e.deltaY * .002), ...spot(e)); this.soon(); };
    for (const el of [c, ...(this.over || [])]) {
      el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      el.addEventListener("wheel", wheel, { passive: false });
    }
  }
  end() { this.id = this.tr = null; clearTimeout(this.rest); cancelAnimationFrame(this.due); this.ro.disconnect(); }
}

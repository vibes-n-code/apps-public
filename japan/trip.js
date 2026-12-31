"use strict";
// One trip, two ways to see it. The map is the main screen: swipe the photo cards to travel the route, tap a
// place to fly in. Plan shows the same stops day by day, photos first. Switching keeps your place.
// Only for places with a real old photograph
function wipe(s) {
  if (!s.then) return "";
  return `<h3>Then and now</h3><div class="wipe" style="--x:50%;--c:${esc(s.color)};--at:${esc(s.then.at || "50%")}">${pic(s.then.match || s.id + "-now", s.name + " now", "now")}${pic(s.id + "-then", s.then.cap, "then")}
    <span class="yr old">${esc(s.then.year)}</span><span class="yr new">${esc(s.now)}</span><i class="bar"></i>
    <input type="range" min="0" max="100" value="50" step="0.5" aria-label="Slide between ${esc(s.then.year)} and now"></div>
    <p class="cap">${esc(s.then.cap)}${s.then.credit ? ` <small>${esc(s.then.credit)}</small>` : ""}</p>`;
}
function dayList(S) {
  const shots = d => { const p = S.flatMap((s, i) => s.spots.map((p, j) => ({ ...p, i, j }))).filter(p => p.photo && p.day === d.date); return p.length ? `<div class="shots n${Math.min(p.length, 4)}">${p.map(p => `<button data-stop="${p.i}" data-j="${p.j}" aria-label="${esc(p.n)}, show on the map">${pic(p.photo)}<b>${esc(p.n)}</b></button>`).join("")}</div>` : ""; };
  return S.map((s, i) => `<section class="leg" data-i="${i}" style="--c:${esc(s.color)}">
    <button class="hero" data-stop="${i}">${pic(s.id + "-now", s.name)}<span class="t"><em class="no">${i + 1}</em><b>${esc(s.name)}</b><small>${esc(range(s.hotel.checkIn, s.hotel.checkOut))} · ${esc(s.hotel.name)}${tag(s.hotel.status)}</small><i>Map and history</i></span></button>
    <div class="date">${hotel(s)}</div>
    ${s.days.map(d => `<div class="date" data-date="${esc(d.date)}">${plan(d, shots(d))}</div>`).join("")}</section>`).join("");
}
// The bar at the bottom. A new section is one more line here and its own part of the page.
const TABS = [
  ["map", "Map", '<path d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5zM9 3.5V18M15 6v14.5"/>'],
  ["list", "Plan", '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 2.8v4M16 2.8v4"/>'],
  ["eat", "Eat", '<path d="M5 3v5.5a3 3 0 0 0 6 0V3M8 3v18M18 21V3c-2.6 1.4-3.8 4.6-3.8 8.2 0 1.6 1 2.3 3.8 2.3"/>'],
  ["todo", "To do", '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12.2l2.9 2.9L16.2 9"/>']
];
function startTrip(app) {
  const S = DATA.stops, W = when(), WHOLE = { box: [135.25, 34.35, 140.15, 37.1] };
  app.innerHTML = `<canvas class="map" aria-label="Map of the trip"></canvas><div class="pins"></div>
    <header><div><h1>${esc(DATA.trip.title)}</h1><p class="dates">${esc(range(DATA.trip.start, DATA.trip.homeBy || DATA.trip.end))}</p><p class="count">${W.before ? `<b>${esc(W.n)}</b> ` : ""}<span>${esc(W.label)}</span></p></div><button class="back" aria-label="Back to the full map" hidden>Full map</button><button class="back fit" hidden>All stops</button></header>
    <div class="cards">${S.map((s, i) => `<button class="card" data-i="${i}">${pic(s.id + "-now", s.name)}<em class="no">${i + 1}</em><span class="t"><b>${esc(s.name)}</b><small>${esc(range(s.hotel.checkIn, s.hotel.checkOut))} · ${esc(s.hotel.name)}${tag(s.hotel.status)}</small></span></button>`).join("")}</div>
    <section class="sheet" hidden></section>
    <div class="list" data-page="list" inert>${dayList(S)}<div class="end">${tips()}${credits()}</div></div>
    <div class="list" data-page="eat" inert>${eatPage(S)}</div><div class="list" data-page="todo" inert></div>
    <nav class="tabs" aria-label="Sections">${TABS.map(([id, name, icon]) => `<button data-view="${id}" aria-pressed="${id === "map"}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${name}</button>`).join("")}</nav>
    <p class="credit">© OpenStreetMap contributors, Overture Maps</p>`;
  const pins = $(".pins", app), cards = $(".cards", app), sheet = $(".sheet", app), back = $(".back", app), fit = $(".fit", app);
  const roll = $(".list", app); let cur = W.stop, inside = false, spot = -1, from = false;
  const pad = () => inside ? { t: 140, b: innerWidth > 860 ? 110 : Math.round(innerHeight * .5) + 24, l: innerWidth > 860 ? 480 : 56, r: 56 } : innerHeight < 500 ? { t: 60, b: 190, l: 200, r: 52 } : { t: 100, b: 282, l: 34, r: 52 };
  const map = new TripMap($(".map", app), { pad: pad(), onmove: place, over: [pins, sheet], onzoom });
  // The tray is one long scroller over the map: scrolling the page lifts it, zooming in on the map drops it to its title.
  const PEEK = 112, mid = () => Math.max(PEEK, Math.round(innerHeight * .5) - $(".tabs", app).offsetHeight), high = () => sheet.clientHeight - PEEK;
  const wide = () => innerWidth > 860;
  const tray = (y, smooth) => { if (!wide()) sheet.scrollTo({ top: y, behavior: smooth && !calm.matches ? "smooth" : "instant" }); };
  let zoomed = 1, busy = 0;
  function onzoom(f) { if (!inside || wide()) return; zoomed = f < 1 ? 1 : zoomed * f; if (zoomed > 1.06 && sheet.scrollTop > 2 && performance.now() > busy) { busy = performance.now() + 600; tray(0, true); } }
  function fillTray(s) { sheet.innerHTML = `<div class="gap"></div><div class="tray">${sheetHtml(s)}</div>`; app.style.setProperty("--mid", mid() + "px"); fill(sheet); zoomed = 1; tray(mid() - PEEK); if (wide()) sheet.scrollTop = 0; back2(); }
  // White behind the tray, always a little shorter than it, so the map can't show below when it bounces at the end
  const back2 = () => sheet.style.setProperty("--fill", Math.max(0, Math.min(PEEK + Math.max(0, sheet.scrollTop), sheet.clientHeight) - 30) + "px");
  sheet.addEventListener("scroll", back2, { passive: true });
  function place(m) {
    m ||= map;
    for (const p of pins.children) { const [x, y] = m.xy(JSON.parse(p.dataset.at)); p.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; p.style.visibility = x < -80 || y < -80 || x > m.w + 80 || y > m.h + 80 ? "hidden" : ""; }
    // Once the map has been moved, a way back to every stop in view. It waits out any flight.
    if (inside) fit.hidden = true; else if (!m.id || !m.moving) { const f = m.frame({ ...WHOLE, pad: pad() }); fit.hidden = Math.hypot(f.x - m.cx, f.y - m.cy) * m.k < 24 && Math.abs(Math.log(m.k / f.k)) < .08; }
    if (inside) unclutter($$(".pin span", pins), $$(".pin.spot:not(.bare) img", pins));
  }
  function drawPins() {
    pins.innerHTML = inside
      ? `<div class="pin home" data-at='${JSON.stringify(S[cur].at)}'><span>${esc(S[cur].hotel.name.split(" · ")[0])}</span></div>` + S[cur].spots.map((p, j) => `<button class="pin spot${j === spot ? " on" : ""}${p.photo ? "" : " bare"}" data-j="${j}" data-at='${JSON.stringify(p.at)}' aria-label="${esc(p.n)}">${pic(p.photo)}<span>${esc(p.n)}</span></button>`).join("")
      : S.map((s, i) => { const [x, y] = s.pin || [0, -50], len = Math.hypot(x, y); return `<button class="pin stop${i === cur ? " on" : ""}" data-i="${i}" data-at='${JSON.stringify(s.at)}' aria-label="Stop ${i + 1}, ${esc(s.name)}"><i style="width:${len}px;transform:rotate(${Math.atan2(y, x)}rad)"></i><span class="ph" style="translate:${x}px ${y}px">${pic(s.id + "-now")}</span><b class="no" style="translate:${x}px ${y}px">${i + 1}</b></button>`; }).join("");
    fill(pins); place();
  }
  // A tap goes to the nearest place, up to a fingertip away from its picture or dot
  function near(x, y) {
    let best = null, least = 20;
    for (const p of $$("button.pin", pins)) {
      if (p.style.visibility === "hidden") continue;
      const o = p.getBoundingClientRect(), im = $(".ph", p) || (p.classList.contains("bare") ? null : $("img", p));
      const parts = p.dataset.i ? [[o.left, o.top, 6]] : [[o.left + o.width / 2, o.top + 9, 9]];
      if (im) { const r = im.getBoundingClientRect(); parts.push([r.left + r.width / 2, r.top + r.height / 2, r.width / 2]); }
      for (const [a, b, r] of parts) { const d = Math.hypot(x - a, y - b) - r; if (d < least) { least = d; best = p; } }
    }
    return best;
  }
  const backTo = n => { back.textContent = n || "Full map"; back.setAttribute("aria-label", "Back to " + (n || "the full map")); };
  const focus = s => ({ at: s.at, z: 2.6, pad: pad() });
  function choose(i, move) {
    cur = i; for (const p of $$(".pin.stop", pins)) p.classList.toggle("on", +p.dataset.i === i);
    $$(".card", cards).forEach((c, j) => c.classList.toggle("on", j === i));
    map.trace(i - 1);
    if (move) map.fly({ ...WHOLE, pad: pad() });
  }
  function sheetHtml(s) {
    const p = s.spots[spot];
    return `<button class="grab" aria-label="Show more or less"></button>
      ${p ? `<h2>${esc(p.n)}</h2><p class="when">${p.day ? esc(dow(p.day)) : esc(s.name)}</p>${p.photo ? `<figure>${pic(p.photo, p.n)}</figure>` : ""}<p>${esc(p.p)}</p><p class="acts"><a href="${esc(mapsUrl(p.at[1] + "," + p.at[0]))}" target="_blank" rel="noopener noreferrer">Directions</a><button class="all">Back to ${esc(s.name)}</button></p>`
      : `<div class="lead"><div><h2>${esc(s.name)}</h2><p class="when">Stop ${cur + 1} of ${S.length}, ${esc(range(s.hotel.checkIn, s.hotel.checkOut))}, ${nights(s.hotel)} night${nights(s.hotel) > 1 ? "s" : ""}</p></div>${pic(s.id + "-now", s.name)}</div>
        ${hotel(s)}
        ${wipe(s)}
        <h3>What happened here</h3><div class="facts">${facts(s)}</div>
        <h3>The plan</h3>${s.days.map(d => plan(d)).join("")}${credits()}`}`;
  }
  function enter(i, j = -1) {
    const fresh = !inside || i !== cur; inside = true; spot = j; cur = i; const s = S[i]; app.classList.add("inside");
    s.maps.forEach(m => map.add(m)); back.hidden = false; cards.hidden = true; sheet.hidden = false; fillTray(s); drawPins();
    map.pad = pad();
    if (fresh) { const all = [s.at, ...s.spots.map(p => p.at)], xs = all.map(p => p[0]), ys = all.map(p => p[1]); map.fly({ box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], pad: pad() }); }
    else if (j >= 0) map.fly({ at: s.spots[j].at, z: s.z * .55, pad: pad() }, 700);
    const h = $("h2", sheet); h.tabIndex = -1; h.focus({ preventScroll: true });
  }
  // The turn between map and plan. Each side opens on the stop you were looking at on the other.
  const legNow = () => { const mid = roll.scrollTop + roll.clientHeight * .4; return $$(".leg", roll).reduce((b, l, i) => l.offsetTop <= mid ? i : b, 0); };
  let now = "map";
  const page = n => $(`[data-page="${n}"]`, app);
  function view(name, keep) {
    if (name === now) { if (name !== "map") page(name).scrollTo({ top: 0, behavior: calm.matches ? "instant" : "smooth" }); else if (inside) leave(); else map.fly({ ...WHOLE, pad: pad() }); return; }
    if (name === "list" && !keep) { const d = W.day && cur === W.stop && $(`[data-date="${W.day}"]`, roll), el = d || $$(".leg", roll)[cur]; roll.scrollTop = el.offsetTop - (d ? 20 : 0); }
    if (name === "map" && !keep) { const i = now === "list" ? legNow() : cur; if (inside) leave(); choose(i); toCard(i, false); }
    app.classList.toggle("swap", now !== "map" && name !== "map"); now = name;
    for (const p of $$(".list", app)) { const on = p.dataset.page === name; p.classList.toggle("open", on); p.inert = !on; }
    for (const b of $$(".tabs button", app)) b.setAttribute("aria-pressed", b.dataset.view === name);
    for (const el of [pins, cards, sheet, $("header", app)]) el.inert = name !== "map";
  }
  // Redraws the to-do list in place, keeping what is being typed
  const todo = page("todo");
  app.todo = () => { const i = $(".add input", todo), typed = i?.value, had = i && i === document.activeElement, y = todo.scrollTop; todo.innerHTML = todoPage(S); fill(todo); todo.scrollTop = y; const n = $(".add input", todo); if (typed) n.value = typed; if (had) n.focus({ preventScroll: true }); };
  app.todo();
  app.onchange = e => { const id = e.target.dataset.todo; if (id) { TODO.save(id, { done: e.target.checked }); e.target.closest("li").classList.toggle("done", e.target.checked); clearTimeout(app.later); app.later = setTimeout(() => { const f = document.activeElement?.dataset.todo; app.todo(); if (f) $(`[data-todo="${CSS.escape(f)}"]`, todo)?.focus({ preventScroll: true }); }, 700); } };
  app.onsubmit = e => { e.preventDefault(); const i = $(".add input", todo), v = i.value.trim(); if (!v) return; i.value = ""; TODO.save("c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { text: v, done: false }); app.todo(); };
  function leave() { inside = false; spot = -1; app.classList.remove("inside"); back.hidden = true; cards.hidden = false; sheet.hidden = true; drawPins(); choose(cur, true); toCard(cur, false); setTimeout(() => app.onleave?.()); }
  const toCard = (i, smooth) => { const c = cards.children[i]; cards.scrollTo({ left: c.offsetLeft - (cards.clientWidth - c.offsetWidth) / 2, behavior: smooth && !calm.matches ? "smooth" : "instant" }); };
  // The pin lights up as a card passes the middle. The map itself moves only once the cards stop.
  let wait;
  cards.addEventListener("scroll", () => {
    if (cards.hidden) return; const mid = cards.scrollLeft + cards.clientWidth / 2;
    const i = [...cards.children].reduce((b, c, j, a) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(a[b].offsetLeft + a[b].offsetWidth / 2 - mid) ? j : b, 0);
    if (i === cur) return; choose(i);
    clearTimeout(wait); wait = setTimeout(() => { if (inside || cards.hidden) return; const [x, y] = map.xy(S[cur].at); if (x < 20 || y < 60 || x > map.w - 20 || y > map.h - 270) map.fly({ ...WHOLE, pad: pad() }); }, 350);
  }, { passive: true });
  app.onclick = e => {
    const act = e.target.dataset.do; if (act) return app.act(act);
    if (e.target.closest(".copy")) return copy(e.target.closest(".copy"));
    if (e.target.closest(".stay a, .stay summary")) return;
    const t = e.target, onmap = t.closest(".map, .pin, .gap"); if (onmap && e.detail && map.dragged) return;
    if (t.closest(".fit")) { fit.hidden = true; return map.fly({ ...WHOLE, pad: pad() }); }
    const c = t.closest(".card"), p = onmap && (e.detail && near(e.clientX, e.clientY) || t.closest(".pin")), v = t.closest("[data-view]"), h = t.closest("[data-stop]");
    if (v) { from = false; backTo(); return view(v.dataset.view); }
    if (h) { const f = now; view("map", true); enter(+h.dataset.stop, h.dataset.j ? +h.dataset.j : -1); from = f; backTo(TABS.find(x => x[0] === f)[1]); return; }
    if (t.dataset.gone && !t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again"; setTimeout(() => { delete t.dataset.sure; t.textContent = "Remove"; }, 3000); return; }
    if (t.dataset.gone) { TODO.save(t.dataset.gone, { gone: true }); return app.todo(); }
    if (c) return enter(+c.dataset.i);
    if (p?.dataset.i) return enter(+p.dataset.i);
    if (p?.dataset.j) return enter(cur, +p.dataset.j);
    if (t.closest(".all")) { spot = -1; fillTray(S[cur]); drawPins(); return; }
    const y = sheet.scrollTop, m = mid() - PEEK, grab = t.closest(".grab");
    if (!wide() && t.closest(".tray") && (grab || y < m / 2)) { zoomed = 1; return tray(y < m / 2 ? m : y < high() - 8 && sheet.scrollHeight > sheet.clientHeight + m + 8 ? high() : m, true); }
    if (t.closest(".back")) { const f = from; from = false; backTo(); leave(); if (f) view(f, true); }
  };
  app.oninput = e => { if (e.target.matches(".wipe input")) e.target.parentNode.style.setProperty("--x", e.target.value + "%"); };
  // Then and now: drag sideways anywhere on the photo, or tap a spot. Up and down still scrolls the page.
  let held = null;
  const slide = (w, x) => { const r = w.getBoundingClientRect(), v = Math.max(0, Math.min(100, (x - r.left) / r.width * 100)); $("input", w).value = v; w.style.setProperty("--x", v + "%"); };
  app.onpointerdown = e => { const w = e.target.closest(".wipe"); held = w && !e.button ? { w, x: e.clientX, y: e.clientY, on: false } : null; };
  app.onpointermove = e => { if (!held) return; const dx = Math.abs(e.clientX - held.x), dy = Math.abs(e.clientY - held.y); if (!held.on && dx > 5 && dx > dy) { held.on = true; held.w.setPointerCapture(e.pointerId); } if (held.on) slide(held.w, e.clientX); };
  app.onpointerup = e => { if (held && !held.on && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) slide(held.w, e.clientX); held = null; };
  app.onpointercancel = () => { held = null; };
  const esckey = e => { if (e.key === "Escape" && inside) leave(); }; addEventListener("keydown", esckey);
  // For redrawing with new data: what is showing now, and how to put it back
  app.busy = () => inside && now === "map";
  app.at = () => ({ now, cur, y: now === "map" ? 0 : page(now).scrollTop });
  app.back = p => { choose(p.cur); requestAnimationFrame(() => toCard(cur, false)); if (p.now !== "map") { view(p.now, true); page(p.now).scrollTop = p.y; } };
  app.end = () => { map.end(); removeEventListener("keydown", esckey); removeEventListener("resize", turn); };
  app.retry = () => { map.retry(); refill(); };
  // Turning the phone changes how much of the map shows
  const turn = () => { map.pad = pad(); if (map.view) map.view = { ...map.view, pad: pad() }; app.style.setProperty("--mid", mid() + "px"); back2(); }; addEventListener("resize", turn);
  map.jump({ ...WHOLE, pad: pad() }); drawPins(); choose(cur); requestAnimationFrame(() => toCard(cur, false));
  if (new URLSearchParams(location.search).get("view")) { const v = new URLSearchParams(location.search).get("view"); if (TABS.some(x => x[0] === v)) view(v); }
}

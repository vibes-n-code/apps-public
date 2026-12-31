"use strict";
// One trip, two ways to see it. The map is the main screen: swipe the photo cards to travel the route, tap a
// place to fly in. Photos shows the same stops day by day. Switching keeps your place.
function wipe(s) {
  return `<h3>Then and now</h3><div class="wipe" style="--x:50%;--c:${esc(s.color)};--at:${esc(s.then.at || "50%")}">${pic(s.id + "-now", s.name + " now", "now")}${pic(s.id + "-then", s.then.cap, "then")}
    <span class="yr old">${esc(s.then.year)}</span><span class="yr new">${esc(s.now)}</span><i class="bar"></i>
    <input type="range" min="0" max="100" value="50" step="0.5" aria-label="Slide between ${esc(s.then.year)} and now"></div>
    <p class="cap">${esc(s.then.cap)}${s.then.credit ? ` <small>${esc(s.then.credit)}</small>` : ""}</p>`;
}
function photoTrip(S) {
  const shots = (s, i, d) => { const p = s.spots.map((p, j) => ({ ...p, j })).filter(p => p.photo && p.day === d.date); return p.length ? `<div class="shots n${Math.min(p.length, 4)}">${p.map(p => `<button data-stop="${i}" data-j="${p.j}" aria-label="${esc(p.n)}, show on the map">${pic(p.photo)}<b>${esc(p.n)}</b></button>`).join("")}</div>` : ""; };
  return S.map((s, i) => `<section class="leg" data-i="${i}" style="--c:${esc(s.color)}">
    <button class="hero" data-stop="${i}">${pic(s.id + "-now", s.name)}<span class="t"><b>${esc(s.name)}</b><small>${esc(range(s.hotel.checkIn, s.hotel.checkOut))} · ${esc(s.hotel.name)}${tag(s.hotel.status)}</small><i>Map and history</i></span></button>
    ${s.days.map(d => `<div class="date" data-date="${esc(d.date)}">${plan(d, shots(s, i, d))}</div>`).join("")}</section>`).join("");
}
function startTrip(app) {
  const S = DATA.stops, W = when(), WHOLE = { box: [135.25, 34.35, 140.15, 37.1] };
  app.innerHTML = `<canvas class="map" aria-label="Map of the trip"></canvas><div class="pins"></div>
    <header><div><h1>${esc(DATA.trip.title)}</h1><p>${W.after ? esc(W.label) : `<b>${esc(W.before ? W.n : "")}</b> ${esc(W.label)}`}</p></div><button class="back" hidden>Whole trip</button></header>
    <div class="cards">${S.map((s, i) => `<button class="card" data-i="${i}">${pic(s.id + "-now", s.name)}<span class="t"><b>${esc(s.name)}</b><small>${esc(range(s.hotel.checkIn, s.hotel.checkOut))} · ${esc(s.hotel.name)}${tag(s.hotel.status)}</small></span></button>`).join("")}</div>
    <section class="sheet" hidden></section>
    <div class="photos" inert>${photoTrip(S)}<div class="end">${credits()}</div></div>
    <nav class="turn" aria-label="How to see the trip"><button data-view="map" aria-pressed="true">Map</button><button data-view="photos" aria-pressed="false">Photos</button></nav>
    <p class="credit">© OpenStreetMap contributors, Overture Maps</p>`;
  const pins = $(".pins", app), cards = $(".cards", app), sheet = $(".sheet", app), back = $(".back", app);
  const roll = $(".photos", app); let cur = W.stop, inside = false, spot = -1, from = false;
  const pad = () => inside ? { t: 140, b: innerWidth > 860 ? 30 : Math.round(innerHeight * .5), l: innerWidth > 860 ? 440 : 34, r: 34 } : { t: 100, b: 224, l: 34, r: 52 };
  const map = new TripMap($(".map", app), { pad: pad(), onmove: place });
  map.add("japan");
  function place(m) {
    m ||= map;
    for (const p of pins.children) { const [x, y] = m.xy(JSON.parse(p.dataset.at)); p.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; p.style.visibility = x < -80 || y < -80 || x > m.w + 80 || y > m.h + 80 ? "hidden" : ""; }
    if (inside) unclutter($$(".pin span", pins));
  }
  function drawPins() {
    pins.innerHTML = inside
      ? `<div class="pin home" data-at='${JSON.stringify(S[cur].at)}'><span>${esc(S[cur].hotel.name)}</span></div>` + S[cur].spots.map((p, j) => `<button class="pin spot${j === spot ? " on" : ""}${p.photo ? "" : " bare"}" data-j="${j}" data-at='${JSON.stringify(p.at)}' aria-label="${esc(p.n)}">${pic(p.photo)}<span>${esc(p.n)}</span></button>`).join("")
      : S.map((s, i) => { const [x, y] = s.pin || [0, -50], len = Math.hypot(x, y); return `<button class="pin stop${i === cur ? " on" : ""}" data-i="${i}" data-at='${JSON.stringify(s.at)}' aria-label="${esc(s.name)}"><i style="width:${len}px;transform:rotate(${Math.atan2(y, x)}rad)"></i><span class="ph" style="translate:${x}px ${y}px">${pic(s.id + "-now")}</span></button>`; }).join("");
    fill(pins); place();
  }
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
      ${p ? `${p.photo ? `<figure>${pic(p.photo, p.n)}</figure>` : ""}<h2>${esc(p.n)}</h2><p class="when">${p.day ? esc(dow(p.day)) : esc(s.name)}</p><p>${esc(p.p)}</p><p class="acts"><a href="${esc(mapsUrl(p.at[1] + "," + p.at[0]))}" target="_blank" rel="noopener noreferrer">Directions</a><button class="all">Back to ${esc(s.name)}</button></p>`
      : `<div class="lead"><div><h2>${esc(s.name)}</h2><p class="when">${esc(range(s.hotel.checkIn, s.hotel.checkOut))}, ${nights(s.hotel)} night${nights(s.hotel) > 1 ? "s" : ""}</p></div>${pic(s.id + "-now", s.name)}</div>
        ${hotel(s)}
        ${wipe(s)}
        <h3>What happened here</h3><div class="facts">${facts(s)}</div>
        <h3>The plan</h3>${s.days.map(plan).join("")}${credits()}`}`;
  }
  function enter(i, j = -1) {
    const fresh = !inside || i !== cur; inside = true; spot = j; cur = i; const s = S[i]; app.classList.add("inside");
    s.maps.forEach(m => map.add(m)); back.hidden = false; cards.hidden = true; sheet.hidden = false; sheet.classList.remove("tall"); sheet.innerHTML = sheetHtml(s); sheet.scrollTop = 0; fill(sheet); drawPins();
    map.pad = pad();
    if (fresh) { const all = [s.at, ...s.spots.map(p => p.at)], xs = all.map(p => p[0]), ys = all.map(p => p[1]); map.fly({ box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], pad: pad() }); }
    else if (j >= 0) map.fly({ at: s.spots[j].at, z: s.z * .55, pad: pad() }, 700);
  }
  // The turn between map and photos. Each side opens on the stop you were looking at on the other.
  const legNow = () => { const mid = roll.scrollTop + roll.clientHeight * .4; return $$(".leg", roll).reduce((b, l, i) => l.offsetTop <= mid ? i : b, 0); };
  function view(name, keep) {
    const ph = name === "photos"; if (ph === app.classList.contains("as-photos")) return;
    if (ph && !keep) { const d = W.day && cur === W.stop && $(`[data-date="${W.day}"]`, roll), el = d || $$(".leg", roll)[cur]; roll.scrollTop = el.offsetTop - (d ? 70 : 0); }
    if (!ph && !keep) { const i = legNow(); if (inside) leave(); choose(i); toCard(i, false); }
    app.classList.toggle("as-photos", ph); roll.inert = !ph; for (const b of $$(".turn button", app)) b.setAttribute("aria-pressed", b.dataset.view === name);
  }
  function leave() { inside = false; spot = -1; app.classList.remove("inside"); back.hidden = true; cards.hidden = false; sheet.hidden = true; drawPins(); choose(cur, true); toCard(cur, false); }
  const toCard = (i, smooth) => { const c = cards.children[i]; cards.scrollTo({ left: c.offsetLeft - (cards.clientWidth - c.offsetWidth) / 2, behavior: smooth && !calm.matches ? "smooth" : "instant" }); };
  let wait;
  cards.addEventListener("scroll", () => { clearTimeout(wait); wait = setTimeout(() => {
    if (cards.hidden) return; const mid = cards.scrollLeft + cards.clientWidth / 2;
    const i = [...cards.children].reduce((b, c, j, a) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(a[b].offsetLeft + a[b].offsetWidth / 2 - mid) ? j : b, 0);
    if (i !== cur) choose(i); }, 90); });
  app.onclick = e => {
    const t = e.target, c = t.closest(".card"), p = t.closest(".pin"), v = t.closest("[data-view]"), h = t.closest("[data-stop]");
    if (v) { from = false; back.textContent = "Whole trip"; return view(v.dataset.view); }
    if (h) { view("map", true); enter(+h.dataset.stop, h.dataset.j ? +h.dataset.j : -1); from = true; back.textContent = "Back to photos"; return; }
    if (c) return enter(+c.dataset.i);
    if (p?.dataset.i) return enter(+p.dataset.i);
    if (p?.dataset.j) return enter(cur, +p.dataset.j);
    if (t.closest(".all")) { spot = -1; sheet.innerHTML = sheetHtml(S[cur]); fill(sheet); drawPins(); return; }
    if (t.closest(".grab")) return sheet.classList.toggle("tall");
    if (t.closest(".back")) { const f = from; from = false; back.textContent = "Whole trip"; leave(); if (f) view("photos", true); }
  };
  app.oninput = e => { if (e.target.matches(".wipe input")) e.target.parentNode.style.setProperty("--x", e.target.value + "%"); };
  const esckey = e => { if (e.key === "Escape" && inside) leave(); }; addEventListener("keydown", esckey);
  map.jump({ ...WHOLE, pad: pad() }); drawPins(); choose(cur); requestAnimationFrame(() => toCard(cur, false));
  if (new URLSearchParams(location.search).get("view") === "photos") view("photos");
}

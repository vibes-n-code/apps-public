"use strict";
// Living map: the map is the screen. Swipe the photo cards to travel the route, tap a place to fly in.
LOOKS.map = app => {
  const S = DATA.stops, W = when(), WHOLE = { box: [135.25, 34.35, 140.15, 37.1] };
  app.innerHTML = `<canvas class="map" aria-label="Map of the trip"></canvas><div class="pins"></div>
    <header><div><h1>${esc(DATA.trip.title)}</h1><p>${W.after ? esc(W.label) : `<b>${esc(W.before ? W.n : "")}</b> ${esc(W.label)}`}</p></div><button class="back" hidden>Whole trip</button></header>
    <div class="cards">${S.map((s, i) => `<button class="card" data-i="${i}">${pic(s.id + "-now", s.name)}<span class="t"><b>${esc(s.name)}</b><small>${esc(range(s.hotel.checkIn, s.hotel.checkOut))} · ${esc(s.hotel.name)}${tag(s.hotel.status)}</small></span></button>`).join("")}</div>
    <section class="sheet" hidden></section>
    <p class="credit">© OpenStreetMap contributors, Overture Maps</p>`;
  const pins = $(".pins", app), cards = $(".cards", app), sheet = $(".sheet", app), back = $(".back", app);
  let cur = W.stop, inside = false, spot = -1;
  const pad = () => inside ? { t: 186, b: innerWidth > 860 ? 30 : Math.round(innerHeight * .5), l: innerWidth > 860 ? 440 : 34, r: 34 } : { t: 130, b: 224, l: 34, r: 52 };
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
  function leave() { inside = false; spot = -1; app.classList.remove("inside"); back.hidden = true; cards.hidden = false; sheet.hidden = true; drawPins(); choose(cur, true); toCard(cur, false); }
  const toCard = (i, smooth) => { const c = cards.children[i]; cards.scrollTo({ left: c.offsetLeft - (cards.clientWidth - c.offsetWidth) / 2, behavior: smooth && !calm.matches ? "smooth" : "instant" }); };
  let wait;
  cards.addEventListener("scroll", () => { clearTimeout(wait); wait = setTimeout(() => {
    if (cards.hidden) return; const mid = cards.scrollLeft + cards.clientWidth / 2;
    const i = [...cards.children].reduce((b, c, j, a) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(a[b].offsetLeft + a[b].offsetWidth / 2 - mid) ? j : b, 0);
    if (i !== cur) choose(i); }, 90); });
  app.onclick = e => {
    const t = e.target, c = t.closest(".card"), p = t.closest(".pin");
    if (c) return enter(+c.dataset.i);
    if (p?.dataset.i) return enter(+p.dataset.i);
    if (p?.dataset.j) return enter(cur, +p.dataset.j);
    if (t.closest(".all")) { spot = -1; sheet.innerHTML = sheetHtml(S[cur]); fill(sheet); drawPins(); return; }
    if (t.closest(".grab")) return sheet.classList.toggle("tall");
    if (t.closest(".back")) leave();
  };
  const esckey = e => { if (e.key === "Escape" && inside) leave(); }; addEventListener("keydown", esckey);
  map.jump({ ...WHOLE, pad: pad() }); drawPins(); choose(cur); requestAnimationFrame(() => toCard(cur, false));
  return () => { map.end(); app.onclick = null; clearTimeout(wait); removeEventListener("keydown", esckey); };
};

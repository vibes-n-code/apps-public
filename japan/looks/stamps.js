"use strict";
// Station stamp book: one page per place, each with its own inked stamp to collect.
const FRAME = { circle: '<circle cx="100" cy="100" r="93"/>', square: '<rect x="9" y="9" width="182" height="182" rx="16"/>', hex: '<path d="M58 8H142L193 100L142 192H58L7 100Z"/>',
  bloom: `<path d="${(() => { let d = ""; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, r = 88 + 6 * Math.cos(a * 10); d += (i ? "L" : "M") + (100 + r * Math.sin(a)).toFixed(1) + " " + (100 - r * Math.cos(a)).toFixed(1); } return d + "Z"; })()}"/>` };
function stampSvg(s, inked) {
  const { frame: f, art } = s.stamp, n = s.name;
  return `<svg class="stamp${inked ? "" : " blank"}" style="--ink:${esc(s.color)}" viewBox="0 0 200 200" role="img" aria-label="${esc(n)} stamp"><g ${inked ? 'filter="url(#ink)"' : ""}>
    <g class="f" stroke-width="5">${FRAME[f]}</g><g class="f" stroke-width="1.5" transform="translate(100 100) scale(.93) translate(-100 -100)">${FRAME[f]}</g>
    ${art}<path d="M${f === "square" ? 16 : f === "hex" ? 26 : 22} 128H${f === "square" ? 184 : f === "hex" ? 174 : 178}V151H${f === "square" ? 16 : f === "hex" ? 40 : 34}Z"/>
    <text class="k n" x="100" y="145.5" ${n.length > 9 ? 'textLength="126" lengthAdjust="spacingAndGlyphs"' : ""}>${esc(n)}</text><text class="d" x="100" y="169">${esc(s.jp)}</text><text class="d y" x="100" y="${f === "square" ? 184 : 181}">${esc(s.hotel.checkIn.slice(5).replace("-", ".") )}</text></g></svg>`;
}
LOOKS.stamps = app => {
  const S = DATA.stops, W = when(), KEY = "japan-looks.stamps"; let mine = {}, maps = [];
  try { mine = JSON.parse(localStorage[KEY] || "{}"); } catch {}
  const has = s => s.id in mine ? mine[s.id] : today() >= s.hotel.checkIn;
  app.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" result="e"/><feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 5.1" result="m"/><feComposite in="e" in2="m" operator="in"/></filter></svg>
    <header><h1>${esc(DATA.trip.title)}</h1><p>${W.before ? esc(W.n) + " " : ""}${esc(W.label)}</p></header>
    <div class="book">${S.map((s, i) => `<article data-i="${i}" style="--c:${esc(s.color)}"><div class="leaf">
      <div class="photo">${pic(s.id + "-now", s.name)}</div>
      <button class="press" data-i="${i}">${stampSvg(s, has(s))}<span>${has(s) ? "" : "Tap to stamp"}</span></button>
      <div class="head"><h2>${esc(s.name)}</h2><p>${esc(range(s.hotel.checkIn, s.hotel.checkOut))}</p><p class="tagline">${esc(s.tag)}</p></div>
      <div class="where"><canvas data-i="${i}" aria-label="Map of ${esc(s.name)}"></canvas><div class="dots"></div></div>
      ${hotel(s)}
      <div class="facts">${facts(s)}</div>
      <div class="snaps">${s.spots.filter(p => p.photo).map((p, j) => `<figure>${pic(p.photo, p.n)}<figcaption><b>${esc(p.n)}</b>${esc(p.p)}</figcaption></figure>`).join("")}</div>
      ${s.days.map(plan).join("")}${credits()}</div></article>`).join("")}</div>
    <nav class="shelf">${S.map((s, i) => `<button data-go="${i}" aria-label="${esc(s.name)}">${stampSvg(s, has(s))}</button>`).join("")}</nav>
    <p class="credit">Maps © OpenStreetMap contributors, Overture Maps</p>`;
  const book = $(".book", app), shelf = $(".shelf", app);
  const go = (i, b) => book.scrollTo({ left: book.children[i].offsetLeft - (book.clientWidth - book.children[i].offsetWidth) / 2, behavior: b || (calm.matches ? "instant" : "smooth") });
  app.onclick = e => {
    const g = e.target.closest("[data-go]"), p = e.target.closest(".press");
    if (g) return go(+g.dataset.go);
    if (!p) return; const s = S[p.dataset.i], on = !has(s); mine[s.id] = on; try { localStorage[KEY] = JSON.stringify(mine); } catch {}
    p.innerHTML = stampSvg(s, on) + `<span>${on ? "" : "Tap to stamp"}</span>`; p.classList.remove("hit"); if (on) { void p.offsetWidth; p.classList.add("hit"); navigator.vibrate?.(25); }
    shelf.children[p.dataset.i].innerHTML = stampSvg(s, on);
  };
  const seen = new IntersectionObserver(es => es.forEach(e => {
    const i = +e.target.dataset.i; if (e.intersectionRatio > .55) [...shelf.children].forEach((b, j) => b.classList.toggle("on", j === i));
    if (!e.isIntersecting || e.target.done) return; e.target.done = true;
    const s = S[i], all = [s.at, ...s.spots.map(p => p.at)], xs = all.map(p => p[0]), ys = all.map(p => p[1]), dots = $(".dots", e.target);
    dots.innerHTML = `<b class="me"></b>` + s.spots.map(p => `<b><span>${esc(p.n)}</span></b>`).join("");
    const m = new TripMap($("canvas", e.target), { still: true, pad: { t: 30, b: 26, l: 40, r: 40 }, onmove: m => { all.forEach((p, j) => { const [x, y] = m.xy(p); dots.children[j].style.transform = `translate(${x}px,${y}px)`; dots.children[j].classList.toggle("left", x > m.w * .6); }); unclutter($$("span", dots), [...dots.children]); } });
    m.route = []; m.add("japan"); s.maps.forEach(x => m.add(x)); m.jump({ box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }); maps.push(m);
  }), { root: book, threshold: [0, .6] });
  $$("article", book).forEach(a => seen.observe(a)); requestAnimationFrame(() => go(W.stop, "instant"));
  return () => { maps.forEach(m => m.end()); seen.disconnect(); app.onclick = null; };
};

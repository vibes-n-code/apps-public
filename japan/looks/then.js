"use strict";
// Then and now: every place opens on an old picture you drag away to see it today.
LOOKS.then = app => {
  const S = DATA.stops, W = when(), maps = [];
  app.innerHTML = `<header><h1>${esc(DATA.trip.title)}</h1><p>${W.before ? esc(W.n) + " " : ""}${esc(W.label)}</p></header>
    ${S.map((s, i) => `<article id="s-${esc(s.id)}" style="--c:${esc(s.color)}">
      <figure class="wipe" style="--x:54%;--at:${esc(s.then.at || "50%")}">${pic(s.id + "-now", s.name + " now", "now")}${pic(s.id + "-then", s.then.cap, "then")}
        <span class="yr old">${esc(s.then.year)}</span><span class="yr new">${esc(s.now)}</span><i class="bar"></i>
        <input type="range" min="0" max="100" value="54" step="0.5" aria-label="Slide between ${esc(s.then.year)} and now">
        <figcaption><h2>${esc(s.name)}</h2><p>${esc(range(s.hotel.checkIn, s.hotel.checkOut))} · ${esc(s.hotel.name)}${tag(s.hotel.status)}</p></figcaption></figure>
      <div class="body">
        <p class="cap">${esc(s.then.cap)}${s.then.credit ? ` <small>${esc(s.then.credit)}</small>` : ""}</p>
        <div class="facts">${facts(s)}</div>
        <div class="where"><canvas data-i="${i}" aria-label="Map of ${esc(s.name)}"></canvas><div class="dots"></div></div>
        <div class="spots">${s.spots.map((p, j) => `<a href="${esc(mapsUrl(p.at[1] + "," + p.at[0]))}" target="_blank" rel="noopener noreferrer">${pic(p.photo, p.n)}<b><i>${j + 1}</i>${esc(p.n)}</b><small>${esc(p.p)}</small></a>`).join("")}</div>
        <div class="plans">${hotel(s)}${s.days.map(plan).join("")}</div>
      </div></article>`).join("")}
    <nav class="line">${S.map((s, i) => `<a href="#s-${esc(s.id)}" data-i="${i}">${pic(s.id + "-now")}<span>${esc(s.name.split(" ")[0])}</span></a>`).join("")}</nav>
    ${credits()}`;
  app.oninput = e => { if (e.target.matches(".wipe input")) e.target.parentNode.style.setProperty("--x", e.target.value + "%"); };
  // Maps start only when their place is close to the screen
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; seen.unobserve(e.target);
    const s = S[e.target.dataset.i], dots = $(".dots", e.target.parentNode), all = [s.at, ...s.spots.map(p => p.at)], xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    dots.innerHTML = `<b class="me">${esc(s.hotel.name)}</b>` + s.spots.map((p, j) => `<b>${j + 1}</b>`).join("");
    const m = new TripMap(e.target, { still: true, pad: { t: 40, b: 30, l: 34, r: 34 }, onmove: m => all.forEach((p, j) => { const [x, y] = m.xy(p); dots.children[j].style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; }) });
    m.route = []; m.add("japan"); s.maps.forEach(x => m.add(x)); m.jump({ box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }); maps.push(m);
  }), { rootMargin: "300px" });
  $$("canvas", app).forEach(c => seen.observe(c));
  const line = $(".line", app), spy = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; const i = S.findIndex(s => "s-" + s.id === e.target.id);
    $$("a", line).forEach((a, j) => a.classList.toggle("on", j === i)); const a = line.children[i]; line.scrollTo({ left: a.offsetLeft - line.clientWidth / 2 + a.offsetWidth / 2, behavior: "instant" });
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("article", app).forEach(a => spy.observe(a));
  line.onclick = e => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); $(a.getAttribute("href"), app).scrollIntoView({ behavior: calm.matches ? "instant" : "smooth" }); };
  if (W.stop) $$("article", app)[W.stop].scrollIntoView({ behavior: "instant" });
  // One small nudge so it's clear the picture moves
  const f = $$(".wipe", app)[W.stop], r = $("input", f); let raf;
  if (!calm.matches) { const t0 = performance.now() + 500; const go = n => { const t = (n - t0) / 1500; if (t > 1) return; const v = 54 + (t > 0 ? Math.sin(t * Math.PI * 2) * 13 * (1 - t) : 0); f.style.setProperty("--x", v + "%"); r.value = v; raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); r.addEventListener("pointerdown", () => cancelAnimationFrame(raf)); }
  return () => { cancelAnimationFrame(raf); maps.forEach(m => m.end()); seen.disconnect(); spy.disconnect(); app.oninput = null; };
};

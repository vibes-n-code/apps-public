// Trip app. This page holds no trip details: the trip (trip.json) and the to-do check-offs and added
// items (todos.json) are read from a private repository. See ../common/store.js.
const store = new Store({ app: "japan2", repo: "vibes-n-code/apps-shared", dir: "japan", read: ["trip.json"], state: "todos.json" });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_MS = 86400000;

let TRIP = null;
let scrolledToToday = false;

// ---- Dates ----
function parseDate(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function fmt(s) { const d = parseDate(s); return MON[d.getMonth()] + " " + d.getDate(); }
function fmtDow(s) { const d = parseDate(s); return DOW[d.getDay()] + " " + MON[d.getMonth()] + " " + d.getDate(); }
function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / DAY_MS); }
// Add ?date=2027-03-04 to the URL to preview the app as if it were that day.
function todayStr() {
  const q = new URLSearchParams(location.search).get("date");
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  return iso(new Date());
}
function esc(t) { return String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function mapUrl(q) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q); }

// ---- Trip helpers ----
// The stay for a given night: the latest check-in that covers it.
function stayFor(date) {
  return TRIP.stays.filter(s => s.checkIn <= date && date < s.checkOut).sort((a, b) => b.checkIn.localeCompare(a.checkIn))[0] || null;
}
function overlaps(stay) {
  return TRIP.stays.filter(o => o !== stay && o.status === "booked" && stay.status === "booked" && o.checkIn < stay.checkOut && stay.checkIn < o.checkOut)
    .map(o => {
      const from = o.checkIn > stay.checkIn ? o.checkIn : stay.checkIn;
      const to = o.checkOut < stay.checkOut ? o.checkOut : stay.checkOut;
      const n = daysBetween(from, to);
      return { other: o, from, nights: n };
    });
}
function phaseFor(date) {
  let p = null;
  (TRIP.phases || []).forEach(x => { if (x.from <= date) p = x; });
  return p;
}
// todos.json: {<id>: {done: true|false, t: <ms>}}, plus text for items added in the app and gone: true once removed
const isChecked = id => !!store.entries[id]?.done;
function allTodos() {
  const added = Object.entries(store.entries).filter(([, x]) => x.text && !x.gone).map(([id, x]) => ({ id, t: x.text, custom: true }));
  return TRIP.todos.concat(added);
}
function saveTodo(id, change) {
  store.save({ [id]: { ...store.entries[id], ...change, t: Date.now() } });
  renderTodo(); renderHome();
}

// ---- Status ----
function setStatus(msg, err) {
  const el = document.getElementById("status");
  el.textContent = msg; el.className = "status" + (err ? " err" : "");
  clearTimeout(setStatus.t);
  if (!err) setStatus.t = setTimeout(() => { el.textContent = ""; }, 2500);
}

// ---- Views ----
const FUJI = `<svg viewBox="0 0 220 120" aria-hidden="true"><circle cx="150" cy="44" r="26" fill="#c3412f"/><path d="M0 120 L78 52 Q88 44 98 52 L112 64 L122 56 L134 66 L144 58 Q152 52 160 60 L220 112 L220 120 Z" fill="#f4efe6" opacity=".14"/><path d="M78 52 Q88 44 98 52 L112 64 L104 70 L96 62 L88 72 L80 64 L70 70 Z" fill="#f4efe6" opacity=".5"/></svg>`;

function renderHome() {
  const t = todayStr();
  const total = daysBetween(TRIP.start, TRIP.end) + 1;
  let big, lbl;
  if (t < TRIP.start) { big = daysBetween(t, TRIP.start); lbl = big === 1 ? "day to go" : "days to go"; }
  else if (t <= TRIP.end) { big = daysBetween(TRIP.start, t) + 1; lbl = "day of " + total; }
  else { big = "おかえり"; lbl = "Welcome home"; }

  // Journey: one chip per stay, then home
  const chips = TRIP.stays.map(s => {
    const cls = t >= s.checkOut ? "done" : (t >= s.checkIn ? "now" : "");
    return `<button class="stop ${cls}" data-stay="${esc(s.id)}">${esc(s.short || s.place)}</button>`;
  });
  chips.push(`<span class="stop ${t > TRIP.end ? "now" : ""}">Home</span>`);
  const journey = chips.join('<span class="arr">→</span>');

  // Now / next
  let nowCard;
  const day = TRIP.days.find(d => d.date === t);
  if (day) {
    nowCard = `<div class="card now">
      <div class="eyebrow">Today · ${esc(fmtDow(t))}</div>
      <h2>${esc(day.title)}</h2><div class="area">${esc(day.area || "")}</div>
      ${itemsHtml(day.items)}
      ${tonightHtml(t, day)}
    </div>`;
  } else if (t < TRIP.start) {
    const first = TRIP.days[0];
    const open = allTodos().filter(x => !isChecked(x.id)).length;
    nowCard = `<div class="card now">
      <div class="eyebrow">First up · ${esc(fmtDow(first.date))}</div>
      <h2>${esc(first.title)}</h2><div class="area">${esc(first.area || "")}</div>
      ${itemsHtml(first.items)}
      <div class="tonight"><div class="moon">✓</div><div><b>${open} thing${open === 1 ? "" : "s"} left to sort out</b><button class="linkbtn" data-go="todo">Open the to-do list →</button></div></div>
    </div>`;
  } else {
    nowCard = `<div class="card now"><div class="eyebrow">That's a wrap</div><h2>Hope it was everything.</h2></div>`;
  }

  // Deadlines coming up
  const dl = [];
  TRIP.stays.forEach(s => { if (s.status === "booked" && s.cancelBy && s.cancelBy >= t) dl.push({ date: s.cancelBy, t: s.name + ": " + s.cancel }); });
  allTodos().forEach(x => { if (x.due && !isChecked(x.id) && x.due >= t) dl.push({ date: x.due, t: x.t }); });
  dl.sort((a, b) => a.date.localeCompare(b.date));
  const dlHtml = dl.length ? `<div class="card"><div class="section-h"><h3>Deadlines</h3></div>
    ${dl.map(d => { const n = daysBetween(t, d.date); return `<div class="dl"><span>${esc(d.t)}</span><span class="when">${esc(fmt(d.date))}<br><span class="muted small">${n === 0 ? "today" : "in " + n + "d"}</span></span></div>`; }).join("")}
  </div>` : "";

  // Heads-up: booked stays that overlap
  const warn = [];
  TRIP.stays.forEach((s, i) => overlaps(s).forEach(o => { if (TRIP.stays.indexOf(o.other) > i) warn.push(`${s.short || s.name} and ${o.other.short || o.other.name} are both booked for ${o.nights} night${o.nights === 1 ? "" : "s"} from ${fmt(o.from)}.`); }));
  const warnHtml = warn.length ? `<div class="card" style="border-color: var(--red)"><div class="eyebrow">Heads-up</div>${warn.map(w => `<p style="margin:6px 0 0">${esc(w)}</p>`).join("")}</div>` : "";

  document.getElementById("v-home").innerHTML = `
    <div class="hero">${FUJI}
      <div class="eyebrow">${esc(TRIP.names)}</div>
      <h1>${esc(TRIP.title)}</h1>
      <div class="count"><span class="big">${esc(big)}</span><span class="lbl">${esc(lbl)}</span></div>
      <div class="dates">${esc(fmt(TRIP.start))} – ${esc(fmt(TRIP.end))}, ${TRIP.end.slice(0, 4)}</div>
    </div>
    <div class="journey">${journey}</div>
    ${nowCard}
    ${warnHtml}
    ${dlHtml}`;
}

function itemsHtml(items) {
  if (!items || !items.length) return "";
  return `<ul class="items">${items.map(it => `<li class="${esc(it.status || "")}"><span class="dot"></span><span>${it.time ? `<span class="time">${esc(it.time)}</span>` : ""}${esc(it.t)}${it.status === "todo" ? '<span class="tag todo">to book</span>' : it.status === "maybe" ? '<span class="tag maybe">maybe</span>' : ""}</span></li>`).join("")}</ul>`;
}
function tonightHtml(date, day) {
  const s = stayFor(date);
  if (s) return `<div class="tonight"><div class="moon">☾</div><div><span class="muted small">Tonight</span><b>${esc(s.name)}</b><span class="muted small">${esc(s.place)}</span></div></div>`;
  if (day && day.sleep) return `<div class="tonight"><div class="moon">☾</div><div><span class="muted small">Tonight</span><b>${esc(day.sleep)}</b></div></div>`;
  return "";
}

function renderDays() {
  const t = todayStr();
  let lastPhase = null, html = "";
  TRIP.days.forEach(d => {
    const p = phaseFor(d.date);
    if (p && p !== lastPhase) { html += `<div class="phase">${esc(p.label)}</div>`; lastPhase = p; }
    const s = stayFor(d.date);
    const cls = d.date === t ? "today" : (d.date < t ? "past" : "");
    const sleep = s ? `☾ <b>${esc(s.name)}</b>${s.status !== "booked" ? `<span class="tag ${esc(s.status)}">${s.status === "todo" ? "to book" : esc(s.status)}</span>` : ""}` : (d.sleep ? `☾ <b>${esc(d.sleep)}</b>` : "");
    html += `<article class="card day ${cls}" id="day-${d.date}">
      <div class="day-head"><span class="date">${d.date === t ? "Today · " : ""}${esc(fmtDow(d.date))}</span><span class="muted small">Day ${daysBetween(TRIP.start, d.date) + 1}</span></div>
      <h3>${esc(d.title)}</h3><div class="area">${esc(d.area || "")}</div>
      ${itemsHtml(d.items)}
      ${sleep ? `<div class="sleep">${sleep}</div>` : ""}
    </article>`;
  });
  document.getElementById("v-days").innerHTML = html;
}

function renderStays() {
  const html = TRIP.stays.map(s => {
    const n = daysBetween(s.checkIn, s.checkOut);
    const tag = s.status === "booked" ? '<span class="tag booked">booked</span>' : s.status === "todo" ? '<span class="tag todo">to book</span>' : `<span class="tag maybe">${esc(s.status)}</span>`;
    const kv = [["Room", s.room], ["Meals", s.meals], ["Cost", s.cost], ["Cancel", s.cancel], ...(s.info || []).map(r => [r.k, r.v])].filter(x => x[1]);
    const ov = overlaps(s).map(o => `<p style="color: var(--red)">Overlaps with ${esc(o.other.short || o.other.name)} for ${o.nights} night${o.nights === 1 ? "" : "s"} from ${esc(fmt(o.from))}.</p>`).join("");
    return `<article class="card stay" id="stay-${esc(s.id)}">
      <div class="top"><div><h3>${esc(s.name)}</h3><div class="place">${esc(s.place)}</div></div>${tag}</div>
      <div class="when"><div><small>Check in</small><span>${esc(fmtDow(s.checkIn))}</span></div><div><small>Check out</small><span>${esc(fmtDow(s.checkOut))}</span></div><div><small>Nights</small><span>${n}</span></div></div>
      ${kv.length ? `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
      ${s.details ? `<p>${esc(s.details)}</p>` : ""}
      ${ov}
      <div class="btnrow">${s.map ? `<a class="btn primary" href="${mapUrl(s.map)}" target="_blank" rel="noopener">Map</a>` : ""}${s.link ? `<a class="btn" href="${esc(s.link)}" target="_blank" rel="noopener">Booking</a>` : ""}</div>
    </article>`;
  }).join("");
  document.getElementById("v-stays").innerHTML = html;
}

function renderTodo() {
  const list = allTodos();
  const done = list.filter(x => isChecked(x.id)).length;
  const pct = list.length ? Math.round(done / list.length * 100) : 0;
  // Open items first, then by due date
  const sorted = list.slice().sort((a, b) => (!!isChecked(a.id) - !!isChecked(b.id)) || (a.due || "9").localeCompare(b.due || "9"));
  document.getElementById("v-todo").innerHTML = `
    <div class="card">
      <div class="section-h"><h3>Before we go</h3><span class="muted small">${done} of ${list.length} done</span></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
    </div>
    <div class="card">
      <ul class="todo-list">${sorted.map(x => `<li class="${isChecked(x.id) ? "done" : ""}">
        <input type="checkbox" class="check" data-id="${esc(x.id)}" ${isChecked(x.id) ? "checked" : ""} aria-label="Done">
        <span class="txt">${esc(x.t)}${x.due ? `<span class="due">By ${esc(fmt(x.due))}</span>` : ""}</span>
        ${x.custom ? `<button class="del" data-del="${esc(x.id)}" aria-label="Remove">×</button>` : ""}
      </li>`).join("")}</ul>
      <form class="add" id="add"><input id="add-t" placeholder="Add something…" autocomplete="off"><button class="btn primary" type="submit">Add</button></form>
    </div>
    <p class="muted small" style="margin:0 4px">Check-offs and added items show on every phone that uses this app.</p>`;
}

function renderTips() {
  document.getElementById("v-tips").innerHTML = `
    <div class="card">${TRIP.tips.map(x => `<details class="tip"><summary>${esc(x.h)}</summary><p>${esc(x.p)}</p></details>`).join("")}</div>
    <p class="muted small" style="text-align:center;margin:0">Ask Claude to change the trip. <button class="linkbtn" id="refresh">Refresh</button> · <button class="linkbtn" id="keyb">Key settings</button></p>`;
}

function statusTag(st) {
  return st === "booked" ? '<span class="tag booked">booked</span>' : st === "todo" ? '<span class="tag todo">to book</span>' : `<span class="tag maybe">${esc(st || "idea")}</span>`;
}
function renderEat() {
  const list = (TRIP.restaurants || []).slice().sort((a, b) => (a.date || "9").localeCompare(b.date || "9"));
  document.getElementById("v-eat").innerHTML = list.map(r => `<article class="card eat">
      <div class="stay"><div class="top"><div><h3>${esc(r.name)}</h3><div class="place">${esc(r.area || "")}</div></div>${statusTag(r.status)}</div></div>
      ${r.cuisine ? `<div class="meta">${esc(r.cuisine)}</div>` : ""}
      ${r.date ? `<span class="when-chip">${esc(fmtDow(r.date))}${r.status === "booked" && r.booked ? " · " + esc(r.booked) : ""}</span>` : ""}
      ${r.time ? `<div class="meta">${esc(r.time)}</div>` : ""}
      ${r.book && r.status !== "booked" ? `<div class="book"><b>How to book:</b> ${esc(r.book)}</div>` : ""}
      ${r.notes ? `<p class="small" style="margin:12px 0 0">${esc(r.notes)}</p>` : ""}
      <div class="btnrow">${r.link ? `<a class="btn primary" href="${esc(r.link)}" target="_blank" rel="noopener">Reserve</a>` : ""}${r.map ? `<a class="btn" href="${mapUrl(r.map)}" target="_blank" rel="noopener">Map</a>` : ""}</div>
    </article>`).join("") || `<div class="card muted">No restaurants yet.</div>`;
}

function renderAll() { renderHome(); renderDays(); renderStays(); renderEat(); renderTodo(); renderTips(); }

// ---- Navigation ----
function show(v) {
  if (!document.getElementById("v-" + v)) v = "home";
  document.querySelectorAll(".view").forEach(el => el.classList.toggle("on", el.id === "v-" + v));
  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  if (location.hash.slice(1) !== v) history.replaceState(null, "", v === "home" ? location.pathname + location.search : "#" + v);
  window.scrollTo(0, 0);
  if (v === "days" && !scrolledToToday) {
    const el = document.getElementById("day-" + todayStr());
    if (el) { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -12); }
    scrolledToToday = true;
  }
}

document.addEventListener("click", e => {
  const tab = e.target.closest(".tabs button");
  if (tab) return show(tab.dataset.v);
  const chip = e.target.closest("[data-stay]");
  if (chip) {
    show("stays");
    const el = document.getElementById("stay-" + chip.dataset.stay);
    if (el) { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -12); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1200); }
    return;
  }
  const go = e.target.closest("[data-go]");
  if (go) return show(go.dataset.go);
  const del = e.target.closest("[data-del]");
  if (del) {
    saveTodo(del.dataset.del, { gone: true }); return;
  }
  if (e.target.id === "refresh") store.sync();
  if (e.target.id === "keyb") keySettings();
});
document.addEventListener("change", e => {
  if (e.target.matches(".check")) {
    saveTodo(e.target.dataset.id, { done: e.target.checked });
  }
});
document.addEventListener("submit", e => {
  if (e.target.id === "add") {
    e.preventDefault();
    const inp = document.getElementById("add-t");
    const t = inp.value.trim();
    if (!t) return;
    saveTodo("c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { text: t, done: false });
    document.getElementById("add-t").focus();
  }
});

window.addEventListener("hashchange", () => { if (TRIP) show(location.hash.slice(1) || "home"); });

// ---- Load ----
function display() {
  // Don't redraw the to-do list under someone who is typing a new item
  const typing = document.getElementById("add-t")?.value;
  TRIP = JSON.parse(store.files["trip.json"]);
  renderAll();
  if (typing) { const i = document.getElementById("add-t"); i.value = typing; i.focus(); }
}
store.onupdate = () => { if (store.ready && !document.body.classList.contains("locked")) display(); };
store.onstatus = setStatus;
store.watch(() => { if (TRIP) display(); });
const keySettings = lockScreen(store, document.getElementById("lock"), () => { display(); show(location.hash.slice(1) || "home"); });
navigator.serviceWorker?.register("sw.js", { updateViaCache: "none" }).catch(() => {});

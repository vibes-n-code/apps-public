"use strict";
// The Eat and To do sections.
const STATE = { booked: "booked", todo: "to book", maybe: "idea", open: "not picked" };
// Eat: tables from the trip, food stops on the map, and meals in the plan that still need a place
function eatPage(S) {
  const all = [...(DATA.trip.restaurants || []).map(r => ({ ...r, n: r.name })), ...(DATA.places.food || []).map(f => ({ ...f, status: f.spot ? "" : "open" }))];
  const count = s => all.filter(x => x.status === s).length, sum = Object.keys(STATE).filter(count).map(k => `${count(k)} ${STATE[k]}${k === "maybe" && count(k) > 1 ? "s" : ""}`).join(", ");
  // Pictures here are of the place to eat itself, never of the area
  const row = (x, s, i) => {
    const j = x.spot ? s.spots.findIndex(p => p.n === x.spot) : -1, p = s.spots[j];
    return `<article class="eat ${esc(x.status)}">${x.photo || p?.photo && !x.id ? `<figure>${pic(x.photo || p.photo, x.n)}</figure>` : ""}<div class="top"><div><h4>${esc(x.n)}</h4><p>${esc([x.date && dow(x.date), x.time].filter(Boolean).join(", "))}</p></div>${x.status ? `<span class="tag ${esc(x.status)}">${esc(STATE[x.status])}</span>` : ""}</div>
      ${x.cuisine ? `<p>${esc(x.cuisine)}</p>` : p ? `<p>${esc(p.p)}</p>` : ""}
      ${x.book && x.status !== "booked" ? `<p><b>How to book.</b> ${esc(x.book)}</p>` : ""}${x.notes ? `<p class="soft">${esc(x.notes)}</p>` : ""}
      ${x.link || p || x.map ? `<p class="acts">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">Reserve</a>` : ""}${p ? `<button data-stop="${i}" data-j="${j}">On the map</button>` : ""}${x.map && !x.photo ? `<a class="quiet" href="${esc(mapsUrl(x.map))}" target="_blank" rel="noopener noreferrer">See photos</a>` : ""}</p>` : ""}</article>`;
  };
  return `<div class="head"><h2>Eat</h2><p>${esc(sum)}</p></div>` + S.map((s, i) => {
    const mine = all.filter(x => x.stop === s.id).sort((a, b) => (a.date || "9").localeCompare(b.date || "9")); if (!mine.length) return "";
    return `<section class="food"><h3 class="area"><em class="no">${i + 1}</em><b>${esc(s.name)}</b><small>${esc(range(s.hotel.checkIn, s.hotel.checkOut))}</small></h3><div class="rows">${mine.map(x => row(x, s, i)).join("")}</div></section>`;
  }).join("");
}

// To do: the same list and check-offs as the rest of the app. The example page keeps them only while it is open.
const TODO = { shown: {}, said: "", get entries() { return window.INLINE ? this.shown : store.entries; },
  save(id, change) { const e = { [id]: { ...this.entries[id], ...change, t: Date.now() } }; window.INLINE ? Object.assign(this.shown, e) : store.save(e); } };
function todoPage(S) {
  const E = TODO.entries, done = x => !!E[x.id]?.done;
  const all = [...DATA.trip.todos, ...Object.entries(E).filter(([, x]) => x.text && !x.gone).map(([id, x]) => ({ id, t: x.text, own: true, kind: "Added by you" }))];
  const open = all.filter(x => !done(x)), n = all.length - open.length, groups = new Map([["By date", open.filter(x => x.due).sort((a, b) => a.due.localeCompare(b.due))]]);
  for (const x of open) if (!x.due) { const k = x.kind || "Sort out"; groups.set(k, [...(groups.get(k) || []), x]); }
  groups.set("Done", all.filter(done));
  const row = x => { const i = S.findIndex(s => s.id === x.stop);
    return `<li class="${done(x) ? "done" : ""}"><label><input type="checkbox" data-todo="${esc(x.id)}"${done(x) ? " checked" : ""}><span>${x.due ? `<b class="${!done(x) && x.due < today() ? "late" : ""}">${esc(dow(x.due))}</b>` : ""}${esc(x.t)}</span></label>${x.own ? `<button class="gone" data-gone="${esc(x.id)}" aria-label="Remove ${esc(x.t)}">Remove</button>` : i >= 0 ? `<button class="thumb" data-stop="${i}" aria-label="Show ${esc(S[i].name)}">${pic(S[i].id + "-now")}</button>` : ""}</li>`; };
  return `<div class="head"><h2>To do</h2><p>${n} of ${all.length} done</p><div class="meter"><i style="width:${all.length ? n / all.length * 100 : 0}%"></i></div></div>
    ${[...groups].filter(([, l]) => l.length).map(([k, l]) => `<section class="tasks"><h3>${esc(k)}</h3><ul>${l.map(row).join("")}</ul></section>`).join("")}
    <form class="add"><input name="t" placeholder="Add something" aria-label="Add something" autocomplete="off" enterkeyhint="done"><button>Add</button></form><p class="saved" role="status">${window.INLINE ? "Check-offs in this preview clear when you close it." : esc(TODO.said)}</p>${window.INLINE ? "" : `<p class="keys"><button data-do="sync">Refresh</button><button data-do="keys">Key settings</button></p>`}`;
}

// Short advice for the trip, at the end of Plan
const tips = () => (DATA.trip.tips || []).length ? `<section class="tips"><h3>Good to know</h3>${DATA.trip.tips.map(x => `<details class="more"><summary>${esc(x.h)}</summary><p>${esc(x.p)}</p></details>`).join("")}</section>` : "";

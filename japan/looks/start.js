"use strict";
// Picks the version from ?look= and starts it. Same key as the trip app, its own names for what it saves.
let store = null, stop = null;
function look(name) {
  if (!LOOKS[name]) name = "map";
  stop?.(); document.body.dataset.look = name; scrollTo(0, 0);
  const u = new URL(location); u.searchParams.set("look", name); try { history.replaceState(null, "", u); } catch {}
  for (const b of $$("#pick button")) b.setAttribute("aria-pressed", b.dataset.look === name);
  const app = $("#app"); app.innerHTML = ""; app.className = "look-" + name;
  stop = LOOKS[name](app); fill(app);
}
const wanted = () => new URLSearchParams(location.search).get("look") || document.body.dataset.look || "map";
$("#pick").addEventListener("click", e => { const b = e.target.closest("[data-look]"); if (b) look(b.dataset.look); });
if (window.INLINE) { load(INLINE.trip, INLINE.places); look(wanted()); }
else {
  try { localStorage["japan-looks.key"] ??= localStorage["japan2.key"] || ""; if (!localStorage["japan-looks.key"]) localStorage.removeItem("japan-looks.key"); } catch {}
  store = new Store({ app: "japan-looks", repo: "vibes-n-code/apps-shared", dir: "japan", read: ["trip.json", "places.json"] });
  const go = () => { load(JSON.parse(store.files["trip.json"]), JSON.parse(store.files["places.json"])); look(wanted()); };
  store.onupdate = () => { if (store.ready && !document.body.classList.contains("locked")) go(); };
  lockScreen(store, $("#lock"), go);
}

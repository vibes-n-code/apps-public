"use strict";
// Starts the screen. Same key as the trip app, its own names for what it saves.
function show() { const app = $("#app"); if (app.childElementCount) return app.todo(); startTrip(app); fill(app); }
if (window.INLINE) { load(INLINE.trip, INLINE.places); show(); }
else {
  try { localStorage["japan-looks.key"] ??= localStorage["japan2.key"] || ""; if (!localStorage["japan-looks.key"]) localStorage.removeItem("japan-looks.key"); } catch {}
  store = new Store({ app: "japan-looks", repo: "vibes-n-code/apps-shared", dir: "japan", read: ["trip.json", "places.json"], state: "todos.json" });
  const go = () => { load(JSON.parse(store.files["trip.json"]), JSON.parse(store.files["places.json"])); show(); };
  store.onupdate = () => { if (store.ready && !document.body.classList.contains("locked")) go(); };
  store.onstatus = m => { const el = $(".saved"); if (el) el.textContent = m; };
  store.watch();
  lockScreen(store, $("#lock"), go);
}

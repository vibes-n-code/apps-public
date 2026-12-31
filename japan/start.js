"use strict";
// Starts the app and redraws it when the trip or the day changes.
let store, drawn = "", shows = "";
function show() {
  const app = $("#app"), sig = drawn + today();
  if (app.childElementCount && shows === sig) return app.todo();
  // Never pull the page away from someone reading about a stop. It redraws when they go back.
  if (app.end && app.busy()) { app.onleave = show; return app.todo(); }
  const was = app.end && app.at(); app.end?.(); app.onleave = null; app.className = "look-map";
  shows = sig; startTrip(app); fill(app); if (was) app.back(was);
}
if (window.INLINE) { load(INLINE.trip, INLINE.places); show(); }
else (async () => {
  store = new Store({ app: "japan2", repo: "vibes-n-code/apps-shared", dir: "japan", read: ["trip.json", "places.json"], state: "todos.json" });
  const app = $("#app"), box = $("#lock");
  const forget = store.forget.bind(store); store.forget = () => { forget(); caches.delete(BOX).catch(() => {}); };
  const go = () => {
    const a = store.files["trip.json"], b = store.files["places.json"];
    if (drawn !== a + b) { load(JSON.parse(a), JSON.parse(b)); drawn = a + b; }
    show();
  };
  store.onupdate = () => { if (store.ready && !document.body.classList.contains("locked")) go(); };
  store.onstatus = m => { TODO.said = m; const el = $(".saved"); if (el) el.textContent = m; };
  navigator.serviceWorker?.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  // A phone that used the earlier version has a key but not the places yet
  while (store.key && !store.ready) {
    app.innerHTML = `<div class="wait"><p>Getting the trip…</p></div>`;
    try { await store.pull(store.key); }
    catch (e) {
      if (["key", "access", "write"].includes(e.kind)) break;
      app.innerHTML = `<div class="wait"><p>${esc(Store.WHY[e.kind] || "Something went wrong.")} The new version needs a connection once.</p><button>Try again</button></div>`;
      await new Promise(r => { $("button", app).onclick = r; });
    }
  }
  if (!app.end) app.innerHTML = "";
  store.watch(() => { if (store.ready && app.end) show(); });
  const keys = lockScreen(store, box, () => { go(); setTimeout(stock, 4000); });
  app.act = what => what === "keys" ? keys() : store.sync();
})();

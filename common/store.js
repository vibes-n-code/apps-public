"use strict";
// Shared by the apps in this repository. Nothing personal is stored here: each app reads its data
// from a private repository with a key that is typed in once and kept only in this browser.
//
// new Store({app, repo, dir, read: [files], state: file})
//   read:  files the app only displays. store.files[name] holds their text.
//   state: a JSON file of entries, {id: {..., t: <ms when it last changed>}}, which the app also saves.
//          When two devices change things, the newest version of each entry wins. Entries are never
//          removed from the file; mark them instead (for example gone: true).
class StoreError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

class Store {
  constructor(o) {
    Object.assign(this, { read: [], state: null }, o);
    this.key = this.recall("key");
    this.files = this.recall("files") || {};
    this.entries = this.recall("entries") || {};
    this.lastSync = 0; this.running = null; this.again = null;
    this.onupdate = this.onstatus = () => {};
  }
  recall(k) { try { return JSON.parse(localStorage.getItem(this.app + "." + k)); } catch { return null; } }
  keep(k, v) {
    try { v == null ? localStorage.removeItem(this.app + "." + k) : localStorage.setItem(this.app + "." + k, JSON.stringify(v)); return true; }
    catch { return false; }
  }
  get ready() { return !!this.key && this.read.every(f => typeof this.files[f] === "string"); }

  // ---- GitHub ----
  async call(key, file, opts = {}) {
    let r;
    try {
      r = await fetch("https://api.github.com/repos/" + this.repo + "/contents/" + this.dir + "/" + file, {
        ...opts, cache: "no-store", signal: AbortSignal.timeout(20000),
        headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + key } });
    } catch { throw new StoreError("offline"); }
    if (r.ok) {
      const ends = Date.parse((r.headers.get("github-authentication-token-expiration") || "").replace(" UTC", "Z").replace(" ", "T"));
      if (ends) this.keep("ends", ends);
      return r.json();
    }
    if (r.status === 401) throw new StoreError("key");
    if (r.status === 404) throw new StoreError("access");
    if (r.status === 409 || r.status === 422) throw new StoreError("conflict");
    if (r.status === 429 || (r.status === 403 && (r.headers.get("x-ratelimit-remaining") === "0" || r.headers.get("retry-after")))) throw new StoreError("busy");
    throw new StoreError(r.status === 403 ? (opts.method ? "write" : "access") : "server");
  }
  static decode(s) { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0))); }
  static encode(s) { let b = ""; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); return btoa(b); }
  async readState(key) {
    const f = await this.call(key, this.state);
    let d; try { d = JSON.parse(Store.decode(f.content)); } catch {}
    if (!d || typeof d !== "object" || Array.isArray(d)) throw new StoreError("file");
    return { d, sha: f.sha };
  }

  // ---- Entries ----
  static merge(mine, theirs) {
    const out = { ...theirs };
    for (const k in mine) if (!Object.hasOwn(out, k) || (mine[k]?.t || 0) > (out[k]?.t || 0)) out[k] = mine[k];
    return out;
  }
  static text(d) {
    const sort = v => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
    return JSON.stringify(sort(d), null, 1) + "\n";
  }
  // Change entries here first, then save them. Each entry needs its own t.
  save(changes) {
    this.entries = Store.merge(changes, this.entries);
    if (!this.keep("entries", this.entries)) { this.onstatus("Couldn't save. Your browser may be in private mode.", true); return; }
    this.onstatus("Saving…");
    this.sync(false);
  }

  // ---- Sync ----
  // sync() reads everything. sync(false) only saves and reads the entries, which is quicker.
  sync(all = true) {
    if (!this.key) return Promise.resolve();
    if (this.running) { this.again = this.again || []; this.again.push(all); return this.running; }
    return this.running = this.run(all).finally(() => {
      this.running = null;
      if (this.again) { const next = this.again.includes(true); this.again = null; return this.sync(next); }
    });
  }
  async run(all) {
    const key = this.key;
    try {
      await this.pull(key, all);
      if (key !== this.key) return;
      if (all) this.lastSync = Date.now();
      const days = Math.ceil(((this.recall("ends") || Infinity) - Date.now()) / 864e5);
      if (days <= 14) this.onstatus("Up to date. Your key runs out in " + days + (days === 1 ? " day." : " days.") + " Make a new one and add it under Key settings.", true);
      else this.onstatus(this.state ? "Saved." : "Up to date.");
    } catch (e) {
      this.onstatus((Store.WHY[e.kind] || "Something went wrong. Close the app and open it again.") + (this.state ? " Your changes are kept on this phone." : ""), true);
      if (e.kind === "key") this.onlocked?.(Store.WHY.key);
    }
  }
  async pull(key, all = true) {
    if (all) await this.pullFiles(key);
    if (this.state && key === this.key) await this.pullState(key);
  }
  async pullFiles(key) {
    const got = await Promise.all(this.read.map(async f => [f, Store.decode((await this.call(key, f)).content)]));
    if (key !== this.key) return;
    // A broken file never replaces a good one
    for (const [f, text] of got) if (f.endsWith(".json")) try { JSON.parse(text); } catch { throw new StoreError("file"); }
    const files = Object.fromEntries(got);
    if (JSON.stringify(files) !== JSON.stringify(this.files)) { this.files = files; this.keep("files", files); this.onupdate(); }
  }
  async pullState(key) {
    for (let tries = 0; ;) {
      const { d, sha } = await this.readState(key);
      if (key !== this.key) return;
      const merged = Store.merge(this.entries, d);
      if (Store.text(merged) !== Store.text(this.entries)) { this.entries = merged; this.keep("entries", merged); this.onupdate(); }
      if (Store.text(merged) === Store.text(d)) return;
      try {
        await this.call(key, this.state, { method: "PUT", body: JSON.stringify({ message: "Update from the app", content: Store.encode(Store.text(merged)), sha }) });
        if (Store.text(this.entries) === Store.text(merged)) return;
      } catch (e) {
        // Something else saved first: read the newest file and merge again
        if (e.kind !== "conflict" || ++tries > 5) throw e;
        await new Promise(r => setTimeout(r, 300 * tries + Math.random() * 300));
      }
    }
  }

  // ---- Key ----
  // Checks a key by loading everything with it, and keeps it only if that works.
  async unlock(key) {
    this.keep("ends", null);
    const old = this.key;
    this.key = key;
    try { await this.pull(key); }
    catch (e) { this.key = old; throw e; }
    this.keep("key", key);
    this.lastSync = Date.now();
  }
  forget() { for (const k of ["key", "files", "entries", "ends"]) this.keep(k, null); }

  // Pick up changes when the app comes back to the screen or gets a signal
  watch(before) {
    const go = () => { if (document.hidden || !this.key) return; before?.(); if (Date.now() - this.lastSync > 15000) this.sync(); };
    document.addEventListener("visibilitychange", go);
    addEventListener("online", () => { this.lastSync = 0; go(); });
  }
}
Store.WHY = {
  offline: "No connection.", busy: "GitHub asked the app to slow down. Try again in a minute.", server: "GitHub is having trouble. Try again soon.",
  conflict: "Something else kept saving at the same time. Try again.", file: "A data file couldn't be read. Ask Claude to check it.",
  key: "GitHub didn't accept this key. It may have expired.",
  access: "This key can't open the app's data. Check that it includes the right repository.",
  write: "This key can read but not save. It needs Contents set to Read and write." };

// The unlock screen. Shows itself in `box` and calls `done` once a key works.
function lockScreen(store, box, done) {
  const repo = store.repo.split("/")[1];
  const link = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: repo + " key", description: "Lets my apps read and save their data", expires_in: "none", contents: "write" });
  box.className = "lock";
  box.innerHTML = `<h2></h2>
    <p>This app's data is kept in a private GitHub repository. Paste your key once and this device will remember it.</p>
    <form autocomplete="off"><label>GitHub key<input type="password" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="github_pat_…" required></label>
      <p class="lock-err" role="alert" hidden></p>
      <div><button class="lock-go">Unlock</button> <button type="button" class="lock-txt lock-x">Cancel</button></div></form>
    <p>No key yet? <a target="_blank" rel="noopener noreferrer">Make one on GitHub</a>. Choose <b>Only select repositories</b> and pick <b class="lock-repo"></b>. The same key works in every app that uses ${repo}.</p>
    <button type="button" class="lock-txt lock-rm">Remove the key and data from this device</button>`;
  const q = s => box.querySelector(s), input = q("input"), err = q(".lock-err"), rm = q(".lock-rm");
  q("a").href = link; q(".lock-repo").textContent = repo;
  const show = msg => {
    box.hidden = false; document.body.classList.add("locked");
    q("h2").textContent = store.key ? "Change your key" : "Unlock this app";
    q(".lock-x").hidden = !store.ready; rm.hidden = !store.key;
    err.hidden = !msg; err.textContent = msg || ""; scrollTo(0, 0);
  };
  const close = () => { box.hidden = true; document.body.classList.remove("locked"); input.value = ""; done(); };
  q("form").onsubmit = async e => {
    e.preventDefault();
    const k = input.value.trim(); if (!k) return;
    q(".lock-go").disabled = true; err.hidden = true;
    try { await store.unlock(k); close(); }
    catch (x) { err.textContent = Store.WHY[x.kind] || "That didn't work. Try again."; err.hidden = false; }
    q(".lock-go").disabled = false;
  };
  q(".lock-x").onclick = close;
  rm.onclick = () => { if (rm.dataset.sure) { store.forget(); location.reload(); } else { rm.dataset.sure = 1; rm.textContent = "Tap again to remove. Changes that haven't saved will be lost."; } };
  store.onlocked = show;
  if (store.ready) { box.hidden = true; done(); store.sync(); } else show();
  return show;
}

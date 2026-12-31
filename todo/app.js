"use strict";
{
// The page itself holds no items. They live in one JSON file in a private repository:
//   {lists: [{key, name, title, icon, add, left, finished, none, dated, have}], items: {<id>: {...}}}
// Item: {text, note, due: "YYYY-MM-DD"|"", list: a list's key, done, doneAt, created}
// On a "have" list, items are things you own: due is when the free period ends, plus
// {status: "active"|"claimed", approx: true if due is an estimate}.
const REPO = "vibes-n-code/apps-private", FILE = "todo/items.json";
const API = "https://api.github.com/repos/" + REPO + "/contents/" + FILE;

const $ = i => document.getElementById(i);
const ICONS = {
  check: "M4 5h16v14H4zM8 12l3 3 5-6",
  cart: "M3 4h3l2 11h10l2-8H7M8 19a1 1 0 102 0 1 1 0 10-2 0M16 19a1 1 0 102 0 1 1 0 10-2 0",
  tv: "M3 8h18v12H3zM8 3l4 5 4-5",
  ticket: "M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM14 7v10",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"};
const svg = (d, box) => {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
  s.setAttribute("viewBox", box || "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); s.append(p); return s};

// ---------- What this device remembers ----------
const mem = {
  get(k){try{return JSON.parse(localStorage.getItem("todo." + k))}catch{return null}},
  set(k, v){try{v == null ? localStorage.removeItem("todo." + k) : localStorage.setItem("todo." + k, JSON.stringify(v))}catch{}}};
let key = mem.get("key"), base = mem.get("base"), sha = null;   // base: the last saved file we saw
let ops = mem.get("ops") || [];                                  // changes made here that aren't saved yet
let local = {}, LISTS = [], tab = null, editing = null, undoFn = null, toastT = 0;

// ---------- Changes ----------
// Each change is {id, op: "set"|"update"|"delete", data}. They are replayed on the newest file,
// so a change made elsewhere at the same time is kept.
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const okDoc = d => isObj(d) && Array.isArray(d.lists) && d.lists.length > 0 && d.lists.every(l => isObj(l) && typeof l.key === "string") && isObj(d.items);
function replay(items, list){
  const out = {...items};
  for(const {id, op, data} of list){
    if(op === "delete") delete out[id];
    else if(op === "set") out[id] = data;
    else if(Object.hasOwn(out, id)) out[id] = {...out[id], ...data}}
  return out}
function rebuild(){
  if(!base) return;
  LISTS = base.lists; local = replay(base.items, ops);
  if(!LISTS.some(l => l.key === tab)) tab = LISTS[0].key}
function change(id, op, data){
  ops.push({id, op, data}); mem.set("ops", ops); rebuild(); render(); stat("Saving"); sync()}

// ---------- GitHub ----------
class Fail extends Error {constructor(kind){super(kind); this.kind = kind}}
const enc = s => {let b = ""; for(const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); return btoa(b)};
const dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0)));
async function call(k, opts = {}){
  let r;
  try{r = await fetch(API, {...opts, cache: "no-store", signal: AbortSignal.timeout(20000),
    headers: {Accept: "application/vnd.github+json", Authorization: "Bearer " + k}})}
  catch{throw new Fail("offline")}
  if(r.ok){
    const ends = Date.parse((r.headers.get("github-authentication-token-expiration") || "").replace(" UTC", "Z").replace(" ", "T"));
    if(ends) mem.set("ends", ends);
    return r.json()}
  if(r.status === 401) throw new Fail("key");
  if(r.status === 404) throw new Fail("access");
  if(r.status === 409 || r.status === 422) throw new Fail("conflict");
  if(r.status === 403 || r.status === 429)
    throw new Fail(r.status === 429 || r.headers.get("x-ratelimit-remaining") === "0" || r.headers.get("retry-after") ? "busy" : "write");
  throw new Fail("server")}
async function load(k){
  const f = await call(k);
  let d; try{d = JSON.parse(dec(f.content))}catch{}
  if(!okDoc(d)) throw new Fail("file");
  return {d, sha: f.sha}}
const wait = ms => new Promise(r => setTimeout(r, ms));

let running = false, again = false, lastRead = 0;
async function sync(fresh){
  if(!key) return;
  if(running){again = true; return}
  running = true;
  const slow = setTimeout(() => ops.length && stat("Still saving. Check your signal.", true), 6000);
  let lost = false;
  try{
    const k = key;
    if(fresh || !sha){const f = await load(k); if(k !== key) return; base = f.d; sha = f.sha; lastRead = Date.now(); mem.set("base", base)}
    for(let tries = 0; ops.length;){
      const batch = ops.slice(), next = {...base, items: replay(base.items, batch)};
      const gone = batch.some(o => o.op === "update" && !Object.hasOwn(next.items, o.id) && !batch.some(b => b.id === o.id && b.op === "delete"));
      try{
        // Nothing to write if every change already matches the file
        if(JSON.stringify(next) !== JSON.stringify(base)){
          const r = await call(k, {method: "PUT", body: JSON.stringify({message: "Update list from the app", content: enc(JSON.stringify(next, null, 1) + "\n"), sha})});
          sha = r.content.sha}
        if(k !== key) return;
        base = next; mem.set("base", base);
        ops = ops.slice(batch.length); mem.set("ops", ops); lost ||= gone; tries = 0;
      }catch(e){
        if(e.kind !== "conflict" || ++tries > 5) throw e;
        // Someone else saved first: read the newest file and replay on top of it
        await wait(300 * tries + Math.random() * 300);
        const f = await load(k); if(k !== key) return; base = f.d; sha = f.sha}
    }
    rebuild(); render();
    const days = Math.ceil(((mem.get("ends") || Infinity) - Date.now()) / 864e5);
    if(lost) stat("An item you changed was removed somewhere else, so that change wasn't saved.", true);
    else if(days <= 14) stat("Saved. Your key runs out in " + days + (days === 1 ? " day." : " days.") + " Make a new one and add it under Key settings.", true);
    else stat("Saved. Claude sees the same list.");
  }catch(e){
    sha = null; rebuild(); render();
    const n = ops.length, kept = n ? " Your changes are kept on this device." : "";
    if(e.kind === "key" || e.kind === "access" || e.kind === "write"){stat(WHY[e.kind] + kept, true); if(!base || e.kind === "key") setup(WHY[e.kind] + kept)}
    else stat((WHY[e.kind] || "Something went wrong. Close the app and open it again.") + (n ? kept + " They'll save when you're back." : ""), true);
    if(!base) $("sum").textContent = "Can't reach your list yet";
  }finally{
    clearTimeout(slow); running = false;
    if(again){again = false; sync()}}
}
const WHY = {
  offline: "No connection.", busy: "GitHub asked the app to slow down. It will try again in a minute.", server: "GitHub is having trouble.",
  conflict: "The list kept changing somewhere else.", file: "The list file couldn't be read. Ask Claude to check it.",
  key: "GitHub didn't accept this key. It may have expired.",
  access: "This key can't open the list. Check that it includes " + REPO.split("/")[1] + ".",
  write: "This key can read the list but not save. It needs Contents set to Read and write."};

// ---------- Unlock ----------
function setup(msg){
  $("setup").hidden = false; $("lists").hidden = $("add").hidden = true; $("when").hidden = true; $("sw").disabled = true; $("chev").hidden = true; menu(false);
  $("ttl").textContent = "To-do"; $("sum").textContent = key ? "Key settings" : "Locked on this device";
  $("s-h").textContent = key ? "Change your key" : "Unlock your list";
  $("s-rm").hidden = !key; $("s-x").hidden = !key || !base;
  $("s-e").hidden = !msg; $("s-e").textContent = msg || ""}
function unlocked(){$("setup").hidden = true; $("lists").hidden = $("add").hidden = false; $("sw").disabled = false; $("chev").hidden = false; render(); chips()}
$("s-repo").textContent = REPO.split("/")[1];
$("s-f").onsubmit = async e => {
  e.preventDefault(); const k = $("s-key").value.trim(); if(!k) return;
  $("s-go").disabled = true; $("s-e").hidden = true;
  try{
    mem.set("ends", null);
    const f = await load(k);
    key = k; mem.set("key", k); base = f.d; sha = f.sha; mem.set("base", base); $("s-key").value = "";
    rebuild(); unlocked(); stat("Saved. Claude sees the same list."); sync();
  }catch(x){$("s-e").textContent = WHY[x.kind] || "That didn't work. Try again."; $("s-e").hidden = false}
  $("s-go").disabled = false};
$("s-x").onclick = () => {$("s-key").value = ""; if(base){unlocked(); sync(true)}};
$("s-rm").onclick = () => {
  if($("s-rm").dataset.sure){for(const k of ["key", "base", "ops", "ends"]) mem.set(k, null); location.reload()}
  else{$("s-rm").dataset.sure = 1; $("s-rm").textContent = ops.length ? "Tap again to remove. Changes that haven't saved will be lost." : "Tap again to remove"}};
$("keyb").onclick = () => {setup(); scrollTo(0, 0)};

// ---------- Dates ----------
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const plus = n => {const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))};
const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const dateOf = s => {const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d)};
const nice = s => {
  const n = Math.round((dateOf(s) - dateOf(plus(0))) / 864e5), d = dateOf(s);
  if(n === 0) return "Today"; if(n === 1) return "Tomorrow"; if(n === -1) return "Yesterday";
  const o = {weekday: "short", month: "short", day: "numeric"}; if(d.getFullYear() !== new Date().getFullYear()) o.year = "numeric";
  return d.toLocaleDateString("en-US", o)};
const endOf = x => (x.due < plus(0) ? "Free period ended " : "Free until ") + (x.approx ? "about " : "") + dateOf(x.due).toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) + (x.approx ? " (estimate)" : "");

// ---------- Screen ----------
const listOf = x => LISTS.some(l => l.key === x.list) ? x.list : LISTS[0].key;
const L = k => LISTS.find(l => l.key === k) || LISTS[0];
const all = () => Object.entries(local).map(([id, x]) => ({...x, id, text: String(x.text ?? ""), note: String(x.note ?? ""), due: isDate(x.due) ? x.due : ""}));
const stat = (t, bad) => {$("stat").textContent = t; $("stat").className = bad ? "bad" : ""};
const el = (tag, cls, text) => {const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e};
function toast(t, fn){clearTimeout(toastT); undoFn = fn; $("toast").firstElementChild.textContent = t; $("toast").hidden = false; toastT = setTimeout(() => $("toast").hidden = true, 6000)}
function row(x){
  const have = L(listOf(x)).have, li = el("li", have ? "have" : x.done ? "done" : "");
  const c = el("button", "ck"), i = el("i"); c.type = "button"; c.id = "c-" + x.id; i.append(svg("M3.5 10.5l4.5 4.5 8.5-10", "0 0 20 20")); c.append(i); c.dataset.ck = x.id;
  c.setAttribute("role", "checkbox"); c.setAttribute("aria-checked", !!x.done); c.setAttribute("aria-label", x.text);
  const b = el("button", "it"); b.type = "button"; b.id = "i-" + x.id; b.dataset.ed = x.id; b.append(el("b", "", x.text));
  if(x.due && (have || !x.done)) b.append(el("small", x.due < plus(0) ? "late" : "", have ? endOf(x) : nice(x.due)));
  if(x.note && (have || !x.done)) b.append(el("small", "nt", x.note));
  if(have) li.append(b); else li.append(c, b); return li}
function render(){
  if(!base || !$("setup").hidden) return;
  const f = document.activeElement?.id, items = all(), now = plus(0), T = L(tab);
  const open = items.filter(x => !x.done || L(listOf(x)).have), mine = open.filter(x => listOf(x) === tab);
  mine.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || String(a.created).localeCompare(String(b.created)));
  $("menu").replaceChildren(...LISTS.map(l => {
    const b = el("button"); b.type = "button"; b.id = "t-" + l.key; b.dataset.tab = l.key; b.setAttribute("aria-current", l.key === tab);
    b.append(svg(Object.hasOwn(ICONS, l.icon) ? ICONS[l.icon] : ICONS.list), l.name || l.key, el("span", "", open.filter(x => listOf(x) === l.key).length)); return b}));
  $("ttl").textContent = T.title || T.name || T.key; $("new").placeholder = T.add || "Add an item"; $("addb").disabled = false;
  const late = mine.filter(x => x.due && x.due < now), td = mine.filter(x => x.due === now);
  const act = mine.filter(x => x.status === "active"), cl = mine.filter(x => x.status !== "active");
  $("sum").textContent = T.have && mine.length ? act.length + " active, " + cl.length + " to activate" : !mine.length ? T.none || "Nothing left to do" : T.left ? mine.length + " " + T.left :
    [late.length && late.length + " overdue", td.length && td.length + " due today", mine.length + " open"].filter(Boolean).join(", ");
  const groups = (T.have ? [["Active", act], ["Claimed, not activated", cl]] : [["Overdue", late, "late"], ["Today", td], ["Coming up", mine.filter(x => x.due > now)], ["No date", mine.filter(x => !x.due)]]).filter(g => g[1].length);
  $("list").replaceChildren();
  for(const [n, xs, cls] of groups){
    if(T.dated || T.have || groups.length > 1) $("list").append(el("h2", cls, n));
    const u = el("ul"); u.append(...xs.map(row)); $("list").append(u)}
  if(!mine.length){const e = el("div", "empty"); e.append(el("b", "", T.have ? T.none : "All clear"), "Add something above, or ask Claude to."); $("list").append(e)}
  const dn = items.filter(x => x.done && !T.have && listOf(x) === tab).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt)));
  $("dn").hidden = !dn.length; $("dnt").textContent = (T.finished || "Finished") + " (" + dn.length + ")"; $("dnl").replaceChildren(...dn.map(row));
  if(f && document.activeElement?.id !== f && /^[cit]-/.test(f)) $(f)?.focus({preventScroll: true})}
const clean = x => {const {id, ...r} = x; return r};
function check(id){
  const x = local[id]; if(!x) return; const was = {done: !!x.done, doneAt: x.doneAt || ""};
  change(id, "update", x.done ? {done: false, doneAt: ""} : {done: true, doneAt: new Date().toISOString()});
  toast((was.done ? "Back on the list: " : "Done: ") + x.text, () => local[id] && change(id, "update", was))}
function remove(ids, msg){const old = ids.map(i => [i, clean(local[i])]); ids.forEach(i => change(i, "delete")); toast(msg, () => old.forEach(([i, x]) => change(i, "set", x)))}

// ---------- Editing ----------
let before = null;   // the item as it was when the editor opened, so only fields you changed are saved
const form = () => {const n = {text: $("e-text").value.trim(), due: $("e-due").value, note: $("e-note").value.trim(), list: $("e-list").value};
  if(L(n.list).have){n.status = $("e-status").value; n.approx = !!n.due && $("e-approx").checked} return n};
function kind(){const h = !!L($("e-list").value).have; $("e-stl").hidden = $("e-apl").hidden = !h; $("e-when").hidden = h; $("e-duel").textContent = h ? "Free until" : "Date"}
function openEd(id){
  const x = local[id]; if(!x) return; editing = id;
  $("e-list").replaceChildren(...LISTS.map(l => {const o = el("option", "", l.name || l.key); o.value = l.key; return o}));
  $("e-text").value = x.text || ""; $("e-due").value = isDate(x.due) ? x.due : ""; $("e-note").value = x.note || ""; $("e-list").value = listOf(x);
  $("e-status").value = x.status === "active" ? "active" : "claimed"; $("e-approx").checked = !!x.approx; kind();
  before = form(); $("ed").showModal()}
$("edf").onsubmit = e => {
  e.preventDefault(); const n = form(), ch = {}; if(!n.text) return;
  if(local[editing]){for(const k in n) if(n[k] !== before[k]) ch[k] = n[k]; if(Object.keys(ch).length) change(editing, "update", ch)}
  else stat("That item was removed somewhere else, so the edit wasn't saved.", true);
  $("ed").close()};
$("e-x").onclick = () => $("ed").close();
$("ed").onclick = e => {if(e.target === $("ed")) $("ed").close()};
$("ed").onclose = () => {editing = null};
$("e-del").onclick = () => {const id = editing; $("ed").close(); if(local[id]) remove([id], "Deleted: " + local[id].text)};
$("e-when").onclick = e => {const b = e.target.closest("button"); if(b) $("e-due").value = b.dataset.d === "" ? "" : plus(+b.dataset.d)};
$("e-list").onchange = kind;

// ---------- Adding, switching lists ----------
function chips(){const v = $("newdate").value; $("when").hidden = !base || !L(tab).dated || !$("new").value.trim() || !$("setup").hidden;
  for(const b of $("when").querySelectorAll("button")) b.setAttribute("aria-pressed", v === plus(+b.dataset.d))}
function menu(o, back){$("menu").hidden = $("scrim").hidden = !o; $("sw").setAttribute("aria-expanded", o); if(o) $("t-" + tab)?.focus({preventScroll: true}); else if(back) $("sw").focus({preventScroll: true})}
$("sw").onclick = () => menu($("menu").hidden);
$("scrim").onclick = () => menu(false, true);
$("menu").onclick = e => {const b = e.target.closest("[data-tab]"); if(b){tab = b.dataset.tab; menu(false, true); render(); chips(); scrollTo(0, 0)}};
document.addEventListener("keydown", e => {if(e.key === "Escape" && !$("menu").hidden) menu(false, true)});
$("new").oninput = chips; $("newdate").onchange = chips;
$("when").onclick = e => {const b = e.target.closest("button"); if(!b) return; const d = plus(+b.dataset.d); $("newdate").value = $("newdate").value === d ? "" : d; chips(); $("new").focus()};
$("add").onsubmit = e => {
  e.preventDefault(); const text = $("new").value.trim(); if(!text || !base) return;
  change("t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), "set",
    {text, note: "", due: L(tab).dated ? $("newdate").value : "", list: tab, done: false, doneAt: "", ...(L(tab).have ? {status: "claimed", approx: false} : {}), created: new Date().toISOString()});
  $("new").value = ""; $("newdate").value = ""; chips()};
document.querySelector("main").addEventListener("click", e => {const c = e.target.closest("[data-ck]"), i = e.target.closest("[data-ed]"); if(c) check(c.dataset.ck); else if(i) openEd(i.dataset.ed)});
$("clr").onclick = () => {const ids = all().filter(x => x.done && listOf(x) === tab).map(x => x.id); remove(ids, ids.length + " cleared")};
$("undo").onclick = () => {$("toast").hidden = true; undoFn?.(); undoFn = null};

// ---------- Keeping up to date ----------
let day = plus(0);
const tick = () => {
  if(document.hidden) return;
  if(plus(0) !== day){day = plus(0); render(); chips()}
  if($("setup").hidden && (ops.length || Date.now() - lastRead > 45000)) sync(true)};
setInterval(tick, 60000);
document.addEventListener("visibilitychange", () => {if(!document.hidden){lastRead = 0; tick()}});
addEventListener("online", tick);

// It opens on the first list. A link can open another one by its key, such as #main
const byHash = () => {const k = location.hash.slice(1); if(LISTS.some(l => l.key === k)){tab = k; render(); chips()}};
addEventListener("hashchange", byHash);
if(base && !okDoc(base)) base = null;
if(!key) setup(); else{rebuild(); unlocked(); byHash(); stat("Checking for changes"); sync(true)}
navigator.serviceWorker?.register("sw.js").catch(() => {});
}

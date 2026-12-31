"use strict";
// Shows a finished trip's pages, which are kept in a private repository. They run in a sandboxed
// frame with no access to this page, so nothing in them can reach the saved key.
const PAGES = ["index.html", "map.html", "restaurants.html", "shopping.html"];
const store = new Store({ app: "italy", repo: "vibes-n-code/apps-shared", dir: "italy", read: PAGES });
let view = document.getElementById("view");
const bar = document.getElementById("bar");
let page = null, shown = null;

// Inside the frame: links between the pages ask this page to switch, and #links scroll
const HELPER = `<script>document.addEventListener("click", e => {
  const a = e.target.closest("a[href]"); if (!a) return;
  const h = a.getAttribute("href");
  if (h[0] === "#") { e.preventDefault(); document.getElementById(h.slice(1))?.scrollIntoView({ behavior: "smooth" }); }
  else if (/^[a-z]+\\.html(#|$)/.test(h)) { e.preventDefault(); parent.postMessage({ page: h }, "*"); }
  else if (/^https?:/.test(h)) a.target = "_blank";
}, true);<\/script>`;

function open(link) {
  const [name, hash] = link.split("#");
  if (!PAGES.includes(name)) return;
  page = name;
  const html = store.files[name];
  if (html === shown && !hash) return;
  shown = html;
  const jump = hash && /^[\w-]+$/.test(hash) ? `<script>addEventListener("load", () => document.getElementById("${hash}")?.scrollIntoView());<\/script>` : "";
  // A new frame each time, so the frame adds no history of its own and Back works
  const next = view.cloneNode();
  next.srcdoc = html.replace(/<\/body>/i, () => HELPER + jump + "</body>");
  view.replaceWith(next); view = next;
}
addEventListener("message", e => {
  if (e.source !== view.contentWindow || typeof e.data?.page !== "string") return;
  open(e.data.page);
  if (PAGES.includes(page)) history.pushState(page, "");
});
addEventListener("popstate", e => { if (store.ready) open(e.state || "index.html"); });

store.onupdate = () => { if (store.ready && page && !document.body.classList.contains("locked")) open(page); };
store.onstatus = (text, bad) => { bar.hidden = !bad; bar.firstElementChild.textContent = text; };
const keySettings = lockScreen(store, document.getElementById("lock"), () => open(page || "index.html"));
document.getElementById("keyb").addEventListener("click", () => keySettings());
store.watch();
navigator.serviceWorker?.register("sw.js", { updateViaCache: "none" }).catch(() => {});

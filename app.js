/* Candescent Room Inventory - photo -> AI draft -> review -> sign -> PDF -> email (demo) */
(() => {
"use strict";
const API = "https://candescent-inventory-api.pages.dev";
const TZ = "America/Edmonton";
const CONDITIONS = ["New", "Good", "Fair", "Poor", "Damaged"];
const INSPECTORS = ["Charlene Jegen", "Vicki Parker"];
const ROOMS = ["Living room", "Kitchen", "Dining", "Bedroom 1", "Bedroom 2", "Bedroom 3", "Bathroom 1", "Bathroom 2", "Laundry", "Garage", "Outdoor"];
const PRESETS = {
  living: ["Sofa", "Loveseat", "Armchair", "Coffee table", "Side table", "TV", "TV stand", "Floor lamp", "Table lamp", "Rug", "Curtains", "Blinds", "Bookshelf", "Framed art", "Mirror", "Ceiling light", "Smoke detector"],
  kitchen: ["Fridge", "Stove", "Range hood", "Microwave", "Dishwasher", "Kitchen table", "Chairs", "Bar stools", "Toaster", "Kettle", "Coffee maker", "Blinds", "Light fixture", "Smoke detector", "Fire extinguisher"],
  dining: ["Dining table", "Dining chairs", "Buffet / sideboard", "Light fixture", "Rug", "Blinds", "Framed art"],
  bedroom: ["Bed frame", "Mattress", "Headboard", "Nightstand", "Dresser", "Table lamp", "Mirror", "Desk", "Desk chair", "Blinds", "Curtains", "Closet shelving", "Ceiling light", "Smoke detector"],
  bathroom: ["Mirror", "Vanity", "Medicine cabinet", "Towel bar", "Toilet paper holder", "Shower curtain rod", "Bath mat", "Exhaust fan", "Light fixture"],
  laundry: ["Washer", "Dryer", "Laundry sink", "Shelving", "Ironing board", "Light fixture"],
  garage: ["Garage door opener", "Remote", "Shelving", "Workbench", "Snow shovel", "Lawn mower", "Garbage bins"],
  outdoor: ["Patio table", "Patio chairs", "BBQ", "Planters", "Hose", "Outdoor light", "Snow shovel"],
  other: ["Chair", "Table", "Lamp", "Shelving", "Blinds", "Light fixture", "Smoke detector"],
};
const presetFor = (name) => {
  const n = name.toLowerCase();
  for (const k of ["living", "kitchen", "dining", "bedroom", "bathroom", "laundry", "garage", "outdoor"]) if (n.includes(k)) return PRESETS[k];
  return PRESETS.other;
};

/* ---------- storage: IndexedDB (own db name; github.io origin is shared) ---------- */
const DBN = "candescent-ai-inventory";
let dbp;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open(DBN, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("inv", { keyPath: "id" }); r.result.createObjectStore("photos", { keyPath: "id" }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (store, mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };
// Blobs are stored as ArrayBuffers: Safari private mode (and WebKit test contexts) reject Blobs in IndexedDB
const packB = async (b) => (b instanceof Blob ? { __b: await b.arrayBuffer(), type: b.type } : b);
const unpackB = (v) => (v && v.__b ? new Blob([v.__b], { type: v.type }) : v);
const put = async (store, v) => { if (store === "photos") v = { ...v, full: await packB(v.full), thumb: await packB(v.thumb) }; return tx(store, "readwrite", (s) => s.put(v)); };
const get = async (store, k) => { const v = await tx(store, "readonly", (s) => s.get(k)); if (v && store === "photos") { v.full = unpackB(v.full); v.thumb = unpackB(v.thumb); } return v; };
const del = (store, k) => tx(store, "readwrite", (s) => s.delete(k));
const all = (store) => tx(store, "readonly", (s) => s.getAll());

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const fmt = (t, o) => new Date(t).toLocaleString("en-CA", { timeZone: TZ, ...o }).replace(/\./g, "");
const fmtStamp = (t) => fmt(t, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " MT";
const ICON = {
  cam: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  spark: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>',
  chev: '<svg class="chev" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  trash: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  room: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10.5 12.5h3v3h-3z" fill="currentColor"/></svg>',
  check: '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  list: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7h11M9 12h11M9 17h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4.5" cy="7" r="1.3" fill="currentColor"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor"/><circle cx="4.5" cy="17" r="1.3" fill="currentColor"/></svg>',
};
let toastT;
function toast(msg, ms = 2000) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms); }
const view = $("#view");
const urls = new Map();
const photoURL = async (pid) => { if (urls.has(pid)) return urls.get(pid); const p = await get("photos", pid); if (!p) return ""; const u = URL.createObjectURL(p.thumb); urls.set(pid, u); return u; };
const totalItems = (inv) => inv.rooms.reduce((a, r) => a + r.items.reduce((x, i) => x + (+i.quantity || 0), 0), 0);
const save = (inv) => { inv.updatedAt = Date.now(); return put("inv", inv); };
const foot = () => `<div class="foot"><span>Powered by</span><img src="assets/itrs.png" alt="IT Rapid Support"></div>`;

function bar({ title, back, right = "" } = {}) {
  $("#barTitle").innerHTML = title ? esc(title) : '<img src="assets/logo.png" alt="Candescent Property Management" class="bar-logo">';
  const b = $("#back"); b.hidden = !back; b.onclick = () => { location.hash = back; };
  $("#barRight").innerHTML = right;
}
function dock(html) { let d = $("#dock"); if (!d) { d = document.createElement("div"); d.id = "dock"; d.className = "dock"; document.body.appendChild(d); } d.innerHTML = html ? `<div class="dock-inner">${html}</div>` : ""; d.hidden = !html; return d; }

/* ---------- compression worker ---------- */
let worker; const pending = new Map();
function compress(file, stamp) {
  return new Promise((res, rej) => {
    if (typeof OffscreenCanvas === "undefined") return compressMain(file, stamp).then(res, rej);
    if (!worker) { worker = new Worker("compress-worker.js"); worker.onmessage = (e) => { const p = pending.get(e.data.id); pending.delete(e.data.id); if (!p) return; e.data.error ? compressMain(p.file, p.stamp).then(p.res, p.rej) : p.res(e.data); }; }
    const id = uid(); pending.set(id, { res, rej, file, stamp }); worker.postMessage({ id, file, stamp });
  });
}
async function compressMain(file, stamp) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const r = (max, q) => new Promise((res) => {
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
    const fs = Math.max(12, Math.round(w / 48)); g.font = `600 ${fs}px -apple-system, Helvetica, Arial, sans-serif`; const tw = g.measureText(stamp).width; const pad = Math.round(fs * .55);
    g.fillStyle = "rgba(20,38,45,0.72)"; g.fillRect(w - tw - pad * 3, h - fs - pad * 3, tw + pad * 2, fs + pad * 2); g.fillStyle = "#fff"; g.textBaseline = "top"; g.fillText(stamp, w - tw - pad * 2, h - fs - pad * 2);
    c.toBlob(res, "image/jpeg", q);
  });
  return { full: await r(2048, .82), thumb: await r(640, .72) };
}
const blobToDataURL = (b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });

/* ---------- router ---------- */
async function route() {
  const h = location.hash.replace(/^#\/?/, "");
  const p = h.split("/");
  window.scrollTo(0, 0);
  try {
    if (!h) return home();
    if (p[0] === "new") return start();
    if (p[0] === "inv" && p[1]) {
      const inv = await get("inv", p[1]); if (!inv) { location.hash = ""; return; }
      if (p[2] === "room" && p[3]) return room(inv, p[3]);
      if (p[2] === "finish") return finish(inv);
      if (p[2] === "done") return done(inv);
      return rooms(inv);
    }
    home();
  } catch (e) { console.error(e); view.innerHTML = `<p class="empty">Something went wrong: ${esc(e.message || e)}</p>`; }
}
window.addEventListener("hashchange", route);

/* ---------- home ---------- */
async function home() {
  bar(); dock(`<a class="btn btn-primary" href="#/new">${ICON.cam}<span>Start an inventory</span></a>`);
  const list = (await all("inv")).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
  view.innerHTML = `<section class="hero">
    <h1>Room inventory</h1>
    <p class="lead">Photograph each room. AI drafts the list of furniture and appliances, you check it, sign, and the PDF is emailed.</p>
    <ol class="steps"><li><b>1</b><span>Add the property and pick the rooms</span></li><li><b>2</b><span>Take up to 4 photos per room, tap Identify items</span></li><li><b>3</b><span>Fix anything the AI got wrong, then sign and send</span></li></ol>
  </section>
  ${list.length ? `<h2>Recent</h2><div class="list">${list.map((i) => `<a class="row-card" href="#/inv/${i.id}${i.emailedAt ? "/done" : ""}"><div class="room-icon ${i.emailedAt ? "done" : ""}">${ICON.room}</div><div class="grow"><div class="t">${esc(i.property || "Untitled")}${i.unit ? `, unit ${esc(i.unit)}` : ""}</div><div class="s">${esc(i.type)} &middot; ${fmt(i.startedAt, { month: "short", day: "numeric" })} &middot; ${totalItems(i)} items</div></div>${i.emailedAt ? '<span class="pill ok">Sent</span>' : '<span class="pill warm">Draft</span>'}${ICON.chev}</a>`).join("")}</div>` : ""}
  ${foot()}`;
}

/* ---------- start ---------- */
function start() {
  bar({ title: "New inventory", back: "#/" });
  const last = localStorage.getItem("cai.inspector") || INSPECTORS[0];
  const known = INSPECTORS.includes(last);
  view.innerHTML = `<h1>Property</h1>
  <form id="f" autocomplete="off">
    <label class="field"><span>Property address</span><input class="input" name="property" required placeholder="123 Main St, Hinton" autocapitalize="words"></label>
    <label class="field"><span>Unit (optional)</span><input class="input" name="unit" placeholder="e.g. 4B"></label>
    <label class="field"><span>Inspector</span><select class="input" name="inspector">${INSPECTORS.map((n) => `<option ${n === last ? "selected" : ""}>${n}</option>`).join("")}<option value="__other" ${known ? "" : "selected"}>Other</option></select></label>
    <label class="field" id="otherWrap" ${known ? "hidden" : ""}><span>Inspector name</span><input class="input" name="other" value="${known ? "" : esc(last)}" autocapitalize="words"></label>
    <div class="field"><span>Inventory type</span><div class="seg" id="type" role="group">${["Move-in", "Move-out", "Annual"].map((t, i) => `<button type="button" aria-pressed="${i === 0}">${t}</button>`).join("")}</div></div>
    <label class="field" id="cmpWrap" hidden><span>Move-in reference to compare (optional)</span><input class="input" name="compareTo" placeholder="INV-XXXXXX" autocapitalize="characters"></label>
  </form>`;
  const f = $("#f"); let type = "Move-in";
  f.inspector.onchange = () => { $("#otherWrap").hidden = f.inspector.value !== "__other"; };
  $("#type").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; type = b.textContent; [...$("#type").children].forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#cmpWrap").hidden = type !== "Move-out"; };
  dock(`<button class="btn btn-primary" id="go">Choose rooms</button>`);
  $("#go").onclick = async () => {
    const property = f.property.value.trim(); if (!property) { f.property.focus(); toast("Add the property address"); return; }
    const inspector = f.inspector.value === "__other" ? f.other.value.trim() : f.inspector.value; if (!inspector) { f.other.focus(); toast("Add the inspector's name"); return; }
    localStorage.setItem("cai.inspector", inspector);
    const inv = { id: uid(), property, unit: f.unit.value.trim(), inspector, type, compareTo: type === "Move-out" ? f.compareTo.value.trim().toUpperCase() : "", startedAt: Date.now(), rooms: [] };
    if (inv.compareTo) {
      try { const r = await fetch(`${API}/api/inventories/${encodeURIComponent(inv.compareTo)}`); if (!r.ok) throw new Error(r.status === 404 ? "not found" : "error"); inv.compareData = await r.json(); toast(`Loaded move-in ${inv.compareTo}`); }
      catch (e) { toast(`Couldn't load ${inv.compareTo} (${e.message}). You can carry on without it.`, 3800); inv.compareTo = ""; }
    }
    await save(inv); location.hash = `#/inv/${inv.id}`;
  };
}

async function aiImage(blob) {
  try {
    const bmp = await createImageBitmap(blob); const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    if (k >= 1) return blobToDataURL(blob);
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85);
  } catch { return blobToDataURL(blob); }
}

/* ---------- rooms ---------- */
function rooms(inv) {
  bar({ title: inv.property, back: "#/" });
  const used = new Set(inv.rooms.map((r) => r.name));
  const suggestions = inv.compareData ? [...new Set([...inv.compareData.rooms.map((r) => r.name), ...ROOMS])] : ROOMS;
  view.innerHTML = `<h1>Rooms</h1>
  <p class="lead">${inv.rooms.length ? "Tap a room to add photos and items." : "Add the rooms you're inventorying."}${inv.compareData ? ` Comparing with move-in ${esc(inv.compareTo)}.` : ""}</p>
  <div class="list rooms-grid">${inv.rooms.map((r) => { const n = r.items.reduce((a, i) => a + (+i.quantity || 0), 0); const chk = r.items.filter((i) => i.conf === "check" || i.conf === "qty").length; const pct = r.items.length ? Math.round((1 - chk / r.items.length) * 100) : 0; return `<a class="row-card room-card" href="#/inv/${inv.id}/room/${r.key}"><div class="ring ${r.items.length && !chk ? "done" : ""}" style="--p:${pct}" aria-label="${pct}% reviewed"><span>${r.items.length ? n : r.mode === "manual" ? ICON.list : ICON.room}</span></div><div class="grow"><div class="t">${esc(r.name)}</div><div class="s">${r.photos.length} photo${r.photos.length === 1 ? "" : "s"} &middot; ${n} item${n === 1 ? "" : "s"}${chk ? ` &middot; <span class="chk-txt">${chk} to check</span>` : r.items.length ? " &middot; reviewed" : ""}</div></div>${ICON.chev}</a>`; }).join("")}</div>
  <h2>Add a room</h2>
  <div class="chips">${suggestions.filter((n) => !used.has(n)).map((n) => `<button class="chip" data-room="${esc(n)}">+ ${esc(n)}</button>`).join("")}</div>
  <div class="custom-room"><input class="input" id="custom" placeholder="Other room, e.g. Den" autocapitalize="words"><button class="btn btn-ghost" id="addCustom">Add</button></div>
  ${foot()}`;
  const add = async (name) => { name = name.trim(); if (!name) return; let n = name, i = 2; while (inv.rooms.some((r) => r.name === n)) n = `${name} ${i++}`; inv.rooms.push({ key: uid(), name: n, mode: "ai", photos: [], items: [] }); await save(inv); rooms(inv); toast(`${n} added`); };
  view.querySelectorAll("[data-room]").forEach((b) => (b.onclick = () => add(b.dataset.room)));
  $("#addCustom").onclick = () => add($("#custom").value);
  $("#custom").onkeydown = (e) => { if (e.key === "Enter") add(e.target.value); };
  dock(inv.rooms.length ? `<a class="btn btn-dark" href="#/inv/${inv.id}/finish">Review and sign</a>` : "");
}

/* ---------- room ---------- */
async function room(inv, key) {
  const r = inv.rooms.find((x) => x.key === key); if (!r) { location.hash = `#/inv/${inv.id}`; return; }
  bar({ title: r.name, back: `#/inv/${inv.id}`, right: `<button class="btn-quiet btn" id="rmRoom" aria-label="Remove room">${ICON.trash}</button>` });
  let busy = false, aiTimer = null, justIdentified = false;
  const draw = async () => {
    const thumbs = await Promise.all(r.photos.map((p) => photoURL(p.id)));
    const manual = r.mode === "manual";
    const preset = presetFor(r.name);
    const nChk = r.items.filter((i) => i.conf === "check" || i.conf === "qty").length;
    view.innerHTML = `
    <div class="seg" id="mode" role="group" aria-label="Mode" style="margin-bottom:18px"><button aria-pressed="${!manual}" data-m="ai">${ICON.spark.replace('width="20" height="20"', 'width="16" height="16"')} Photos + AI</button><button aria-pressed="${manual}" data-m="manual">Pick from list</button></div>
    ${manual ? `
      <h2 style="margin-top:0">Tap to add</h2>
      <div class="picker">${preset.map((n) => { const on = r.items.some((i) => i.name.toLowerCase() === n.toLowerCase()); return `<button class="chip" data-pick="${esc(n)}" aria-pressed="${on}">${on ? "&#10003; " : "+ "}${esc(n)}</button>`; }).join("")}</div>
    ` : `<div class="room-grid"><div class="col-photos">
      <div class="photos ${busy ? "scanning" : ""}">${r.photos.map((p, i) => `<div class="ph" data-phn="${i + 1}"><img src="${thumbs[i]}" alt="Photo ${i + 1}"><span class="n">${i + 1}</span><button class="x" data-rmph="${p.id}" aria-label="Remove photo ${i + 1}">${ICON.x}</button></div>`).join("")}${r.photos.length < 4 ? `<button class="ph-add" id="shoot">${ICON.cam}<span>${r.photos.length ? "Add photo" : "Take photo"}</span></button>` : ""}</div>
      <div id="aiBox">${r.ai ? `<div class="ai-meta">Identified ${fmt(r.ai.at, { hour: "numeric", minute: "2-digit" })} MT from ${r.ai.photos} photo${r.ai.photos === 1 ? "" : "s"} in ${(r.ai.ms / 1000).toFixed(1)} s. ${nChk ? `${nChk} row${nChk === 1 ? "" : "s"} marked Check. Tap a row's photo tag to see where it is.` : "Both AI models agree on every row."}</div>` : ""}</div>
    </div><div class="col-items">`}
    <div class="items-head"><h2>Items <span class="muted small">(${r.items.reduce((a, i) => a + (+i.quantity || 0), 0)})</span></h2>${nChk ? `<button class="btn-ok" id="allOk">${ICON.check}<span>Looks right</span></button>` : ""}</div>
    <button class="missed" id="missed">+ Missed something? Add item</button>
    <div class="items" id="items">
      ${r.items.length ? r.items.map((it, ix) => `<div class="item ${justIdentified ? "pop" : ""} ${it.conf === "check" ? "is-check" : ""}" style="--i:${ix}" data-id="${it.id}">
        <div class="item-top"><input class="item-name" value="${esc(it.name)}" aria-label="Item name" data-f="name">${it.conf === "check" ? `<span class="badge-check" title="Only one AI model saw this. Confirm or delete.">Check</span>` : ""}<button class="src" data-show="${(it.photos || []).join(",")}" ${it.source === "ai" && it.photos && it.photos.length ? "" : "disabled"}>${it.source === "ai" ? `AI${it.photos && it.photos.length ? " &middot; photo " + it.photos.join(", ") : ""}` : "Added"}</button><button class="item-del" data-del="${it.id}" aria-label="Delete ${esc(it.name)}">${ICON.trash}</button></div>
        <div class="item-bot"><div class="stepper ${it.conf === "qty" ? "is-check" : ""}" ${it.conf === "qty" ? `title="The two AI models counted ${it.quantity} and ${it.alt}"` : ""}><button data-q="-1" aria-label="Less">&minus;</button><input type="number" inputmode="numeric" min="0" value="${+it.quantity || 0}" data-f="quantity" aria-label="Quantity"><button data-q="1" aria-label="More">+</button></div>
        <select class="cond" data-f="condition" data-c="${it.condition}" aria-label="Condition">${CONDITIONS.map((c) => `<option ${c === it.condition ? "selected" : ""}>${c}</option>`).join("")}</select>${it.conf === "qty" ? `<span class="badge-check qty">Check count: ${it.quantity} or ${it.alt}?</span>` : ""}</div>
        <input class="item-note" value="${esc(it.note || "")}" placeholder="Note (colour, material, damage)" data-f="note" aria-label="Note">
      </div>`).join("") : `<div class="empty">${manual ? "Tap items above to add them." : r.photos.length ? "Tap Identify items, or add items yourself." : "Take a photo of the room to start."}</div>`}
      <div class="add-row"><input class="input" id="newItem" placeholder="Add an item" autocapitalize="sentences"><button class="btn btn-ghost" id="addItem" style="min-height:48px">Add</button></div>
    </div>${manual ? "" : "</div></div>"}
    ${foot()}`;
    justIdentified = false;
    // dock
    if (manual) dock(`<a class="btn btn-dark" href="#/inv/${inv.id}">Done with ${esc(r.name)}</a>`);
    else if (r.photos.length && !busy) dock(`<button class="btn btn-primary" id="identify">${ICON.spark}<span>${r.ai ? "Identify again" : "Identify items"}</span></button>${r.items.length ? `<a class="btn btn-ghost" href="#/inv/${inv.id}" style="flex:.55">Done</a>` : ""}`);
    else if (!busy) dock(`<button class="btn btn-primary" id="shoot2">${ICON.cam}<span>Take photo</span></button>`);
    wire();
  };
  const wire = () => {
    $("#mode").onclick = async (e) => { const b = e.target.closest("button"); if (!b || busy) return; r.mode = b.dataset.m; await save(inv); draw(); };
    const shoot = () => { const c = $("#cam"); c.value = ""; c.onchange = () => c.files[0] && addPhoto(c.files[0]); c.click(); };
    $("#shoot") && ($("#shoot").onclick = shoot); $("#shoot2") && ($("#shoot2").onclick = shoot);
    $("#identify") && ($("#identify").onclick = identify);
    view.querySelectorAll("[data-rmph]").forEach((b) => (b.onclick = async () => { r.photos = r.photos.filter((p) => p.id !== b.dataset.rmph); await del("photos", b.dataset.rmph); await save(inv); draw(); }));
    view.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = async () => {
      const n = b.dataset.pick; const ex = r.items.find((i) => i.name.toLowerCase() === n.toLowerCase());
      if (ex) r.items = r.items.filter((i) => i !== ex); else r.items.push({ id: uid(), name: n, quantity: 1, condition: "Good", note: "", source: "manual" });
      await save(inv); draw();
    }));
    const items = $("#items");
    items.oninput = items.onchange = async (e) => {
      const el = e.target; const f = el.dataset.f; if (!f) return; const row = el.closest(".item"); const it = r.items.find((i) => i.id === row.dataset.id); if (!it) return;
      it[f] = f === "quantity" ? Math.max(0, parseInt(el.value, 10) || 0) : el.value; if (f === "condition") el.dataset.c = el.value;
      if (it.conf === "check" || it.conf === "qty") { touch(it); row.classList.remove("is-check"); row.querySelectorAll(".badge-check").forEach((b) => b.remove()); row.querySelector(".stepper").classList.remove("is-check"); }
      await save(inv);
    };
    const touch = (it) => { if (it && (it.conf === "check" || it.conf === "qty")) { it.conf = "ok"; } };
    $("#missed").onclick = () => { const n = $("#newItem"); n.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => n.focus(), 250); };
    $("#allOk") && ($("#allOk").onclick = async () => { r.items.forEach((i) => { if (i.conf === "check" || i.conf === "qty") i.conf = "ok"; }); await save(inv); await draw(); toast("All rows confirmed"); });
    items.onclick = async (e) => {
      const sh = e.target.closest("[data-show]");
      if (sh && sh.dataset.show) { const ns = sh.dataset.show.split(","); view.querySelectorAll(".ph").forEach((p) => p.classList.toggle("hl", ns.includes(p.dataset.phn))); view.querySelectorAll(".item").forEach((x) => x.classList.remove("sel")); sh.closest(".item").classList.add("sel");
        const first = view.querySelector(`.ph[data-phn="${ns[0]}"]`); if (first && window.innerWidth < 900) first.scrollIntoView({ behavior: "smooth", block: "center" }); clearTimeout(window._hlT); window._hlT = setTimeout(() => view.querySelectorAll(".ph.hl").forEach((p) => p.classList.remove("hl")), 2600); return; }
      const q = e.target.closest("[data-q]"); const d = e.target.closest("[data-del]");
      if (q) { const row = q.closest(".item"); const it = r.items.find((i) => i.id === row.dataset.id); touch(it); row.querySelector(".stepper").classList.remove("is-check"); const bq = row.querySelector(".badge-check.qty"); bq && bq.remove(); it.quantity = Math.max(0, (+it.quantity || 0) + +q.dataset.q); row.querySelector("[data-f=quantity]").value = it.quantity; await save(inv); }
      if (d) { const it = r.items.find((i) => i.id === d.dataset.del); r.items = r.items.filter((i) => i !== it); await save(inv); draw(); toast(`Removed ${it.name}`); }
    };
    const addItem = async () => { const v = $("#newItem").value.trim(); if (!v) { $("#newItem").focus(); return; } r.items.push({ id: uid(), name: v.replace(/^./, (c) => c.toUpperCase()), quantity: 1, condition: "Good", note: "", source: "manual" }); await save(inv); await draw(); $("#newItem").focus(); };
    $("#addItem").onclick = addItem; $("#newItem").onkeydown = (e) => { if (e.key === "Enter") addItem(); };
    $("#rmRoom").onclick = async () => { if (!confirm(`Remove ${r.name} and its photos?`)) return; for (const p of r.photos) await del("photos", p.id); inv.rooms = inv.rooms.filter((x) => x !== r); await save(inv); location.hash = `#/inv/${inv.id}`; };
  };
  const addPhoto = async (file) => {
    if (r.photos.length >= 4) return toast("4 photos per room");
    const ph = view.querySelector("#shoot"); if (ph) { ph.disabled = true; ph.innerHTML = '<span class="ph-busy">Preparing&hellip;</span>'; }
    const takenAt = Date.now();
    try {
      const out = await compress(file, fmtStamp(takenAt));
      const id = uid(); await put("photos", { id, full: out.full, thumb: out.thumb });
      r.photos.push({ id, takenAt, bytes: out.full.size }); await save(inv);
    } catch (e) { console.error("photo", e); toast("Couldn't read that photo. Try again."); }
    draw();
  };
  const identify = async () => {
    if (busy || !r.photos.length) return; busy = true;
    const t0 = Date.now(); dock(""); const box = $("#aiBox");
    box.innerHTML = `<div class="ai-card"><span class="dot"></span><div><div class="t">Identifying items&hellip; <span id="secs">0 s</span></div><div class="s" id="aiStage">Two AI models are reading ${r.photos.length} photo${r.photos.length === 1 ? "" : "s"} of the ${esc(r.name.toLowerCase())}</div></div></div>`;
    view.querySelector(".photos")?.classList.add("scanning"); $("#missed") && ($("#missed").disabled = true);
    const stages = ["Two AI models are reading the photos", "Counting each item", "Comparing the two answers", "Double-checking anything only one model saw"];
    aiTimer = setInterval(() => { const sec = (Date.now() - t0) / 1000; const s = $("#secs"); if (s) s.textContent = `${Math.round(sec)} s`; const st = $("#aiStage"); if (st) st.textContent = stages[Math.min(stages.length - 1, Math.floor(sec / 2.2))] + "…"; }, 500);
    try {
      const images = await Promise.all(r.photos.map(async (p) => aiImage((await get("photos", p.id)).full)));
      const res = await fetch(`${API}/api/identify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ room: r.name, images }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || `Server error ${res.status}`);
      const keep = r.items.filter((i) => i.source !== "ai");
      const fresh = j.items.map((i) => ({ id: uid(), name: i.name, quantity: i.quantity, condition: i.condition, note: i.note, photos: i.photos, source: "ai", conf: i.conf || "high", alt: i.alt }));
      r.items = [...fresh, ...keep.filter((k) => !fresh.some((f) => f.name.toLowerCase() === k.name.toLowerCase()))];
      r.ai = { at: Date.now(), ms: Date.now() - t0, photos: r.photos.length, model: j.model, costUsd: j.costUsd }; justIdentified = true;
      await save(inv);
      const nc = fresh.filter((i) => i.conf !== "high").length; toast(fresh.length ? `${fresh.length} items found${nc ? `, ${nc} to check` : ""}` : "No items found. Add them yourself or retake the photo.");
    } catch (e) {
      toast(`${e.message}. You can add items yourself.`, 4200);
    } finally { clearInterval(aiTimer); busy = false; draw(); }
  };
  draw();
}

/* ---------- compare ---------- */
const nk = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/(\w{3,})(es|s)\b/g, "$1").trim();
function compare(inv) {
  if (!inv.compareData) return null;
  const out = { missing: [], worse: [], added: [] };
  const rank = (c) => CONDITIONS.indexOf(c);
  const before = new Map(); inv.compareData.rooms.forEach((r) => r.items.forEach((i) => before.set(r.name + "|" + nk(i.name), { room: r.name, ...i })));
  const after = new Map(); inv.rooms.forEach((r) => r.items.forEach((i) => after.set(r.name + "|" + nk(i.name), { room: r.name, ...i })));
  for (const [k, b] of before) {
    const a = after.get(k);
    if (!a || (+a.quantity || 0) < (+b.quantity || 0)) out.missing.push({ room: b.room, name: b.name, was: +b.quantity || 0, now: a ? +a.quantity || 0 : 0 });
    if (a && rank(a.condition) > rank(b.condition)) out.worse.push({ room: b.room, name: b.name, was: b.condition, now: a.condition });
  }
  for (const [k, a] of after) if (!before.has(k)) out.added.push({ room: a.room, name: a.name, now: +a.quantity || 0 });
  return out;
}

/* ---------- finish ---------- */
function finish(inv) {
  bar({ title: "Review and sign", back: `#/inv/${inv.id}` });
  const n = totalItems(inv); const photos = inv.rooms.reduce((a, r) => a + r.photos.length, 0); const cmp = compare(inv);
  view.innerHTML = `<h1>Review and sign</h1>
  <div class="summary"><div><b>${inv.rooms.length}</b><span>rooms</span></div><div><b>${n}</b><span>items</span></div><div><b>${photos}</b><span>photos</span></div></div>
  <div class="list">${inv.rooms.map((r) => `<a class="row-card" href="#/inv/${inv.id}/room/${r.key}"><div class="grow"><div class="t">${esc(r.name)}</div><div class="s">${r.items.length ? esc(r.items.slice(0, 5).map((i) => `${i.quantity > 1 ? i.quantity + " " : ""}${i.name}`).join(", ")) + (r.items.length > 5 ? ` +${r.items.length - 5} more` : "") : "No items yet"}</div></div>${ICON.chev}</a>`).join("")}</div>
  ${cmp ? `<h2>Compared with move-in ${esc(inv.compareTo)}</h2><div class="cmp">
    <h3>Missing or fewer (${cmp.missing.length})</h3>${cmp.missing.map((m) => `<div class="cmp-row"><span>${esc(m.room)}: ${esc(m.name)}</span><span class="pill warm">${m.was} &rarr; ${m.now}</span></div>`).join("") || '<div class="cmp-row muted">None</div>'}
    <h3>Condition worse (${cmp.worse.length})</h3>${cmp.worse.map((m) => `<div class="cmp-row"><span>${esc(m.room)}: ${esc(m.name)}</span><span class="pill warm">${m.was} &rarr; ${m.now}</span></div>`).join("") || '<div class="cmp-row muted">None</div>'}
    <h3>New items (${cmp.added.length})</h3>${cmp.added.map((m) => `<div class="cmp-row"><span>${esc(m.room)}: ${esc(m.name)}</span><span class="pill">${m.now}</span></div>`).join("") || '<div class="cmp-row muted">None</div>'}
  </div>` : ""}
  <h2>Inspector signature</h2>
  <div class="sig-wrap"><canvas class="sig" id="sig" aria-label="Signature pad"></canvas><div class="sig-foot"><span>${esc(inv.inspector)}</span><button class="btn btn-quiet" id="clr">Clear</button></div></div>
  <p class="muted small" style="margin-top:12px">Signing confirms you reviewed the items. The PDF says items were identified with AI assistance and reviewed by ${esc(inv.inspector)}.</p>
  ${foot()}`;
  const c = $("#sig"); const g = c.getContext("2d"); let drawn = false, last = null;
  const size = () => { const r = c.getBoundingClientRect(); const d = window.devicePixelRatio || 1; c.width = r.width * d; c.height = r.height * d; g.scale(d, d); g.lineWidth = 2.4; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#14262D"; };
  size();
  const pt = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); last = pt(e); };
  c.onpointermove = (e) => { if (!last) return; const p = pt(e); g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke(); last = p; drawn = true; };
  c.onpointerup = c.onpointercancel = () => { last = null; };
  $("#clr").onclick = () => { g.clearRect(0, 0, c.width, c.height); drawn = false; };
  dock(`<button class="btn btn-primary" id="send">Sign and email PDF</button>`);
  $("#send").onclick = async () => {
    if (!n) return toast("Add at least one item first");
    if (!drawn) return toast("Sign in the box first");
    const btn = $("#send"); btn.disabled = true; btn.textContent = "Saving\u2026";
    try {
      inv.signature = c.toDataURL("image/png"); inv.finishedAt = Date.now();
      const body = { id: inv.serverId, property: inv.property, unit: inv.unit, inspector: inv.inspector, type: inv.type, startedAt: inv.startedAt, finishedAt: inv.finishedAt, compareTo: inv.compareTo || null, rooms: inv.rooms.map((r) => ({ name: r.name, mode: r.mode, items: r.items })) };
      const sr = await fetch(`${API}/api/inventories`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const sj = await sr.json(); if (!sr.ok) throw new Error(sj.error || "Couldn't save");
      inv.serverId = sj.id; await save(inv);
      btn.textContent = "Building PDF\u2026";
      const pdf = await window.buildInventoryPDF(inv, { compare: cmp, getPhoto: (id) => get("photos", id) });
      inv.pdfName = pdf.name; await put("photos", { id: "pdf-" + inv.id, full: pdf.blob, thumb: pdf.blob });
      btn.textContent = "Emailing\u2026";
      const er = await fetch(`${API}/api/email`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: inv.serverId, pdf: await blobToDataURL(pdf.blob) }) });
      const ej = await er.json(); if (!er.ok) throw new Error(ej.error || "Email failed");
      inv.emailedAt = Date.now(); inv.emailedTo = ej.to; await save(inv);
      location.hash = `#/inv/${inv.id}/done`;
    } catch (e) { toast(`${e.message}. Tap to try again.`, 4200); btn.disabled = false; btn.textContent = "Sign and email PDF"; }
  };
}

/* ---------- done ---------- */
async function done(inv) {
  bar({ title: "Sent", back: "#/" });
  view.innerHTML = `<div class="done-card"><div class="done-mark">${ICON.check}</div><h1 style="font-size:26px">Inventory sent</h1>
    <p class="muted">${esc(inv.property)}${inv.unit ? `, unit ${esc(inv.unit)}` : ""}<br>${totalItems(inv)} items in ${inv.rooms.length} rooms<br>Emailed ${inv.emailedAt ? fmtStamp(inv.emailedAt) : ""}${inv.emailedTo ? ` to ${esc(inv.emailedTo)}` : ""}</p>
    <p style="margin:14px 0 0"><span class="pill">Reference ${esc(inv.serverId || "")}</span></p>
    <p class="muted small" style="margin-top:10px">Use this reference at move-out to compare.</p></div>
    ${foot()}`;
  dock(`<button class="btn btn-ghost" id="open">Open PDF</button><a class="btn btn-primary" href="#/new">New inventory</a>`);
  $("#open").onclick = async () => { const p = await get("photos", "pdf-" + inv.id); if (!p) return toast("PDF not on this device"); const u = URL.createObjectURL(p.full); window.open(u, "_blank") || (location.href = u); };
}

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.__cai = { get, all, compare };
route();
})();

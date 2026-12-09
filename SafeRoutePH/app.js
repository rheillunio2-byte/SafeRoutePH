"use strict";

// SafeRoute PH - Cagayan de Oro pilot.
// A preparedness tool, not an official emergency service. No live alert feeds are integrated.
// All text from data files and user input is inserted with textContent (never innerHTML).

(function () {
  const S = window.SRLib;
  const STORAGE_KEY = "saferoute.v2";
  const LEGACY_PLAN_KEY = "saferoute_cdo_evacuation_plan";
  const LEGACY_BAG_KEY = "saferoute_cdo_gobag";
  const $ = (id) => document.getElementById(id);

  // ---------- DOM helper ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === "text") el.textContent = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    kids.flat().forEach((k) => {
      if (k == null || k === false) return;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    });
    return el;
  }
  const isHttps = (u) => typeof u === "string" && /^https:\/\//.test(u);
  function extLink(label, url, cls) {
    return h("a", { href: isHttps(url) ? url : "#", class: cls, target: "_blank", rel: "noopener noreferrer", text: label });
  }
  function badge(status) {
    const map = {
      verified: ["badge-verified", "Verified"], unverified: ["badge-unverified", "Unverified"],
      general: ["badge-general", "General guidance"], community: ["badge-community", "Community report"],
      demo: ["badge-demo", "Demo data"]
    };
    const m = map[status] || map.unverified;
    return h("span", { class: "badge " + m[0], text: m[1] });
  }
  function stateBox(cls, text, ...extra) {
    return h("div", { class: "state " + cls, role: cls === "state-error" ? "alert" : null }, text, ...extra);
  }
  function setContent(el, ...nodes) { el.replaceChildren(...nodes.flat().filter(Boolean)); }

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast("Copied " + text); }
    catch (e) { toast("Could not copy. Select the number manually."); }
  }

  // ---------- Storage ----------
  let storageOk = true;
  function readRaw(key) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
    catch (e) { storageOk = false; return null; }
  }
  function loadState() {
    let raw = readRaw(STORAGE_KEY);
    if (!raw) {
      const migrated = S.migrateLegacy(readRaw(LEGACY_PLAN_KEY), readRaw(LEGACY_BAG_KEY));
      raw = S.defaultState();
      if (migrated.plan) raw.plan = migrated.plan;
      if (migrated.gobagChecked) raw.gobag.checked = migrated.gobagChecked;
    }
    return S.normalizeState(raw);
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
    catch (e) { storageOk = false; $("storage-banner").hidden = false; return false; }
  }
  const state = loadState();
  let checklists = { gobag: [], family: [] };

  // ---------- Navigation, connectivity ----------
  function initShell() {
    const btn = $("menu-toggle"), nav = $("site-nav");
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (e) => {
      if (e.target.closest("a")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
    });
    const sync = () => { $("offline-banner").hidden = navigator.onLine; };
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    sync();
    if (!storageOk) $("storage-banner").hidden = false;
  }

  async function fetchJson(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(path + " returned " + res.status);
    return res.json();
  }
  function retryBox(message, retry) {
    return stateBox("state-error", message + " ", h("button", { class: "text-button", type: "button", text: "Try again" }));
  }
  async function loadInto(el, path, render) {
    setContent(el, stateBox("state-loading", "Loading…"));
    try {
      render(await fetchJson(path));
    } catch (e) {
      const box = retryBox("Could not load this information" + (navigator.onLine ? "." : " (you are offline)."));
      box.querySelector("button").addEventListener("click", () => loadInto(el, path, render));
      setContent(el, box);
    }
  }

  // ---------- Emergency information center ----------
  function sourceLine(item, dateKey) {
    const date = item[dateKey] ? " · checked " + S.formatDate(item[dateKey]) : "";
    return h("p", { class: "meta" }, "Source: ", isHttps(item.sourceUrl) ? extLink(item.source, item.sourceUrl) : item.source, date);
  }

  function renderContacts(data) {
    const nodes = data.items.map((c) => {
      const actions = h("div", { class: "actions" });
      if (c.number) actions.append(h("a", { class: "btn " + (c.priority ? "btn-emergency" : "btn-secondary"), href: S.telHref(c.number), text: "Call " + c.number }));
      if (c.number) {
        const cp = h("button", { class: "btn btn-ghost", type: "button", text: "Copy number" });
        cp.addEventListener("click", () => copyText(c.number));
        actions.append(cp);
      }
      if (c.email) actions.append(h("a", { class: "btn btn-secondary", href: "mailto:" + c.email, text: "Email" }));
      return h("article", { class: "entry" + (c.priority ? " priority" : "") },
        badge(c.status),
        h("h4", { text: c.name }),
        c.number ? h("p", { class: "number", text: c.number }) : null,
        c.email ? h("p", { class: "number", style: "font-size:1rem", text: c.email }) : null,
        h("p", { text: c.agency + (c.description ? ". " + c.description : "") }),
        c.address ? h("p", { class: "meta", text: "Office: " + c.address }) : null,
        sourceLine(c, "lastChecked"),
        actions
      );
    });
    (data.links || []).forEach((l) => nodes.push(
      h("article", { class: "entry" }, badge(l.status), h("h4", { text: l.name }),
        h("p", {}, extLink("Open ↗", l.url)), h("p", { class: "meta", text: "Source: " + l.source + " · checked " + S.formatDate(l.lastChecked) }))
    ));
    nodes.push(h("p", { class: "fine", text: "Reconfirm numbers with the responsible office. This page is not a replacement for emergency dispatch. List reviewed " + S.formatDate(data.lastReviewed) + "." }));
    setContent($("contacts"), nodes);
  }

  function renderSources(data) {
    setContent($("sources"), data.items.map((s) => h("li", {}, extLink(s.name + " ↗", s.url), h("small", { text: s.purpose }))));
    setContent($("live-links"), data.items.filter((s) => s.live).map((s) => extLink(s.name + " ↗", s.url)));
  }

  function renderAdvisories(data) {
    // Never show an announcement without an https source, an issue date and a title.
    const valid = (data.items || []).filter((a) => a.title && isHttps(a.sourceUrl) && /^\d{4}-\d{2}-\d{2}/.test(a.issuedAt || ""));
    if (!valid.length) {
      setContent($("advisories"), stateBox("state-empty",
        "No advisories are published on this site. This does not mean there are none. SafeRoute PH does not receive live alerts. Check PAGASA, PHIVOLCS and CDRRMD directly for current warnings."));
      return;
    }
    setContent($("advisories"), valid.map((a) => h("article", { class: "entry" },
      badge(a.status === "verified" ? "verified" : "unverified"),
      h("h4", { text: a.title }),
      h("p", { text: a.body || "" }),
      h("p", { class: "meta" }, "Issued " + S.formatDate(a.issuedAt.slice(0, 10)) + " · Source: ", extLink(a.source || a.sourceUrl, a.sourceUrl)))));
  }

  // ---------- Preparedness ----------
  function updateReadiness() {
    const gb = checklists.gobag.concat(state.gobag.custom);
    const gbDone = gb.filter((i) => state.gobag.checked.includes(i.id)).length;
    const fmDone = checklists.family.filter((i) => state.family.checked.includes(i.id)).length;
    const set = (prefix, done, total) => {
      const pct = S.percent(done, total);
      $(prefix + "-count").textContent = done + " of " + total;
      $(prefix + "-fill").style.width = pct + "%";
      return pct;
    };
    const gbPct = set("gobag", gbDone, gb.length);
    const fmPct = set("family", fmDone, checklists.family.length);
    const overall = S.overallPreparedness({
      gobagDone: gbDone, gobagTotal: gb.length, familyDone: fmDone, familyTotal: checklists.family.length,
      planSaved: !!state.plan, contactCount: state.contacts.length
    });
    $("overall-pct").textContent = overall;
    $("overall-bar").style.setProperty("--p", overall);
    $("overall-bar").setAttribute("aria-valuenow", String(overall));
    $("r-gobag").textContent = gbPct + "%";
    $("r-family").textContent = fmPct + "%";
    $("r-plan").textContent = state.plan ? "Saved" : "Not saved";
    $("r-contacts").textContent = String(state.contacts.length);
  }

  function renderChecklist(kind) {
    const list = $(kind + "-list");
    const items = kind === "gobag" ? checklists.gobag.concat(state.gobag.custom) : checklists.family;
    const checked = state[kind].checked;
    setContent(list, items.map((item) => {
      const isCustom = kind === "gobag" && state.gobag.custom.some((c) => c.id === item.id);
      const cb = h("input", { type: "checkbox", checked: checked.includes(item.id) });
      cb.checked = checked.includes(item.id);
      cb.addEventListener("change", () => {
        const set = new Set(state[kind].checked);
        cb.checked ? set.add(item.id) : set.delete(item.id);
        state[kind].checked = [...set];
        save(); updateReadiness();
      });
      const li = h("li", {}, h("label", {}, cb, h("span", {}, h("strong", { text: item.label }), item.note ? h("small", { text: item.note }) : null)));
      if (isCustom) {
        const rm = h("button", { class: "remove", type: "button", "aria-label": "Remove " + item.label, text: "✕" });
        rm.addEventListener("click", () => {
          state.gobag.custom = state.gobag.custom.filter((c) => c.id !== item.id);
          state.gobag.checked = state.gobag.checked.filter((id) => id !== item.id);
          save(); renderChecklist("gobag"); updateReadiness();
        });
        li.append(rm);
      }
      return li;
    }));
  }

  function initChecklists(data) {
    checklists = data;
    renderChecklist("gobag"); renderChecklist("family"); updateReadiness();
  }

  function initChecklistControls() {
    $("gobag-add").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = S.validateCustomItem($("gobag-new").value, checklists.gobag.concat(state.gobag.custom));
      $("gobag-error").textContent = r.error || "";
      if (!r.ok) return;
      if (state.gobag.custom.length >= 50) { $("gobag-error").textContent = "You can add up to 50 custom items."; return; }
      state.gobag.custom.push({ id: "custom-" + Date.now().toString(36), label: r.value });
      $("gobag-new").value = "";
      save(); renderChecklist("gobag"); updateReadiness();
    });
    ["gobag", "family"].forEach((kind) => $(kind + "-reset").addEventListener("click", () => {
      if (!confirm("Reset all items in this checklist?")) return;
      state[kind].checked = [];
      save(); renderChecklist(kind); updateReadiness();
    }));
  }

  // ----- household plan -----
  function renderPlanSummary() {
    const box = $("plan-saved");
    if (!state.plan) {
      setContent(box, stateBox("state-empty", "No saved plan yet. Fill in the form and save it on this device."));
      return;
    }
    const p = state.plan;
    const del = h("button", { class: "text-button danger", type: "button", text: "Delete saved plan" });
    del.addEventListener("click", () => {
      if (!confirm("Delete your saved plan from this browser?")) return;
      state.plan = null; save();
      ["household", "barangay", "meeting", "evac", "contact"].forEach((k) => { $("plan-" + k).value = ""; });
      $("plan-confirmed").checked = false;
      renderPlanSummary(); updateReadiness();
    });
    setContent(box,
      h("strong", { text: p.household || "Household plan" }),
      h("p", { class: "meta", text: p.updatedAt ? "Saved " + new Date(p.updatedAt).toLocaleString("en-PH") : "" }),
      p.confirmed
        ? h("p", {}, badge("verified"), "You marked this plan as confirmed with your barangay or CDRRMD.")
        : h("p", { class: "state state-warn", text: "Not yet confirmed with your barangay or CDRRMD. Do not assume your meeting point or evacuation site is official." }),
      del);
  }

  function readPlanForm() {
    return {
      household: $("plan-household").value, barangay: $("plan-barangay").value,
      meetingPoint: $("plan-meeting").value, evacSite: $("plan-evac").value,
      contact: $("plan-contact").value, confirmed: $("plan-confirmed").checked
    };
  }

  function initPlan() {
    if (state.plan) {
      $("plan-household").value = state.plan.household; $("plan-barangay").value = state.plan.barangay;
      $("plan-meeting").value = state.plan.meetingPoint; $("plan-evac").value = state.plan.evacSite || "";
      $("plan-contact").value = state.plan.contact; $("plan-confirmed").checked = !!state.plan.confirmed;
    }
    $("plan-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = S.validatePlan(readPlanForm());
      $("plan-error").textContent = r.errors.form || "";
      $("plan-contact-error").textContent = r.errors.contact || "";
      if (!r.ok) return;
      state.plan = Object.assign({}, r.value, { updatedAt: new Date().toISOString() });
      state.area = r.value.barangay;
      if (!save()) { $("plan-error").textContent = "Could not save. Your browser is blocking storage."; return; }
      renderPlanSummary(); updateReadiness(); toast("Plan saved on this device");
    });
    $("plan-print").addEventListener("click", () => {
      const r = S.validatePlan(readPlanForm());
      if (!r.ok) { $("plan-error").textContent = r.errors.form || r.errors.contact; return; }
      const v = r.value;
      const area = h("div", { id: "print-area" },
        h("h1", { text: "Household evacuation plan" }),
        h("p", { text: v.household }),
        h("p", { text: "Barangay: " + (v.barangay || "—") }),
        h("p", { text: "Family meeting point: " + (v.meetingPoint || "—") }),
        h("p", { text: "Evacuation site (from barangay/CDRRMD): " + (v.evacSite || "not confirmed") }),
        h("p", { text: "Family contact: " + (v.contact || "—") }),
        h("p", { text: "Confirmed with barangay or CDRRMD: " + (v.confirmed ? "Yes" : "No") }),
        h("h2", { text: "Emergency: call 911" }),
        h("p", { text: "Printed from SafeRoute PH, an independent project. Reconfirm all details with local authorities." }));
      document.body.append(area);
      document.body.classList.add("printing");
      const cleanup = () => { document.body.classList.remove("printing"); area.remove(); window.removeEventListener("afterprint", cleanup); };
      window.addEventListener("afterprint", cleanup);
      window.print();
    });
    renderPlanSummary();
  }

  // ----- personal contacts -----
  function renderPersonalContacts() {
    $("pc-empty").hidden = state.contacts.length > 0;
    setContent($("pc-list"), state.contacts.map((c) => {
      const rm = h("button", { class: "text-button danger", type: "button", text: "Remove", "aria-label": "Remove " + c.name });
      rm.addEventListener("click", () => {
        state.contacts = state.contacts.filter((x) => x.id !== c.id);
        save(); renderPersonalContacts(); updateReadiness();
      });
      return h("li", { class: "entry" },
        h("h4", { text: c.name + (c.relationship ? " (" + c.relationship + ")" : "") }),
        h("div", { class: "actions" }, h("a", { class: "btn btn-secondary", href: S.telHref(c.phone), text: "Call " + c.phone }), rm));
    }));
  }
  function initPersonalContacts() {
    $("pc-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = S.validateContact({ name: $("pc-name").value, relationship: $("pc-rel").value, phone: $("pc-phone").value });
      $("pc-error").textContent = r.errors.name || r.errors.phone || "";
      if (!r.ok) return;
      if (state.contacts.length >= 30) { $("pc-error").textContent = "You can save up to 30 contacts."; return; }
      state.contacts.push(Object.assign({ id: "c" + Date.now().toString(36) }, r.value));
      $("pc-form").reset();
      save(); renderPersonalContacts(); updateReadiness(); toast("Contact added");
    });
    renderPersonalContacts();
  }

  // ---------- Guides ----------
  function renderGuides(data) {
    const tabs = $("guide-tabs"), panel = $("guide-panel");
    const buttons = [];
    function show(i) {
      buttons.forEach((b, j) => { b.setAttribute("aria-selected", String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      const g = data.hazards[i];
      panel.setAttribute("aria-labelledby", "tab-" + g.id);
      const col = (title, items) => h("section", { class: "guide-col" }, h("h4", { text: title }), h("ul", {}, items.map((t) => h("li", { text: t }))));
      setContent(panel,
        h("div", { class: "mt" }, badge("general"), h("strong", { text: g.name }), h("span", { class: "fine", text: " · reviewed " + S.formatDate(data.reviewed) })),
        h("p", { text: g.summary }),
        h("div", { class: "guide-cols" }, col("Before", g.before), col("During", g.during), col("After", g.after)),
        h("p", {}, "Official information: ", g.links.map((l, k) => [k ? " · " : "", extLink(l.label + " ↗", l.url)])),
        h("p", { class: "fine", text: data.disclaimer }));
    }
    data.hazards.forEach((g, i) => {
      const b = h("button", { class: "tab", role: "tab", id: "tab-" + g.id, type: "button", text: g.name });
      b.addEventListener("click", () => show(i));
      b.addEventListener("keydown", (e) => {
        const n = data.hazards.length;
        const next = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : null;
        if (next == null) return;
        e.preventDefault(); show(next); buttons[next].focus();
      });
      buttons.push(b);
    });
    setContent(tabs, buttons);
    show(0);
  }

  // ---------- Map ----------
  let map = null, layer = null, pickMarker = null, facilities = [], facilitiesLoaded = false, tileErrors = 0;

  function mapStatus(text, cls) {
    const el = $("map-status");
    el.textContent = text || "";
    el.className = "state" + (cls ? " " + cls : "");
  }

  function mapFallback(reason) {
    $("map").hidden = true;
    const f = $("map-fallback");
    f.hidden = false;
    setContent(f, reason + " You can still open the area in an external map: ",
      extLink("OpenStreetMap ↗", "https://www.openstreetmap.org/#map=12/8.481/124.647"), " · ",
      extLink("Google Maps ↗", "https://www.google.com/maps/search/?api=1&query=Cagayan+de+Oro+City"));
  }

  function facilityEntry(f) {
    const links = S.directionsLinks(f.lat, f.lng);
    const stale = f.status === "verified" && S.isStale(f.lastVerified);
    return h("article", { class: "entry" },
      badge(f.status),
      h("h4", { text: f.name }),
      h("p", { text: [f.type && f.type.replace(/_/g, " "), f.barangay && "Brgy. " + f.barangay, f.capacity && "Capacity: " + f.capacity, f.operationalStatus && "Status: " + f.operationalStatus].filter(Boolean).join(" · ") }),
      f.notes ? h("p", { text: f.notes }) : null,
      f.status === "verified"
        ? h("p", { class: "meta" }, "Source: ", extLink(f.source, f.sourceUrl), " · verified " + S.formatDate(f.lastVerified) + (stale ? " (verification may be outdated, reconfirm)" : ""))
        : h("p", { class: "meta", text: f.status === "demo" ? "Sample data. Not a real facility." : "Location data is not verified. Do not treat as an official evacuation site." }),
      links ? h("div", { class: "actions" }, extLink("Directions (Google Maps) ↗", links.google, "btn btn-secondary"), extLink("Directions (OpenStreetMap) ↗", links.osm, "btn btn-secondary")) : h("p", { class: "meta", text: "No coordinates available." }));
  }

  function renderFacilities() {
    if (!facilitiesLoaded) return;
    const showAll = $("show-unverified").checked;
    const visible = S.visibleFacilities(facilities, { showUnverified: showAll });
    if (layer) layer.clearLayers();
    visible.forEach((f) => {
      if (!layer || !S.isInBounds(f.lat, f.lng)) return;
      L.marker([f.lat, f.lng], { title: f.name + " (" + f.status + ")" }).addTo(layer).bindPopup(facilityEntry(f));
    });
    if (!visible.length) {
      setContent($("facility-list"), stateBox("state-empty",
        "No verified evacuation centers or emergency facilities are available on this site yet. SafeRoute PH does not guess them. Ask your barangay or CDRRMD for your designated evacuation site."));
      mapStatus("");
    } else {
      setContent($("facility-list"), visible.map(facilityEntry));
      mapStatus(visible.length + " location" + (visible.length === 1 ? "" : "s") + " shown.");
    }
  }

  async function loadFacilities() {
    try {
      const data = await fetchJson("data/facilities.json");
      const { clean, rejected } = S.sanitizeFacilities(data.items);
      rejected.forEach((r) => console.warn("Facility record problem:", r.id, r.errors));
      facilities = clean; facilitiesLoaded = true;
      renderFacilities();
    } catch (e) {
      setContent($("facility-list"), stateBox("state-error", "Could not load facility data" + (navigator.onLine ? "." : " (you are offline).") + " Contact your barangay or CDRRMD for evacuation information."));
    }
  }

  function placePin(lat, lng, label) {
    if (!map) return;
    if (pickMarker) map.removeLayer(pickMarker);
    const link = "https://www.openstreetmap.org/?mlat=" + lat.toFixed(5) + "&mlon=" + lng.toFixed(5) + "#map=17/" + lat.toFixed(5) + "/" + lng.toFixed(5);
    const pop = h("div", {}, h("strong", { text: label }), h("br"), "Not saved or sent anywhere. Not an evacuation site.", h("br"), extLink("Open in OpenStreetMap ↗", link));
    pickMarker = L.marker([lat, lng]).addTo(map).bindPopup(pop).openPopup();
  }

  async function searchPlaces(query) {
    const resultsEl = $("search-results");
    const q = S.cleanText(query, 100);
    if (q.length < 2) { mapStatus("Type at least 2 characters to search.", "state-warn"); return; }
    if (!navigator.onLine) { mapStatus("You are offline. Search needs internet.", "state-warn"); return; }
    mapStatus("Searching…", "state-loading");
    const items = [];
    const ql = q.toLowerCase();
    facilities.filter((f) => S.isInBounds(f.lat, f.lng) && (f.status === "verified" || $("show-unverified").checked) &&
      (f.name + " " + (f.barangay || "")).toLowerCase().includes(ql))
      .forEach((f) => items.push({ label: f.name + " (" + f.status + " facility)", lat: f.lat, lng: f.lng }));
    try {
      const b = S.CDO_BOUNDS;
      const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=ph&bounded=1&viewbox=" +
        [b.west, b.north, b.east, b.south].join(",") + "&q=" + encodeURIComponent(q + ", Cagayan de Oro");
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      clearTimeout(timer);
      if (!res.ok) throw new Error("status " + res.status);
      (await res.json()).forEach((r) => {
        const lat = parseFloat(r.lat), lng = parseFloat(r.lon);
        if (S.isInBounds(lat, lng)) items.push({ label: S.cleanText(r.display_name, 140), lat, lng });
      });
    } catch (e) {
      if (!items.length) { mapStatus("Search is unavailable right now. You can click the map to choose an area instead.", "state-error"); resultsEl.hidden = true; return; }
    }
    if (!items.length) { mapStatus("No places found in Cagayan de Oro for that search.", "state-warn"); resultsEl.hidden = true; return; }
    mapStatus("Select a result:");
    setContent(resultsEl, items.map((it) => {
      const btn = h("button", { type: "button", text: it.label });
      btn.addEventListener("click", () => {
        resultsEl.hidden = true; mapStatus("");
        if (map) { map.setView([it.lat, it.lng], 16); placePin(it.lat, it.lng, it.label); }
        else mapStatus("Map unavailable. Use the external map links above.", "state-warn");
      });
      return h("li", {}, btn);
    }));
    resultsEl.hidden = false;
  }

  function locateUser() {
    const btn = $("locate-button");
    if (!navigator.geolocation) { mapStatus("Your browser does not support location. Search or click the map instead.", "state-warn"); return; }
    btn.disabled = true;
    mapStatus("Asking your browser for permission. Your location stays on your device.", "state-loading");
    navigator.geolocation.getCurrentPosition((pos) => {
      btn.disabled = false;
      const { latitude: lat, longitude: lng } = pos.coords;
      if (!S.isInBounds(lat, lng)) { mapStatus("Your location appears to be outside Cagayan de Oro, the current coverage area. Search or click the map to choose an area.", "state-warn"); return; }
      mapStatus("Showing your approximate location on the map. It was not saved or sent.");
      if (map) { map.setView([lat, lng], 15); placePin(lat, lng, "Your location"); }
    }, (err) => {
      btn.disabled = false;
      const msg = err.code === 1 ? "Location permission was denied. That is fine. Search a place or click the map to choose your area."
        : err.code === 3 ? "Location timed out. Try again, or search a place instead."
        : "Your location is unavailable. Search a place or click the map instead.";
      mapStatus(msg, "state-warn");
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  function initMap() {
    $("show-unverified").addEventListener("change", renderFacilities);
    $("search-form").addEventListener("submit", (e) => { e.preventDefault(); searchPlaces($("search-input").value); });
    $("locate-button").addEventListener("click", locateUser);
    $("reset-view").addEventListener("click", () => { if (map) map.setView(S.CDO_CENTER, 12); $("search-results").hidden = true; });

    if (typeof L === "undefined") {
      mapFallback("The map library could not load (check your connection).");
    } else {
      try {
        map = L.map("map", { maxBounds: [[S.CDO_BOUNDS.south - .3, S.CDO_BOUNDS.west - .3], [S.CDO_BOUNDS.north + .3, S.CDO_BOUNDS.east + .3]] }).setView(S.CDO_CENTER, 12);
        const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        tiles.on("tileerror", () => {
          if (++tileErrors === 3) mapStatus("Some map tiles could not load. Check your connection. Facility details below still work.", "state-warn");
        });
        layer = L.layerGroup().addTo(map);
        // The map sits in an animated card; recalculate its size once layout settles so no area stays gray.
        const fit = () => map && map.invalidateSize();
        window.addEventListener("load", () => setTimeout(fit, 300));
        window.addEventListener("resize", fit);
        if ("ResizeObserver" in window) new ResizeObserver(fit).observe($("map"));
        map.on("click", (e) => placePin(e.latlng.lat, e.latlng.lng, "Selected point"));
      } catch (e) {
        map = null;
        mapFallback("The map could not start.");
      }
    }
    loadFacilities();
  }

  // ---------- Scroll reveal (disabled for reduced motion) ----------
  function initReveal() {
    const items = document.querySelectorAll(".section-head, .card, .notice, .entry, .guide-col");
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("reveal-on");
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    const watch = (root) => root.querySelectorAll(".entry, .guide-col").forEach((n) => { if (!n.dataset.rv) { n.dataset.rv = 1; io.observe(n); } });
    items.forEach((n) => { n.dataset.rv = 1; io.observe(n); });
    // Dynamic content (contacts, facilities, guides) is added later.
    new MutationObserver(() => watch(document)).observe(document.getElementById("main"), { childList: true, subtree: true });
  }

  // ---------- Nav highlight + back-to-top ----------
  function initScrollUi() {
    const top = $("to-top");
    const onScroll = () => top.classList.toggle("show", window.scrollY > 700);
    window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
    if (!("IntersectionObserver" in window)) return;
    const links = [...document.querySelectorAll(".site-nav a")];
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((l) => l.toggleAttribute("aria-current", l.getAttribute("href") === "#" + en.target.id));
    }), { rootMargin: "-30% 0px -60% 0px" });
    links.forEach((l) => { const sec = document.querySelector(l.getAttribute("href")); if (sec) io.observe(sec); });
  }

  // ---------- Boot ----------
  function init() {
    initShell();
    initChecklistControls();
    initPlan();
    initPersonalContacts();
    updateReadiness();
    initMap();
    initReveal();
    initScrollUi();
    loadInto($("contacts"), "data/contacts.json", renderContacts);
    loadInto($("advisories"), "data/advisories.json", renderAdvisories);
    loadInto($("sources"), "data/sources.json", renderSources);
    loadInto($("guide-panel"), "data/guides.json", renderGuides);
    fetchJson("data/checklists.json").then(initChecklists).catch(() => {
      ["gobag-list", "family-list"].forEach((id) => setContent($(id), stateBox("state-error", "Could not load the checklist" + (navigator.onLine ? "." : " (you are offline)."))));
    });
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

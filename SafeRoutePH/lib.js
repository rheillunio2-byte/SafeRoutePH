"use strict";

// Pure helpers (no DOM). Loaded in the browser as window.SRLib and by Node tests via require().
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SRLib = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // Rough bounding box around Cagayan de Oro City (pilot coverage area).
  const CDO_BOUNDS = { south: 8.15, north: 8.65, west: 124.35, east: 124.95 };
  const CDO_CENTER = [8.481, 124.647];
  const STALE_DAYS = 180;

  const LEGACY_GOBAG = {
    "Water": "water", "Food": "food", "First aid": "first-aid", "Medicine": "medicine",
    "Flashlight": "flashlight", "Power bank": "power-bank", "Documents": "documents",
    "Clothes": "clothes", "Hygiene": "hygiene", "Whistle": "whistle", "Cash": "cash", "Masks": "masks"
  };

  function escapeHTML(value) {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return String(value).replace(/[&<>"']/g, (c) => map[c]);
  }

  // Strip control characters, collapse whitespace, trim, and cap length.
  function cleanText(value, max) {
    return String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max || 200);
  }

  // Returns a cleaned phone string, or null if it does not look like a phone number.
  function normalizePhone(value) {
    const text = cleanText(value, 30);
    if (!/^\+?[\d\s().-]+$/.test(text)) return null;
    const digits = text.replace(/\D/g, "");
    if (digits.length < 3 || digits.length > 15) return null;
    return text;
  }

  function telHref(number) {
    const text = cleanText(number, 30);
    const plus = text.startsWith("+") ? "+" : "";
    return "tel:" + plus + text.replace(/\D/g, "");
  }

  function validatePlan(input) {
    input = input || {};
    const value = {
      household: cleanText(input.household, 80),
      barangay: cleanText(input.barangay, 80),
      meetingPoint: cleanText(input.meetingPoint, 120),
      evacSite: cleanText(input.evacSite, 120),
      contact: cleanText(input.contact, 30),
      confirmed: input.confirmed === true
    };
    const errors = {};
    if (!value.household && !value.barangay && !value.meetingPoint && !value.evacSite && !value.contact) {
      errors.form = "Enter at least one detail before saving.";
    }
    if (value.contact && !normalizePhone(value.contact)) {
      errors.contact = "Enter a valid phone number (digits, spaces, + ( ) - only).";
    }
    return { ok: Object.keys(errors).length === 0, errors, value };
  }

  function validateContact(input) {
    input = input || {};
    const value = {
      name: cleanText(input.name, 60),
      relationship: cleanText(input.relationship, 40),
      phone: cleanText(input.phone, 30)
    };
    const errors = {};
    if (!value.name) errors.name = "Enter a name.";
    if (!normalizePhone(value.phone)) errors.phone = "Enter a valid phone number.";
    return { ok: Object.keys(errors).length === 0, errors, value };
  }

  function validateCustomItem(label, existing) {
    const value = cleanText(label, 60);
    if (!value) return { ok: false, error: "Enter an item name.", value };
    if ((existing || []).some((i) => i.label.toLowerCase() === value.toLowerCase())) {
      return { ok: false, error: "That item is already in your list.", value };
    }
    return { ok: true, error: null, value };
  }

  function percent(done, total) {
    return total > 0 ? Math.round((done / total) * 100) : 0;
  }

  // Average of four readiness components, each 0..100.
  function overallPreparedness(s) {
    const parts = [
      percent(s.gobagDone, s.gobagTotal),
      percent(s.familyDone, s.familyTotal),
      s.planSaved ? 100 : 0,
      Math.min(s.contactCount || 0, 2) * 50
    ];
    return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  }

  function isInBounds(lat, lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) &&
      lat >= CDO_BOUNDS.south && lat <= CDO_BOUNDS.north &&
      lng >= CDO_BOUNDS.west && lng <= CDO_BOUNDS.east;
  }

  const FACILITY_STATUSES = ["verified", "unverified", "demo"];

  // A "verified" facility must have an official source, an https source URL, a verification date, and coordinates in coverage.
  function validateFacility(f) {
    const errors = [];
    if (!f || typeof f !== "object") return { ok: false, errors: ["Not an object."] };
    if (!f.id) errors.push("Missing id.");
    if (!f.name) errors.push("Missing name.");
    if (!FACILITY_STATUSES.includes(f.status)) errors.push("Status must be verified, unverified or demo.");
    const hasCoords = f.lat != null || f.lng != null;
    if (hasCoords && !isInBounds(f.lat, f.lng)) errors.push("Coordinates missing or outside Cagayan de Oro coverage.");
    if (f.status === "verified") {
      if (!hasCoords) errors.push("Verified facilities need coordinates.");
      if (!f.source) errors.push("Verified facilities need a source.");
      if (!/^https:\/\//.test(f.sourceUrl || "")) errors.push("Verified facilities need an https sourceUrl.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.lastVerified || "")) errors.push("Verified facilities need lastVerified (YYYY-MM-DD).");
    }
    return { ok: errors.length === 0, errors };
  }

  // Invalid "verified" records are never shown as verified. They are downgraded to unverified.
  function sanitizeFacilities(items) {
    const clean = [];
    const rejected = [];
    (items || []).forEach((f) => {
      const result = validateFacility(f);
      if (result.ok) { clean.push(f); return; }
      if (f && f.status === "verified" && f.id && f.name) {
        const downgraded = Object.assign({}, f, { status: "unverified" });
        if (!isInBounds(downgraded.lat, downgraded.lng)) { downgraded.lat = null; downgraded.lng = null; }
        clean.push(downgraded);
      }
      rejected.push({ id: f && f.id, errors: result.errors });
    });
    return { clean, rejected };
  }

  function visibleFacilities(items, opts) {
    const showAll = !!(opts && opts.showUnverified);
    return (items || []).filter((f) => f.status === "verified" || showAll);
  }

  function daysBetween(isoDate, now) {
    const t = Date.parse(isoDate + "T00:00:00Z");
    if (Number.isNaN(t)) return Infinity;
    return Math.floor(((now || new Date()).getTime() - t) / 86400000);
  }

  function isStale(isoDate, now) {
    return daysBetween(isoDate, now) > STALE_DAYS;
  }

  function formatDate(isoDate) {
    const d = new Date(isoDate + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) return "unknown date";
    return d.toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }

  function directionsLinks(lat, lng) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const dest = lat.toFixed(6) + "," + lng.toFixed(6);
    return {
      google: "https://www.google.com/maps/dir/?api=1&destination=" + dest,
      osm: "https://www.openstreetmap.org/directions?to=" + encodeURIComponent(dest)
    };
  }

  // Build a v2 state object from the legacy v1 localStorage values.
  function migrateLegacy(oldPlan, oldBag) {
    const state = {};
    if (oldPlan && typeof oldPlan === "object") {
      const r = validatePlan({
        household: oldPlan.household, barangay: oldPlan.barangay,
        meetingPoint: oldPlan.meetingPoint, contact: oldPlan.contact
      });
      if (r.ok) state.plan = Object.assign({}, r.value, { updatedAt: new Date().toISOString() });
    }
    if (Array.isArray(oldBag)) {
      state.gobagChecked = oldBag.map((v) => LEGACY_GOBAG[v]).filter(Boolean);
    }
    return state;
  }

  function defaultState() {
    return { v: 2, gobag: { checked: [], custom: [] }, family: { checked: [] }, plan: null, contacts: [], area: "" };
  }

  // Merge untrusted stored data into a well-formed state object.
  function normalizeState(raw) {
    const s = defaultState();
    if (!raw || typeof raw !== "object") return s;
    const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, 200) : []);
    if (raw.gobag) {
      s.gobag.checked = strs(raw.gobag.checked);
      if (Array.isArray(raw.gobag.custom)) {
        s.gobag.custom = raw.gobag.custom
          .filter((i) => i && typeof i.id === "string" && typeof i.label === "string")
          .slice(0, 50)
          .map((i) => ({ id: cleanText(i.id, 40), label: cleanText(i.label, 60) }))
          .filter((i) => i.id && i.label);
      }
    }
    if (raw.family) s.family.checked = strs(raw.family.checked);
    if (raw.plan && typeof raw.plan === "object") {
      const r = validatePlan(raw.plan);
      if (r.ok) s.plan = Object.assign({}, r.value, { updatedAt: typeof raw.plan.updatedAt === "string" ? raw.plan.updatedAt : "" });
    }
    if (Array.isArray(raw.contacts)) {
      s.contacts = raw.contacts.slice(0, 30).map((c) => {
        const r = validateContact(c);
        return r.ok ? Object.assign({ id: cleanText(c.id, 40) || String(Math.random()).slice(2) }, r.value) : null;
      }).filter(Boolean);
    }
    s.area = cleanText(raw.area, 80);
    return s;
  }

  return {
    CDO_BOUNDS, CDO_CENTER, STALE_DAYS, LEGACY_GOBAG,
    escapeHTML, cleanText, normalizePhone, telHref,
    validatePlan, validateContact, validateCustomItem,
    percent, overallPreparedness, isInBounds,
    validateFacility, sanitizeFacilities, visibleFacilities,
    daysBetween, isStale, formatDate, directionsLinks,
    migrateLegacy, defaultState, normalizeState
  };
});

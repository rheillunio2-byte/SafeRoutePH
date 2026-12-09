const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../SafeRoutePH/lib.js");
const data = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "../SafeRoutePH/data", n), "utf8"));

test("escapeHTML escapes markup", () => {
  assert.strictEqual(S.escapeHTML('<img src=x onerror="a()">'), "&lt;img src=x onerror=&quot;a()&quot;&gt;");
});
test("normalizePhone accepts phone formats and rejects junk", () => {
  assert.ok(S.normalizePhone("0917 770 5044"));
  assert.ok(S.normalizePhone("+63 (88) 853-9393"));
  assert.ok(S.normalizePhone("911"));
  assert.strictEqual(S.normalizePhone("call me"), null);
  assert.strictEqual(S.normalizePhone("<script>"), null);
  assert.strictEqual(S.normalizePhone("1234567890123456"), null);
});
test("telHref keeps leading plus only", () => {
  assert.strictEqual(S.telHref("+63 917 770 5044"), "tel:+639177705044");
  assert.strictEqual(S.telHref("(088) 853-9393"), "tel:0888539393");
});
test("validatePlan requires something and a valid phone", () => {
  assert.strictEqual(S.validatePlan({}).ok, false);
  assert.strictEqual(S.validatePlan({ household: "A", contact: "abc" }).ok, false);
  const r = S.validatePlan({ household: "  Home\u0000  plan ", contact: "0917 000 0000" });
  assert.ok(r.ok);
  assert.strictEqual(r.value.household, "Home plan");
  assert.strictEqual(S.validatePlan({ household: "x".repeat(500) }).value.household.length, 80);
});
test("validateContact and custom items", () => {
  assert.strictEqual(S.validateContact({ name: "", phone: "123" }).ok, false);
  assert.ok(S.validateContact({ name: "Ana", phone: "09171234567" }).ok);
  assert.strictEqual(S.validateCustomItem("water", [{ label: "Water" }]).ok, false);
  assert.ok(S.validateCustomItem("Rope", []).ok);
});
test("overallPreparedness", () => {
  assert.strictEqual(S.overallPreparedness({ gobagDone: 0, gobagTotal: 10, familyDone: 0, familyTotal: 10, planSaved: false, contactCount: 0 }), 0);
  assert.strictEqual(S.overallPreparedness({ gobagDone: 10, gobagTotal: 10, familyDone: 10, familyTotal: 10, planSaved: true, contactCount: 5 }), 100);
});
test("facility validation: verified needs source, date and coordinates in CDO", () => {
  const ok = { id: "a", name: "Gym", status: "verified", lat: 8.48, lng: 124.65, source: "CDRRMD", sourceUrl: "https://example.gov.ph/x", lastVerified: "2026-01-01" };
  assert.ok(S.validateFacility(ok).ok);
  assert.strictEqual(S.validateFacility({ ...ok, source: "" }).ok, false);
  assert.strictEqual(S.validateFacility({ ...ok, lastVerified: "yesterday" }).ok, false);
  assert.strictEqual(S.validateFacility({ ...ok, sourceUrl: "http://x" }).ok, false);
  assert.strictEqual(S.validateFacility({ ...ok, lat: 14.6, lng: 121 }).ok, false);
});
test("invalid verified facilities are downgraded, never shown as verified", () => {
  const bad = { id: "b", name: "Hall", status: "verified", lat: 8.48, lng: 124.65 };
  const { clean, rejected } = S.sanitizeFacilities([bad]);
  assert.strictEqual(clean[0].status, "unverified");
  assert.strictEqual(rejected.length, 1);
  assert.strictEqual(S.visibleFacilities(clean, { showUnverified: false }).length, 0);
  assert.strictEqual(S.visibleFacilities(clean, { showUnverified: true }).length, 1);
});
test("directionsLinks", () => {
  assert.match(S.directionsLinks(8.48, 124.65).google, /destination=8\.480000,124\.650000/);
  assert.strictEqual(S.directionsLinks(NaN, 1), null);
});
test("staleness", () => {
  assert.ok(S.isStale("2020-01-01", new Date("2026-12-09")));
  assert.ok(!S.isStale("2026-12-01", new Date("2026-12-09")));
});
test("legacy migration and state normalization drop bad data", () => {
  const m = S.migrateLegacy({ household: "H", contact: "09171234567" }, ["Water", "Bogus"]);
  assert.strictEqual(m.plan.household, "H");
  assert.deepStrictEqual(m.gobagChecked, ["water"]);
  const s = S.normalizeState({ gobag: { checked: ["a", 5], custom: [{ id: 1, label: "x" }] }, contacts: [{ name: "", phone: "x" }], plan: "oops" });
  assert.deepStrictEqual(s.gobag.checked, ["a"]);
  assert.strictEqual(s.gobag.custom.length, 0);
  assert.strictEqual(s.contacts.length, 0);
  assert.strictEqual(s.plan, null);
});

// Data integrity: nothing unsourced may ship as verified.
test("contacts data: verified entries have https source and date", () => {
  data("contacts.json").items.forEach((c) => {
    assert.ok(["verified", "unverified"].includes(c.status), c.id);
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(c.lastChecked), c.id);
    if (c.status === "verified") assert.ok(/^https:\/\//.test(c.sourceUrl), c.id);
  });
});
test("facilities data: every record passes validation", () => {
  data("facilities.json").items.forEach((f) => assert.ok(S.validateFacility(f).ok, f.id));
});
test("advisories data: every item has source URL and date", () => {
  data("advisories.json").items.forEach((a) => {
    assert.ok(/^https:\/\//.test(a.sourceUrl), a.title);
    assert.ok(/^\d{4}-\d{2}-\d{2}/.test(a.issuedAt), a.title);
  });
});
test("guides and checklists are complete", () => {
  data("guides.json").hazards.forEach((g) => ["before", "during", "after"].forEach((k) => assert.ok(g[k].length > 0, g.id + k)));
  const c = data("checklists.json");
  assert.strictEqual(new Set(c.gobag.map((i) => i.id)).size, c.gobag.length);
  Object.values(S.LEGACY_GOBAG).forEach((id) => assert.ok(c.gobag.some((i) => i.id === id), id));
});

import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "http://127.0.0.1:4193", apiHost = "hotel-register.synthetic.invalid";
const server = await createServer({ root: process.cwd(), server: { host: "127.0.0.1", port: 4193, strictPort: true },
  define: { "import.meta.env.VITE_API_BASE": JSON.stringify(`https://${apiHost}`) } });
const stamp = "2026-11-30T16:00:00.000Z", categoryKey = "10000000-0000-4000-8000-000000000001", roomKey = "10000000-0000-4000-8000-000000000002";
const hotel = { id: "hotel-synthetic", organization: { id: "org-hotel", name: "Brisa del Mar · Cuenta de prueba", slug: "hotel-synthetic" },
  profile: { name: "Hotel Brisa del Mar", address1: "Calle de prueba 12", city: "San Juan", region: "PR", country: "Puerto Rico", postalCode: "00901",
    timezone: "America/Puerto_Rico", checkInTime: "15:00", checkOutTime: "11:00", ownerName: "Persona de prueba", ownerEmail: "owner@example.invalid" },
  categories: [{ key: categoryKey, name: "Doble estándar", capacity: 2 }], rooms: [{ key: roomKey, label: "101", categoryKey, floor: "1" }],
  status: "PENDING_CONNECTIONS", version: 3, createdAt: stamp, updatedAt: stamp, validationIssues: [], activity: [] };
const scope = { organizationId: hotel.organization.id, hotelId: hotel.id };
const brand = { kind: "PIN_GO_STANDARD", displayName: "Pin&Go", logoUrl: null, faviconUrl: null, primaryColor: null, onPrimaryColor: null, organizationSlug: null, version: null, poweredByPinGo: true };
const actor = { kind: "GUEST", reference: "synthetic-guest-session" };
const expectedStay = { arrival: { localDate: "2026-11-30", basis: "SCHEDULED" }, departure: { localDate: "2026-12-02", basis: "SCHEDULED" }, timezone: hotel.profile.timezone, occupantCount: 2 };
let role = "PLATFORM_ADMIN", ownerDenied = false, structureWrites = 0;
const associations = [], configurations = [], revisions = [], exports = [], errors = [], escapedRequests = [];
const records = [1, 2].map(version => ({ templateVersion: "PR_GUEST_REGISTER_V1", jurisdictionCode: "US-PR", scope: { ...scope, reservationId: "reservation-one" },
  version, recordedAt: stamp, actor, stay: structuredClone(expectedStay), correctionReason: version === 2 ? "Dirección corregida a solicitud de la persona." : null,
  guests: [{ fullName: "María Ejemplo", residentialAddress: version === 1 ? "Dirección histórica de prueba\nSan Juan, Puerto Rico" : "Avenida de prueba 42\nSan Juan, Puerto Rico 00901" },
    { fullName: "Luis Ejemplo", residentialAddress: "Calle de prueba 8\nPonce, Puerto Rico 00730" }], fingerprint: String(version).repeat(64) }));
let rows = [{ id: "stay-one", reservationId: "reservation-one", reservationReference: "PG-2026-000123", guestName: "María Ejemplo", roomKey, roomLabel: "101", hotelName: hotel.profile.name,
  timezone: hotel.profile.timezone, jurisdictionCode: "US-PR", isEnabled: true, configVersion: 1, documentVersion: 2, currentStay: structuredClone(expectedStay), sourceIssue: null, needsUpdate: false, state: "COMPLETE", createdAt: stamp, updatedAt: stamp }];
function result(row, version) {
  const history = row.id === "stay-one" ? records : [], selectedVersion = version ?? (row.documentVersion || null);
  return { ok: true, ...scope, item: { ...row, selectedVersion, snapshot: history.find(item => item.version === selectedVersion) ?? null,
    history: history.map(({ version, recordedAt, actor, correctionReason }) => ({ version, recordedAt, actor, correctionReason })), canRevise: true, canConfirmDates: true } };
}
function commercial(admin) {
  return { hotel: { id: hotel.id, name: hotel.profile.name, organizationId: hotel.organization.id }, ...(admin ? { draftOffer: null, history: [] } : {}),
    currentOffer: null, acceptedOffer: null, contract: null, capabilities: { canCreateDraft: admin, canEditDraft: false, canPublish: false, canWithdraw: false,
      canAccept: false, canCheckout: false, canPortal: false, canReconcile: false, billingEnabled: false, automaticTaxReady: false, amendmentsSupported: false, blockReason: null } };
}
function hotelSummary() { return { id: hotel.id, name: hotel.profile.name, organization: hotel.organization, status: hotel.status, version: hotel.version, categoryCount: 1, roomCount: 1, updatedAt: stamp }; }
let browser, page;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, timezoneId: "America/Puerto_Rico" });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === "127.0.0.1") return route.continue();
    if (url.hostname !== apiHost) { escapedRequests.push(url.hostname); return route.abort(); }
    const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
      "Cache-Control": "no-store", "Access-Control-Expose-Headers": "X-Hotel-Id,X-Organization-Id,X-Guest-Stay-Id,X-Guest-Register-Version,Content-Disposition" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const reply = (body, status = 200) => route.fulfill({ status, json: body, headers });
    try {
      if (url.pathname === "/api/public/brand-context") return reply({ ok: true, data: brand });
      if (url.pathname === "/auth/me") return reply({ ok: true, user: { id: "user-synthetic", email: "owner@example.invalid", role,
        orgId: role === "PLATFORM_ADMIN" ? "org-platform" : hotel.organization.id, organizationName: hotel.organization.name,
        ...(role === "ORG_ADMIN" ? { hotelWorkspace: { mode: "HOTEL_ONLY", hotelCount: 1 } } : {}) } });
      if (url.pathname === "/auth/session/activity") return reply({ active: true, touched: false });
      const admin = url.pathname.startsWith("/api/internal/admin/hotel-setups"), owner = url.pathname.startsWith("/api/dashboard/hotels");
      if (admin || owner) {
        if (url.pathname.includes("/guest-register")) {
          if (owner && ownerDenied) return reply({ ok: false, error: "HOTEL_OWNER_REQUIRED" }, 403);
          assert.equal(request.method() === "GET" || request.headers()["content-type"] === "application/json", true);
          if (url.pathname.endsWith("/guest-register")) return reply({ ok: true, ...scope, items: rows, nextCursor: null });
          if (url.pathname.endsWith("/reservation")) {
            assert(admin); assert.equal(url.searchParams.get("reference"), "PG-2026-000124");
            return reply({ ok: true, ...scope, reservation: { id: "reservation-two", reference: "PG-2026-000124", guestName: "Carmen Ejemplo", propertyId: "property-synthetic", propertyName: "Alojamiento de prueba",
              checkIn: "2026-11-30T19:00:00.000Z", checkOut: "2026-12-02T15:00:00.000Z", occupantCount: 2, existingStayId: null } });
          }
          if (url.pathname.endsWith("/associations")) {
            assert(admin); const command = request.postDataJSON(); associations.push(command);
            assert.deepEqual(Object.keys(command).sort(), ["jurisdictionCode", "requestId", "reservationId", "roomKey", "setupVersion"]);
            assert.equal(command.setupVersion, hotel.version); assert.equal(command.reservationId, "reservation-two"); assert.equal(command.roomKey, roomKey); assert.equal(command.jurisdictionCode, "US-PR");
            assert.match(command.requestId, /^[a-f0-9-]{36}$/);
            const row = { ...rows[0], id: "stay-two", reservationId: "reservation-two", reservationReference: "PG-2026-000124", guestName: "Carmen Ejemplo", documentVersion: 0, state: "PENDING" };
            rows = [row, ...rows]; return reply({ ...result(row), replayed: false }, 201);
          }
          const stayId = url.pathname.split("/guest-register/")[1].split("/")[0], row = rows.find(item => item.id === stayId);
          assert(row, "Only the requested hotel's synthetic stays are available");
          if (request.method() === "PATCH") {
            assert(admin); const command = request.postDataJSON(); configurations.push(command); assert.equal(command.configVersion, row.configVersion);
            Object.assign(row, { isEnabled: command.isEnabled, configVersion: row.configVersion + 1, state: command.isEnabled ? row.documentVersion ? "COMPLETE" : "PENDING" : "DISABLED" });
            return reply(result(row));
          }
          if (url.pathname.endsWith("/revisions")) {
            assert(owner); const command = request.postDataJSON(); revisions.push(command); assert.equal(command.expectedVersion, row.documentVersion);
            assert.deepEqual(command.arrival, { localDate: "2026-01-01", basis: "CONFIRMED" });
            assert.equal(Object.hasOwn(command, "departure"), false); assert.equal(Object.hasOwn(command, "identityState"), false);
            const saved = { ...records.at(-1), guests: command.guests, correctionReason: command.correctionReason, version: row.documentVersion + 1,
              stay: { ...row.currentStay, arrival: command.arrival }, actor: { kind: "HOTEL_STAFF", reference: "user-synthetic" }, fingerprint: "a".repeat(64) };
            records.push(saved); Object.assign(row, { documentVersion: saved.version, currentStay: saved.stay }); return reply({ ...result(row), replayed: false });
          }
          const version = url.searchParams.has("version") ? Number(url.searchParams.get("version")) : undefined;
          if (url.pathname.endsWith("/export.csv")) {
            assert(owner); assert.equal(version, 1); exports.push({ stayId, version });
            return route.fulfill({ status: 200, headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="register-v${version}.csv"`,
              "X-Hotel-Id": hotel.id, "X-Organization-Id": hotel.organization.id, "X-Guest-Stay-Id": stayId, "X-Guest-Register-Version": String(version) },
              body: "version,fullName,residentialAddress\r\n1,María Ejemplo,Dirección histórica de prueba\r\n" });
          }
          assert(owner); return reply(result(row, version));
        }
        if (url.pathname.endsWith("/commercial")) return reply({ ok: true, commercial: commercial(admin) });
        if (url.pathname.endsWith("/owner-access")) return reply({ ok: true, access: { state: "HAS_ACCESS", email: hotel.profile.ownerEmail } });
        if (request.method() !== "GET") { structureWrites++; return reply({ ok: false, error: "UNEXPECTED_STRUCTURE_WRITE" }, 500); }
        if (url.pathname.endsWith(`/${hotel.id}`)) {
          if (admin) return reply({ ok: true, item: hotel });
          const { ownerName: _name, ownerEmail: _email, ...profile } = hotel.profile;
          return reply({ ok: true, item: { ...hotel, profile, organization: { id: hotel.organization.id, name: hotel.organization.name } } });
        }
        return reply({ ok: true, items: [hotelSummary()], nextCursor: null });
      }
      return reply({ ok: false, error: "SYNTHETIC_UNUSED_ENDPOINT" }, 404);
    } catch (error) { errors.push(error.message); return reply({ ok: false, error: "SYNTHETIC_ASSERTION_FAILED" }, 500); }
  });
  async function capture(name, panel) {
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 }); await panel.scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits ${width}px`);
      if (process.env.HOTEL_SCREENSHOT_DIR && width !== 320) {
        await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
        // Hide only the unrelated sticky shell header so the full panel capture stays unobscured.
        await panel.screenshot({ style: ".pin-go-app-shell__header { visibility: hidden !important; }", path: resolve(process.env.HOTEL_SCREENSHOT_DIR, `${name}-${width}.png`) });
      }
    }
  }
  await page.goto(`${origin}/admin/hotel-setups?lang=es`); await page.locator(".pg-hotel-list-item").click();
  let adminPanel = page.getByRole("region", { name: "Registro documental del hotel", exact: true });
  await adminPanel.getByLabel("Número o ID de reserva", { exact: true }).fill("PG-2026-000124");
  assert(await page.getByLabel("Nombre del hotel", { exact: true }).isDisabled(), "An unfinished association protects hotel structure from simultaneous changes");
  await adminPanel.getByLabel("Número o ID de reserva", { exact: true }).press("Enter");
  await adminPanel.getByText("Huésped: Carmen Ejemplo", { exact: true }).waitFor();
  await adminPanel.getByLabel("Habitación del hotel", { exact: true }).selectOption(roomKey);
  await adminPanel.getByLabel("Jurisdicción documental", { exact: true }).selectOption("US-PR");
  assert(await adminPanel.getByRole("button", { name: "Vincular y habilitar registro", exact: true }).isEnabled());
  await capture("register-admin-preview-es", adminPanel);
  await adminPanel.getByRole("button", { name: "Vincular y habilitar registro", exact: true }).click();
  await adminPanel.getByText("La reserva quedó vinculada al registro del hotel.", { exact: true }).waitFor();
  const linked = adminPanel.locator("article").filter({ hasText: "PG-2026-000124" });
  await linked.getByRole("button", { name: "Pausar captura", exact: true }).click();
  await linked.getByRole("button", { name: "Reanudar captura", exact: true }).waitFor();
  await page.goto(`${origin}/admin/hotel-setups?lang=en`); await page.locator(".pg-hotel-list-item").click();
  adminPanel = page.getByRole("region", { name: "Hotel documentary register", exact: true });
  await adminPanel.getByText("Capture paused", { exact: false }).waitFor();
  await capture("register-admin-en", adminPanel);
  role = "ORG_ADMIN";
  await page.goto(`${origin}/hotels/${hotel.id}?lang=es`);
  let ownerPanel = page.locator("section.pg-register");
  await ownerPanel.getByRole("button", { name: "Consultar PG-2026-000123", exact: true }).click();
  await ownerPanel.getByText("Avenida de prueba 42", { exact: false }).waitFor();
  await capture("register-owner-detail-es", ownerPanel);
  await ownerPanel.getByRole("combobox", { name: "Versión del registro", exact: true }).selectOption("1");
  await ownerPanel.getByText("Dirección histórica de prueba", { exact: false }).waitFor();
  assert.equal(await ownerPanel.getByRole("button", { name: "Completar o corregir datos", exact: true }).count(), 0);
  const downloadPromise = page.waitForEvent("download");
  await ownerPanel.getByRole("button", { name: "Descargar esta versión (CSV)", exact: true }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /stay-one-v1\.csv$/);
  assert.match(await readFile(await download.path(), "utf8"), /Dirección histórica de prueba/);
  assert.deepEqual(exports, [{ stayId: "stay-one", version: 1 }]);
  await page.goto(`${origin}/hotels/${hotel.id}?lang=en`); ownerPanel = page.locator("section.pg-register");
  await ownerPanel.getByRole("button", { name: "View PG-2026-000123", exact: true }).click();
  await ownerPanel.getByRole("button", { name: "Complete or correct details", exact: true }).click();
  await ownerPanel.getByLabel("Residential address 1", { exact: true }).fill("42 Test Avenue\nSan Juan, Puerto Rico 00901");
  assert(await ownerPanel.getByLabel("Confirm or correct the actual departure", { exact: true }).isDisabled());
  await ownerPanel.getByLabel("Confirm or correct the actual arrival", { exact: true }).check();
  await ownerPanel.getByLabel("Confirmed arrival", { exact: true }).fill("2026-01-01");
  await ownerPanel.getByLabel("Reason for the entry or correction", { exact: true }).fill("Reception confirmed the arrival and corrected the address.");
  assert(await ownerPanel.getByRole("button", { name: "Save new version", exact: true }).isEnabled());
  await capture("register-owner-correction-en", ownerPanel);
  await ownerPanel.getByRole("button", { name: "Save new version", exact: true }).click();
  await ownerPanel.getByText("The new register version has been saved.", { exact: true }).waitFor();
  assert.equal(revisions.length, 1); assert.equal(revisions[0].expectedVersion, 2);
  assert.deepEqual(await page.evaluate(() => Object.values(localStorage).filter(value => /Test Avenue|Ejemplo/.test(value))), [], "Personal register data is never persisted to browser storage");
  ownerDenied = true; await ownerPanel.getByRole("button", { name: "Refresh registers", exact: true }).click();
  await ownerPanel.getByRole("alert").waitFor();
  assert.equal(await ownerPanel.getByText("María Ejemplo", { exact: true }).count(), 0);
  assert.equal(await ownerPanel.getByRole("button", { name: "Download this version (CSV)", exact: true }).count(), 0);
  assert.deepEqual(errors, []); assert.deepEqual(escapedRequests, []); assert.equal(structureWrites, 0);
  console.log(JSON.stringify({ result: "PASS", widths: [1280, 390, 320], languages: ["es", "en"], associations: associations.length,
    configurations: configurations.length, revisions: revisions.length, exports: exports.length, structureWrites, providerRequests: 0 }));
} catch (error) {
  if (process.env.HOTEL_SCREENSHOT_DIR && page) {
    await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, "failure.png"), fullPage: true }).catch(() => {});
  }
  throw error;
} finally { await browser?.close(); await server.close(); }

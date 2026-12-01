import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";
import { scope, stamp, configuration } from "./fixtures/hotel-stay-proposals.mjs";

// Regression boundary for the real owner route. The isolated manual proposal
// prototype must not become a normal hotel workflow. This does not certify an
// automated guest change, payment or operational application flow.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "http://127.0.0.1:4197";
const server = await createServer({ root: process.cwd(), server: { host: "127.0.0.1", port: 4197, strictPort: true },
  define: { "import.meta.env.VITE_API_BASE": JSON.stringify(origin) } });
const config = configuration(), hotel = { id: scope.hotelId, organization: { id: scope.organizationId, name: "Cuenta hotel · Prueba" },
  profile: { name: "Hotel de prueba", address1: "Calle de ejemplo 12", city: "San Juan", region: "PR", country: "Puerto Rico", postalCode: "00901", timezone: config.timezone, checkInTime: "15:00", checkOutTime: "11:00" },
  categories: config.categories.map(row => ({ key: row.id, name: row.title, capacity: row.maxOccupancy })), rooms: config.rooms.map(row => ({ key: row.id, label: row.label, categoryKey: row.categoryId, floor: "1" })), status: "PENDING_CONNECTIONS", updatedAt: stamp };
const brand = { kind: "PIN_GO_STANDARD", displayName: "Pin&Go", logoUrl: null, faviconUrl: null, primaryColor: null, onPrimaryColor: null, organizationSlug: null, version: null, poweredByPinGo: true };
const proposalRequests = [], errors = [], external = [], unexpected = [];
let browser, page;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, timezoneId: "America/Puerto_Rico" });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) { external.push(url.hostname); return route.abort(); }
    if (!url.pathname.startsWith("/api/") && !url.pathname.startsWith("/auth/")) return route.continue();
    const reply = (body, status = 200) => route.fulfill({ status, json: body, headers: { "Cache-Control": "no-store" } });
    try {
      if (url.pathname === "/api/public/brand-context") return reply({ ok: true, data: brand });
      if (url.pathname === "/api/org/branding/review") return reply({ ok: true, profile: null, pendingRevisions: [] });
      if (url.pathname === "/auth/me") return reply({ ok: true, user: { id: "owner-one", email: "owner@example.invalid", role: "ORG_ADMIN", orgId: scope.organizationId,
        organizationName: hotel.organization.name, hotelWorkspace: { mode: "HOTEL_ONLY", hotelCount: 1 } } });
      if (url.pathname === "/auth/session/activity") return reply({ active: true, touched: false });
      const root = `/api/dashboard/hotels/${scope.hotelId}`;
      if (url.pathname === root) return reply({ ok: true, item: hotel });
      if (url.pathname === root + "/commercial") return reply({ ok: true, commercial: { hotel: { id: hotel.id, name: hotel.profile.name, organizationId: scope.organizationId }, currentOffer: null, acceptedOffer: null, contract: null,
        capabilities: { canCreateDraft: false, canEditDraft: false, canPublish: false, canWithdraw: false, canAccept: false, canCheckout: false, canPortal: false, canReconcile: false, billingEnabled: false, automaticTaxReady: false, amendmentsSupported: false, blockReason: null } } });
      if (url.pathname === root + "/guest-register") return reply({ ok: true, ...scope, items: [], nextCursor: null });
      if (url.pathname.startsWith(root + "/stay-proposals")) proposalRequests.push({ method: request.method(), path: url.pathname });
      unexpected.push({ method: request.method(), path: url.pathname }); return reply({ ok: false, error: "UNEXPECTED_SYNTHETIC_ENDPOINT" }, 404);
    } catch (error) { errors.push(error.message); return reply({ ok: false, error: "SYNTHETIC_ASSERTION_FAILED" }, 500); }
  });
  for (const language of ["es", "en"]) {
    await page.goto(`${origin}/hotels/${scope.hotelId}?lang=${language}`);
    const owner = page.locator("main.pg-owner-hotels");
    await owner.getByRole("heading", { name: hotel.profile.name, exact: true }).waitFor();
    assert.equal(await owner.locator(".pg-owner-rooms tbody tr").count(), config.rooms.length);
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await owner.locator(".pg-stay-proposals").count(), 0);
      assert.equal(await owner.getByRole("region", { name: /^(Cambios de estadía|Stay changes)$/ }).count(), 0);
      assert.equal(await owner.getByRole("button", { name: /^(Nueva solicitud|New request|Preparar cotización|Prepare quote|Aprobar por el hotel|Approve for the hotel)$/ }).count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${language} owner route fits ${width}px`);
      if (process.env.HOTEL_SCREENSHOT_DIR) {
        await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
        await owner.screenshot({ style: ".pin-go-app-shell__header { visibility: hidden !important; }", path: resolve(process.env.HOTEL_SCREENSHOT_DIR, `hotel-automation-boundary-${language}-${width}.png`) });
      }
    }
  }
  assert.deepEqual(errors, []); assert.deepEqual(external, []); assert.deepEqual(unexpected, []); assert.deepEqual(proposalRequests, []);
  console.log(JSON.stringify({ result: "PASS", widths: [1280, 390, 320], languages: ["es", "en"], manualProposalEntry: false,
    proposalRequests: proposalRequests.length, providerRequests: 0, externalRequests: 0, scope: "owner-route-boundary-only" }));
} catch (error) {
  if (process.env.HOTEL_SCREENSHOT_DIR && page) { await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true }); await page.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, "failure.png"), fullPage: true }).catch(() => {}); }
  throw error;
} finally { await browser?.close(); await server.close(); }

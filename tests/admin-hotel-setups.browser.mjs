import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const apiHost = "hotel-api.example.invalid";
const server = await createServer({
  root: process.cwd(), server: { host: "127.0.0.1", port: 4189, strictPort: true },
  define: { "import.meta.env.VITE_API_BASE": JSON.stringify(`https://${apiHost}`) },
});
const categoryKey = "10000000-0000-4000-8000-000000000001";
let role = "ORG_ADMIN", hotelRequests = 0, conflictNextSave = false, saved;
const errors = [];
let hotel = {
  id: "hotel-synthetic", organization: { id: "org-synthetic", name: "Brisa del Mar · Cuenta de prueba", slug: "brisa-prueba" },
  profile: { name: "Hotel Brisa del Mar", address1: "Calle de prueba 12", city: "San Juan", region: "", country: "Puerto Rico", postalCode: "00901",
    timezone: "America/Puerto_Rico", checkInTime: "15:00", checkOutTime: "11:00", ownerName: "Persona de prueba", ownerEmail: "owner@example.invalid" },
  categories: [{ key: categoryKey, name: "Doble estándar", capacity: 2 }],
  rooms: [{ key: "10000000-0000-4000-8000-000000000002", label: "101", categoryKey, floor: "1" }],
  status: "PREPARING", version: 1, createdAt: "2026-11-30T15:00:00.000Z", updatedAt: "2026-11-30T15:00:00.000Z", validationIssues: [],
  activity: [{ version: 1, action: "CREATED", actorUserId: "operator-synthetic", actorName: "Equipo Pin&Go", createdAt: "2026-11-30T15:00:00.000Z" }],
};
const brand = { kind: "PIN_GO_STANDARD", displayName: "Pin&Go", logoUrl: null, faviconUrl: null, primaryColor: null,
  onPrimaryColor: null, organizationSlug: null, version: null, poweredByPinGo: true };
function summary(item) { return { id: item.id, name: item.profile.name, organization: item.organization, status: item.status, version: item.version,
  categoryCount: item.categories.length, roomCount: item.rooms.length, updatedAt: item.updatedAt }; }
let browser, page;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === "127.0.0.1") return route.continue();
    if (url.hostname !== apiHost) return route.abort();
    const respond = (body, status = 200) => route.fulfill({ status, json: body, headers: { "Access-Control-Allow-Origin": "http://127.0.0.1:4189", "Access-Control-Allow-Credentials": "true" } });
    if (url.pathname === "/api/public/brand-context") return respond({ ok: true, data: brand });
    if (url.pathname === "/auth/me") return role ? respond({ ok: true, user: { id: "operator-synthetic", email: "operator@example.invalid", orgId: "org-platform", role, organizationName: "Pin&Go" } }) : respond({ ok: false }, 401);
    if (url.pathname === "/auth/session/activity") return respond({ ok: true, active: true, touched: false });
    if (url.pathname.endsWith("/guest-register")) return respond({ ok: true, organizationId: hotel.organization.id, hotelId: hotel.id, items: [], nextCursor: null });
    if (url.pathname.startsWith("/api/internal/admin/hotel-setups")) {
      hotelRequests++;
      if (role !== "PLATFORM_ADMIN") return respond({ ok: false, error: "FORBIDDEN" }, 403);
      if (url.pathname.endsWith("/owner-access")) return respond({ ok: true, access: { state: "NOT_READY", email: hotel.profile.ownerEmail } });
      if (url.pathname.endsWith("/organizations")) return respond({ ok: true, items: [hotel.organization] });
      if (url.pathname.endsWith("/submit-structure")) {
        const command = request.postDataJSON(); assert.equal(command.version, hotel.version);
        hotel = { ...hotel, status: "PENDING_CONNECTIONS", version: hotel.version + 1 };
        return respond({ ok: true, item: hotel });
      }
      if (request.method() === "PUT") {
        saved = request.postDataJSON();
        if (conflictNextSave) { conflictNextSave = false; return respond({ ok: false, error: "HOTEL_SETUP_VERSION_CONFLICT" }, 409); }
        assert.equal(saved.version, hotel.version);
        hotel = { ...hotel, ...saved, status: "PREPARING", version: hotel.version + 1 };
        return respond({ ok: true, item: hotel });
      }
      if (url.pathname.endsWith("/hotel-synthetic")) return respond({ ok: true, item: hotel });
      return respond({ ok: true, items: [summary(hotel)], nextCursor: null });
    }
    return respond({ ok: false, error: "SYNTHETIC_UNUSED_ENDPOINT" }, 404);
  });

  // Exercise the actual router and shell, not a duplicate of their role check.
  for (const deniedRole of ["ORG_ADMIN", "MEMBER", null]) {
    role = deniedRole; hotelRequests = 0;
    await page.goto("http://127.0.0.1:4189/admin/hotel-setups");
    await page.waitForURL(deniedRole ? "**/overview" : "**/login");
    assert.equal(hotelRequests, 0, `${deniedRole ?? "anonymous"} never loads the internal hotel API`);
    assert.equal(await page.getByRole("link", { name: "Hotel Setup", exact: true }).count(), 0);
  }
  role = "PLATFORM_ADMIN";
  await page.goto("http://127.0.0.1:4189/admin/hotel-setups");
  await page.getByRole("heading", { name: "Implementación de hoteles", exact: true }).waitFor();
  assert(await page.getByRole("link", { name: "Hotel Setup", exact: true }).isVisible());
  await page.locator(".pg-hotel-list-item").click();
  await page.getByLabel("Nombre del hotel", { exact: true }).waitFor();
  assert.equal(await page.locator(".pg-hotel h1").evaluate(element => getComputedStyle(element).fontSize), "28px");
  assert.equal(await page.locator("form.pg-hotel-panel").evaluate(element => getComputedStyle(element).borderRadius), "16px");
  assert(await page.getByRole("button", { name: "Eliminar categoría 1", exact: true }).isDisabled());
  assert.equal(await page.getByRole("button", { name: /Activar hotel/ }).count(), 0);

  await page.getByLabel("Primer número", { exact: true }).fill("001");
  await page.getByLabel("Cantidad", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Añadir al borrador", exact: true }).click();
  assert.equal(await page.getByLabel("Número o nombre 2", { exact: true }).inputValue(), "001");
  assert.equal(await page.getByLabel("Número o nombre 3", { exact: true }).inputValue(), "002");
  assert(await page.getByRole("button", { name: "Completar estructura", exact: true }).isDisabled());
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Editor fits viewport ${width}`);
  }
  if (process.env.HOTEL_SCREENSHOT_DIR) {
    await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, `hotel-setup-${width}.png`), fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Guardar preparación", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Preparación guardada." }).waitFor();
  assert.equal(saved.version, 1); assert.equal(saved.rooms.length, 3);
  assert.deepEqual(Object.keys(saved).sort(), ["categories", "profile", "rooms", "version"]);
  conflictNextSave = true;
  await page.getByLabel("Nombre del hotel", { exact: true }).fill("Nombre que debe conservarse");
  await page.getByRole("button", { name: "Guardar preparación", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Tus cambios se conservan" }).waitFor();
  assert.equal(await page.getByLabel("Nombre del hotel", { exact: true }).inputValue(), "Nombre que debe conservarse");
  assert(await page.getByRole("button", { name: "Guardar preparación", exact: true }).isDisabled());
  await page.getByRole("button", { name: "Descartar cambios y recargar", exact: true }).click();
  await page.getByRole("button", { name: "Completar estructura", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Estructura completa." }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Completar estructura", exact: true }).count(), 0);
  assert(await page.getByText("La estructura está completa.", { exact: false }).isVisible());
  await page.getByLabel("Idioma / Language", { exact: true }).selectOption("en");
  await page.getByRole("heading", { name: "Hotel setup", exact: true }).waitFor();
  assert(await page.getByText("Connections, testing and approval", { exact: false }).isVisible());
  assert.deepEqual(errors, []);
  console.log("PASS: real route authorization, admin navigation, draft structure, version conflicts, ES/EN and responsive 1280/390/320px layouts");
} catch (error) {
  if (process.env.HOTEL_SCREENSHOT_DIR && page) {
    await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, "hotel-setup-failure.png"), fullPage: true }).catch(() => {});
  }
  throw error;
} finally {
  await browser?.close();
  await server.close();
}

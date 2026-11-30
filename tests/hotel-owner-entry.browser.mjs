import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const host = "hotel-owner-api.example.invalid", origin = "http://127.0.0.1:4190";
const server = await createServer({ root: process.cwd(), server: { host: "127.0.0.1", port: 4190, strictPort: true }, define: { "import.meta.env.VITE_API_BASE": JSON.stringify(`https://${host}`) } });
const token = "B".repeat(43), timestamp = "2026-11-30T12:00:00.000Z";
const category = "10000000-0000-4000-8000-000000000001";
let hotel = { id: "hotel-synthetic", organization: { id: "org-hotel", name: "Cuenta Hotel Brisa", slug: "hotel-brisa" },
  profile: { name: "Hotel Brisa", address1: "Calle de prueba 12", city: "San Juan", region: null, country: "Puerto Rico", postalCode: "00901", timezone: "America/Puerto_Rico", checkInTime: "15:00", checkOutTime: "11:00", ownerName: "Persona Dueña", ownerEmail: "owner@example.invalid" },
  categories: [{ key: category, name: "Doble", capacity: 2 }], rooms: [{ key: "10000000-0000-4000-8000-000000000002", label: "101", categoryKey: category, floor: "1" }],
  status: "PENDING_CONNECTIONS", version: 1, createdAt: timestamp, updatedAt: timestamp, validationIssues: [], activity: [] };
let role = "PLATFORM_ADMIN", authenticated = true, context = undefined, mfa = false, accessState = "INVITABLE", propertyReads = 0, ownerReads = 0, invitationWrites = 0;
const invitation = { id: "invitation-synthetic", createdAt: timestamp, expiresAt: "2026-12-03T12:00:00.000Z", acceptedAt: null, revokedAt: null };
const access = () => ({ state: accessState, email: hotel.profile.ownerEmail, ...(accessState === "PENDING" ? { invitation } : {}) });
const user = () => ({ id: "user-synthetic", email: role === "PLATFORM_ADMIN" ? "operator@example.invalid" : "owner@example.invalid", role, orgId: role === "PLATFORM_ADMIN" ? "org-platform" : "org-hotel", organizationName: "Cuenta Hotel Brisa", hotelWorkspace: context });
const brand = { kind: "PIN_GO_STANDARD", displayName: "Pin&Go", logoUrl: null, faviconUrl: null, primaryColor: null, onPrimaryColor: null, organizationSlug: null, version: null, poweredByPinGo: true };
const summary = () => ({ id: hotel.id, name: hotel.profile.name, organization: hotel.organization, status: hotel.status, version: hotel.version, categoryCount: 1, roomCount: 1, updatedAt: timestamp });
const errors = []; let browser, page;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } }); page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === "127.0.0.1") return route.continue();
    if (url.hostname !== host) return route.abort();
    const reply = (body, status = 200) => route.fulfill({ status, json: body });
    if (url.pathname === "/api/public/brand-context") return reply({ ok: true, data: brand });
    if (url.pathname === "/auth/me") return authenticated ? reply({ ok: true, user: user() }) : reply({ ok: false }, 401);
    if (url.pathname === "/auth/session/activity") return reply({ active: authenticated, touched: false });
    if (url.pathname.endsWith("/guest-register")) return reply({ ok: true, organizationId: hotel.organization.id, hotelId: hotel.id, items: [], nextCursor: null });
    if (url.pathname === "/auth/login") {
      if (mfa) return reply({ ok: true, mfaRequired: true, challengeToken: "synthetic", destination: "o***@example.invalid", expiresAt: new Date(Date.now() + 300000).toISOString(), resendAfterSeconds: 30 });
      role = "ORG_ADMIN"; context = { mode: "HOTEL_ONLY", hotelCount: 1 }; authenticated = true; return reply({ ok: true, user: user() });
    }
    if (url.pathname === "/auth/mfa/verify") { role = "ORG_ADMIN"; context = { mode: "HOTEL_ONLY", hotelCount: 1 }; authenticated = true; return reply({ ok: true, user: user() }); }
    if (url.pathname === "/api/public/organization-invitations/inspect") return reply({ ok: true, data: { organizationName: hotel.organization.name, ownerEmailHint: "o***@example.invalid", expiresAt: invitation.expiresAt, hotel: { name: hotel.profile.name } } });
    if (url.pathname === "/api/public/organization-invitations/accept") {
      const command = request.postDataJSON(); assert.equal(command.token, token); accessState = "HAS_ACCESS";
      return reply({ ok: true, data: { organizationId: hotel.organization.id, acceptedAt: timestamp, user: { id: "owner", organizationId: hotel.organization.id, email: hotel.profile.ownerEmail, fullName: command.fullName, role: "ORG_ADMIN", isActive: true, createdAt: timestamp } } });
    }
    if (url.pathname.startsWith("/api/internal/admin/hotel-setups")) {
      if (role !== "PLATFORM_ADMIN") return reply({ ok: false, error: "FORBIDDEN" }, 403);
      if (url.pathname.endsWith("/owner-access")) return reply({ ok: true, access: access() });
      if (url.pathname.endsWith("/owner-invitations") && request.method() === "POST") {
        assert.deepEqual(request.postDataJSON(), { version: hotel.version }); invitationWrites++; accessState = "PENDING";
        hotel = { ...hotel, version: hotel.version + 1 }; return reply({ ok: true, item: hotel, access: access(), token });
      }
      if (url.pathname.endsWith(`/${hotel.id}`)) return reply({ ok: true, item: hotel });
      return reply({ ok: true, items: [summary()], nextCursor: null });
    }
    if (url.pathname.startsWith("/api/dashboard/hotels")) {
      ownerReads++;
      if (role !== "ORG_ADMIN") return reply({ ok: false }, 403);
      if (url.pathname.endsWith(`/${hotel.id}`)) {
        const { ownerName: _ownerName, ownerEmail: _ownerEmail, ...profile } = hotel.profile;
        return reply({ ok: true, item: { id: hotel.id, organization: { id: hotel.organization.id, name: hotel.organization.name }, profile, categories: hotel.categories, rooms: hotel.rooms, status: hotel.status, updatedAt: timestamp } });
      }
      const { organization: _organization, version: _version, ...safeSummary } = summary();
      return reply({ ok: true, items: [safeSummary], nextCursor: null });
    }
    if (url.pathname === "/api/properties") { propertyReads++; return reply({ items: [] }); }
    return reply({ ok: false, error: "SYNTHETIC_UNUSED_ENDPOINT" }, 404);
  });
  await page.goto(`${origin}/admin/hotel-setups`); await page.locator(".pg-hotel-list-item").click();
  await page.getByText("La invitación concede el rol de administrador de toda la cuenta", { exact: false }).waitFor();
  await page.getByRole("button", { name: "Crear enlace de propietario", exact: true }).click();
  const invitationLink = await page.getByLabel("Enlace de invitación del propietario", { exact: true }).inputValue();
  assert.equal(invitationWrites, 1); assert.match(invitationLink, /\?lang=es#token=/);
  await page.goto(invitationLink); await page.getByRole("heading", { name: "Crea tu cuenta de propietario", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await page.getByLabel("Nombre completo", { exact: true }).fill("Persona Dueña");
  await page.getByLabel("Contraseña", { exact: true }).fill("Synthetic-Owner-93!");
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill("Synthetic-Owner-93!");
  await page.getByRole("button", { name: "Crear cuenta de propietario", exact: true }).click();
  await page.getByRole("heading", { name: "Cuenta de propietario creada", exact: true }).waitFor();
  assert.match(page.url(), /organization-invitation/); assert.equal(role, "PLATFORM_ADMIN", "Accepting invitation must not sign in automatically");
  await page.getByRole("link", { name: "Continuar a iniciar sesión", exact: true }).click();
  await page.getByPlaceholder("you@company.com").fill("owner@example.invalid"); await page.getByPlaceholder("Password", { exact: true }).fill("Synthetic-Owner-93!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click(); await page.waitForURL("**/hotels");
  await page.getByRole("heading", { name: "Tus hoteles", exact: true }).waitFor(); assert.equal(propertyReads, 0);
  assert.equal(await page.getByRole("link", { name: "Properties", exact: true }).count(), 0);
  for (const path of ["/overview", "/onboarding/property", "/"]) { await page.goto(origin + path); await page.waitForURL("**/hotels"); await page.getByRole("heading", { name: "Tus hoteles", exact: true }).waitFor(); }
  assert.equal(propertyReads, 0);
  await page.goto(`${origin}/hotels/${hotel.id}`); await page.getByRole("heading", { name: "Hotel Brisa", exact: true }).waitFor();
  await page.reload(); await page.getByRole("heading", { name: "Hotel Brisa", exact: true }).waitFor();
  assert(await page.getByText("todavía no están activados", { exact: false }).isVisible());
  assert.equal(await page.locator(".pg-owner-hotels form").count(), 0);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); await page.evaluate(() => window.scrollTo(0, 0));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Owner workspace fits ${width}px`);
    if (process.env.HOTEL_SCREENSHOT_DIR && width !== 320) {
      await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, `hotel-owner-${width}.png`), fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  context = { mode: "MIXED", hotelCount: 1 }; await page.goto(`${origin}/overview`);
  await page.getByRole("link", { name: "Properties", exact: true }).waitFor(); assert.match(page.url(), /\/overview$/); assert(await page.getByRole("link", { name: "Hotels", exact: true }).isVisible());
  context = undefined; await page.goto(`${origin}/onboarding/property`);
  await page.getByRole("link", { name: "Properties", exact: true }).waitFor(); assert.match(page.url(), /\/onboarding\/property$/); assert.equal(await page.getByRole("link", { name: "Hotels", exact: true }).count(), 0);
  role = "CLEANER"; await page.goto(`${origin}/hotels`); await page.waitForURL("**/my-cleanings");
  authenticated = false; role = "ORG_ADMIN"; context = { mode: "HOTEL_ONLY", hotelCount: 1 }; mfa = true;
  await page.goto(`${origin}/login`); await page.getByPlaceholder("you@company.com").fill("owner@example.invalid"); await page.getByPlaceholder("Password", { exact: true }).fill("Synthetic-Owner-93!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click(); await page.locator('input[autocomplete="one-time-code"]').waitFor();
  assert.equal(authenticated, false); const beforeMfa = ownerReads;
  await page.locator('input[autocomplete="one-time-code"]').fill("123456"); await page.getByRole("button", { name: "Verify / Verificar", exact: true }).click();
  await page.waitForURL("**/hotels"); await page.getByRole("heading", { name: "Tus hoteles", exact: true }).waitFor(); assert(ownerReads > beforeMfa);
  assert.deepEqual(errors, []);
  console.log("PASS: owner invitation, fragment cleanup, password and MFA entry, hotel-only deep links/refresh, mixed/property/cleaner navigation, readonly responsive owner workspace");
} catch (error) {
  if (process.env.HOTEL_SCREENSHOT_DIR && page) { await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true }); await page.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, "hotel-owner-failure.png"), fullPage: true }).catch(() => {}); }
  throw error;
} finally { await browser?.close(); await server.close(); }

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";
import ts from "typescript";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://dashboard.synthetic.invalid/hotels/hotel-one" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const dataUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const router = dataUrl(`import {createElement} from ${JSON.stringify(import.meta.resolve("react"))};export const Link=({to,children,...props})=>createElement('a',{href:to,...props},children);export const useParams=()=>({});`);
const registerStub = dataUrl("export default function Panel(){return null;}");
const auth = dataUrl("export const useAuth=()=>({user:{orgId:'org-one'}});");
const modules = new Map();
function compile(file) {
  const url = file instanceof URL ? file : new URL(file, import.meta.url);
  if (modules.has(url.href)) return modules.get(url.href);
  let code = ts.transpileModule(readFileSync(url, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
    .replaceAll("import.meta.env.DEV", "true").replaceAll("import.meta.env.VITE_API_BASE", '"https://api.synthetic.invalid"').replace(/import ["'][^"']+\.css["'];?/g, "");
  code = code.replace(/(from\s+|import\s*)(["'])([^"']+)\2/g, (whole, prefix, _quote, specifier) => {
    let target;
    if (specifier === "./HotelGuestRegisterAdminPanel") target = registerStub;
    else if (specifier === "react-router-dom") target = router;
    else if (specifier.endsWith("/auth/AuthProvider")) target = auth;
    else if (specifier.startsWith(".")) {
      const dependency = ["", ".ts", ".tsx"].map(suffix => new URL(specifier + suffix, url)).find(path => existsSync(path));
      assert(dependency, `Missing ${specifier} imported by ${url}`); target = compile(dependency);
    } else target = import.meta.resolve(specifier);
    return prefix + JSON.stringify(target);
  });
  const result = dataUrl(code); modules.set(url.href, result); return result;
}
const { createHotelCommercialApi, HotelCommercialApiError } = await import(compile("../../api/hotelCommercial.ts"));
const { parseHotelAmount } = await import(compile("../../components/hotels/hotelCommercialPresentation.ts"));
const { default: AdminPanel } = await import(compile("../admin/HotelCommercialOfferPanel.tsx"));
const { default: OwnerPanel } = await import(compile("./HotelBillingPanel.tsx"));
const { default: OfferSummary } = await import(compile("../../components/hotels/HotelOfferSummary.tsx"));
const { HotelSetupsWorkspace } = await import(compile("../admin/AdminHotelSetupsPage.tsx"));

const requestId = "10000000-0000-4000-8000-000000000001";
const now = "2026-11-30T15:00:00.000Z";
function offer(overrides = {}) {
  return { id: "offer-one", revision: 1, version: 1, status: "PUBLISHED", currency: "USD", interval: "MONTH", pricingModel: "FIXED",
    fixedAmountMinor: 12300, baseAmountMinor: 0, roomUnitAmountMinor: 0, roomAllowance: 3, recurringDiscountMinor: 0,
    services: ["Servicio sintético"], oneTimeCharges: [], termsText: "Condiciones sintéticas de renovación mensual.", validFrom: null, expiresAt: null,
    taxMode: "NONE", taxBehavior: "EXCLUSIVE", snapshotHash: "a".repeat(64), recurringSubtotalMinor: 12300, recurringAmountMinor: 12300,
    oneTimeTotalMinor: 0, initialSubtotalMinor: 12300, acceptedAt: null, publishedAt: now, createdAt: now, updatedAt: now, ...overrides };
}
function contract(overrides = {}) { return { id: "contract-one", status: "AWAITING_PAYMENT", stripeStatus: null, currentPeriodStart: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, lastInvoiceStatus: null, latestCheckout: null, ...overrides }; }
function commercial(overrides = {}) {
  return { hotel: { id: "hotel-one", name: "Hotel sintético", organizationId: "org-one" }, currentOffer: offer(), acceptedOffer: null, contract: null,
    capabilities: { canCreateDraft: false, canEditDraft: false, canPublish: false, canWithdraw: false, canAccept: true, canCheckout: false, canPortal: false, canReconcile: false, billingEnabled: true, automaticTaxReady: false, amendmentsSupported: false, blockReason: "ACCEPTANCE_REQUIRED" }, ...overrides };
}
function adminState(overrides = {}) { return commercial({ draftOffer: null, history: [], capabilities: { ...commercial().capabilities, canCreateDraft: true, canAccept: false, blockReason: null }, ...overrides }); }
function acceptedState(overrides = {}) { return commercial({ currentOffer: null, acceptedOffer: offer({ status: "ACCEPTED", version: 2, acceptedAt: now }), contract: contract(), capabilities: { ...commercial().capabilities, canAccept: false, canCheckout: true, blockReason: null }, ...overrides }); }
function apiWith(overrides = {}) {
  const unused = async () => { throw new Error("Unexpected API call"); };
  return { readOwner: async () => commercial(), readAdmin: async () => adminState(), createDraft: unused, updateDraft: unused, publish: unused, withdraw: unused, accept: unused, checkout: unused, portal: unused, reconcile: unused, ...overrides };
}
async function mount(t, Component, props) {
  const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); container.remove(); });
  await act(async () => root.render(createElement(Component, props)));
  return { container, root, render: async next => act(async () => root.render(createElement(Component, next))),
    button: label => [...container.querySelectorAll("button")].find(button => button.textContent.trim() === label),
    field: label => [...container.querySelectorAll("label")].find(item => [...item.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join("").trim() === label)?.querySelector("input, select, textarea") };
}
async function click(app, label) { const button = app.button(label); assert(button, `Missing button ${label}`); await act(async () => button.click()); }
async function fill(field, value) {
  assert(field, "Missing field");
  const proto = field.tagName === "SELECT" ? dom.window.HTMLSelectElement.prototype : field.tagName === "TEXTAREA" ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value").set.call(field, value); field.dispatchEvent(new dom.window.Event(field.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
}
const ownerProps = (api, extra = {}) => ({ hotelId: "hotel-one", organizationId: "org-one", api, language: "es", ...extra });

test("commercial API scopes requests by session, validates DTOs and rejects off-domain Stripe redirects", async t => {
  const requests = []; let response = { ok: true, commercial: commercial() };
  t.mock.method(globalThis, "fetch", async (url, init) => { requests.push({ url, init }); return { ok: true, status: 200, json: async () => response }; });
  const api = createHotelCommercialApi("https://api.synthetic.invalid/");
  await api.readOwner("hotel-one");
  assert.equal(requests[0].init.credentials, "include"); assert.equal(requests[0].init.cache, "no-store"); assert.doesNotMatch(requests[0].url, /orgId|organizationId/);
  await api.accept("hotel-one", { requestId, offerId: "offer-one", version: 1, snapshotHash: "a".repeat(64), accepted: true });
  assert.deepEqual(Object.keys(JSON.parse(requests[1].init.body)).sort(), ["accepted", "offerId", "requestId", "snapshotHash", "version"]);
  await api.reconcile("hotel-one"); assert.deepEqual(JSON.parse(requests[2].init.body), {});
  response = { ok: true, url: "https://checkout.stripe.com.evil.invalid/pay", attemptId: "attempt-one" };
  await assert.rejects(api.checkout("hotel-one", { requestId, offerId: "offer-one", version: 2, snapshotHash: "a".repeat(64), language: "es" }), error => error instanceof HotelCommercialApiError && error.code === "HOTEL_COMMERCIAL_RESPONSE_INVALID");
  response = { ok: true, url: "https://billing.stripe.com/p/session_synthetic" }; await api.portal("hotel-one", "es");
  assert.deepEqual(JSON.parse(requests.at(-1).init.body), { language: "es" });
  response = { ok: true, commercial: commercial({ hotel: { id: "another-hotel", name: "Other", organizationId: "org-one" } }) };
  await assert.rejects(api.readOwner("hotel-one"), HotelCommercialApiError);
  response = { ok: true, commercial: commercial({ currentOffer: offer({ recurringAmountMinor: -1 }) }) };
  await assert.rejects(api.readOwner("hotel-one"), HotelCommercialApiError);
});
test("money entry preserves integer cents and rejects ambiguous or fractional input", () => {
  assert.equal(parseHotelAmount("248.57"), 24857); assert.equal(parseHotelAmount("12,34"), 1234); assert.equal(parseHotelAmount("0"), 0);
  for (const value of ["1,234.00", "12.345", "1e3", "-1", "", "99999999999999999999"]) assert.equal(parseHotelAmount(value), null);
});
test("first-payment labels reflect whether the offer adds or includes tax", async t => {
  const app = await mount(t, OfferSummary, { offer: offer({ taxMode: "NONE" }), language: "es" });
  assert.match(app.container.textContent, /Primer cobro/); assert.doesNotMatch(app.container.textContent, /antes de impuestos/);
  await app.render({ offer: offer({ taxMode: "AUTOMATIC", taxBehavior: "EXCLUSIVE" }), language: "es" }); assert.match(app.container.textContent, /Primer cobro, antes de impuestos/);
  await app.render({ offer: offer({ taxMode: "AUTOMATIC", taxBehavior: "INCLUSIVE" }), language: "en" }); assert.match(app.container.textContent, /First payment, tax included/);
  await app.render({ offer: offer({ taxMode: "NONE" }), language: "en" }); assert.doesNotMatch(app.container.textContent, /before tax|tax included/);
});
test("admin saves configurable amounts, reviews server totals and publishes only the saved version", async t => {
  let state = adminState({ currentOffer: null }); const calls = [];
  const api = apiWith({ readAdmin: async () => state,
    createDraft: async (id, command) => { calls.push(["save", id, structuredClone(command)]); const draft = offer({ ...command.offer, id: "draft-one", version: 3, status: "DRAFT", snapshotHash: null, publishedAt: null, recurringSubtotalMinor: 24857, recurringAmountMinor: 23623, oneTimeTotalMinor: 4500, initialSubtotalMinor: 28123 }); state = adminState({ currentOffer: null, draftOffer: draft, capabilities: { ...adminState().capabilities, canCreateDraft: false, canEditDraft: true, canPublish: true } }); return state; },
    publish: async (id, offerId, command) => { calls.push(["publish", id, offerId, structuredClone(command)]); state = adminState({ currentOffer: { ...state.draftOffer, status: "PUBLISHED", version: 4, snapshotHash: "b".repeat(64) }, draftOffer: null }); return state; } });
  const app = await mount(t, AdminPanel, { hotelId: "hotel-one", api, language: "es" });
  await click(app, "Preparar oferta");
  assert.equal(app.field("Cuota fija por período (USD)").value, "");
  await fill(app.field("Cuota fija por período (USD)"), "248.57"); await fill(app.field("Descuento por período (USD)"), "12,34");
  await fill(app.field("Habitaciones contratadas"), "3");
  await fill(app.field("Servicios incluidos"), "Servicio acordado"); await fill(app.field("Condiciones"), "Renovación mensual acordada."); await fill(app.field("Tratamiento de impuestos"), "NONE");
  await click(app, "Añadir cargo único"); await fill(app.field("Concepto 1"), "Instalación acordada"); await fill(app.field("Importe (USD) 1"), "45");
  await click(app, "Guardar borrador");
  const body = calls[0][2]; assert.equal(body.offer.fixedAmountMinor, 24857); assert.equal(body.offer.recurringDiscountMinor, 1234); assert.deepEqual(body.offer.oneTimeCharges, [{ label: "Instalación acordada", amountMinor: 4500 }]);
  assert.equal(body.offer.baseAmountMinor, 0); assert.equal(body.offer.roomAllowance, 3); assert.equal(body.offer.taxMode, "NONE"); assert.equal(body.offer.validFrom, null); assert.match(body.requestId, /^[a-f0-9-]{36}$/);
  assert.equal(app.button("Publicar oferta revisada"), undefined);
  await click(app, "Revisar para publicar"); assert.match(app.container.textContent, /236\.23/); assert.match(app.container.textContent, /281\.23/);
  await click(app, "Publicar oferta revisada"); assert.equal(calls[1][3].version, 3); assert.match(app.container.textContent, /Oferta publicada para el propietario/); assert.equal(app.container.querySelector("form"), null);
});
test("admin conflicts preserve edits and require an explicit refresh before another write", async t => {
  const draft = offer({ status: "DRAFT", snapshotHash: null, version: 3 }); let writes = 0;
  const api = apiWith({ readAdmin: async () => adminState({ draftOffer: draft, capabilities: { ...adminState().capabilities, canCreateDraft: false, canEditDraft: true } }),
    updateDraft: async () => { writes++; throw new HotelCommercialApiError(409, "HOTEL_COMMERCIAL_VERSION_CONFLICT"); } });
  const app = await mount(t, AdminPanel, { hotelId: "hotel-one", api, language: "en" }); await fill(app.field("Fixed fee per period (USD)"), "179.95"); await click(app, "Save draft");
  assert.equal(app.field("Fixed fee per period (USD)").value, "179.95"); assert.match(app.container.textContent, /local changes have been preserved/); assert.equal(app.button("Save draft").disabled, true); assert.equal(writes, 1);
  await click(app, "Discard changes and refresh"); assert.equal(app.field("Fixed fee per period (USD)").value, "123.00");
});
test("switching price models preserves contracted rooms and clears inactive price components", async t => {
  const calls = []; const draft = offer({ status: "DRAFT", snapshotHash: null, roomAllowance: 12 });
  const state = adminState({ draftOffer: draft, capabilities: { ...adminState().capabilities, canCreateDraft: false, canEditDraft: true } });
  const api = apiWith({ readAdmin: async () => state, updateDraft: async (_id, _offerId, command) => { calls.push(command); return { ...state, draftOffer: { ...draft, ...command.offer, version: 2 } }; } });
  const app = await mount(t, AdminPanel, { hotelId: "hotel-one", api, language: "es" });
  await fill(app.field("Modelo de precio"), "BASE_PLUS_ROOMS"); assert.equal(app.field("Habitaciones contratadas").value, "12");
  await fill(app.field("Cuota base por período (USD)"), "40"); await fill(app.field("Precio por habitación y período (USD)"), "8.75");
  await click(app, "Guardar borrador"); assert.equal(calls[0].offer.roomAllowance, 12); assert.equal(calls[0].offer.fixedAmountMinor, 0); assert.equal(calls[0].offer.baseAmountMinor, 4000); assert.equal(calls[0].offer.roomUnitAmountMinor, 875);
  await fill(app.field("Modelo de precio"), "FIXED"); await fill(app.field("Cuota fija por período (USD)"), "139"); await click(app, "Guardar borrador");
  assert.equal(calls[1].offer.roomAllowance, 12); assert.equal(calls[1].offer.baseAmountMinor, 0); assert.equal(calls[1].offer.roomUnitAmountMinor, 0);
});
test("an uncertain admin save retries the identical request and never rotates its payload", async t => {
  let fail = true; const calls = [];
  const api = apiWith({ readAdmin: async () => adminState({ currentOffer: null }), createDraft: async (_id, command) => { calls.push(structuredClone(command)); if (fail) throw new TypeError("lost response"); return adminState({ currentOffer: null, draftOffer: offer({ ...command.offer, status: "DRAFT", snapshotHash: null }), capabilities: { ...adminState().capabilities, canCreateDraft: false, canEditDraft: true } }); } });
  const app = await mount(t, AdminPanel, { hotelId: "hotel-one", api, language: "es" }); await click(app, "Preparar oferta"); await fill(app.field("Cuota fija por período (USD)"), "170"); await click(app, "Guardar borrador");
  assert.equal(app.field("Cuota fija por período (USD)").disabled, true); await click(app, "Actualizar oferta");
  fail = false; await click(app, "Reintentar la misma operación"); assert.equal(calls.length, 2); assert.deepEqual(calls[0], calls[1]);
});
test("commercial editing uses a sibling form, protects hotel navigation and never saves the structure", async t => {
  const hotel = { id: "hotel-one", organization: { id: "org-one", name: "Cuenta", slug: "cuenta" }, profile: { name: "Hotel sintético", ownerEmail: "owner@example.invalid" }, status: "PENDING_CONNECTIONS", version: 4, categories: [], rooms: [], validationIssues: [], activity: [], createdAt: now, updatedAt: now };
  let structuralWrites = 0, commercialWrites = 0;
  const api = { list: async () => ({ items: [{ ...hotel, name: hotel.profile.name, categoryCount: 0, roomCount: 0 }, { ...hotel, id: "hotel-two", name: "Segundo hotel", categoryCount: 0, roomCount: 0 }], nextCursor: null }), read: async () => hotel, ownerAccess: async () => ({ state: "HAS_ACCESS", email: hotel.profile.ownerEmail }), update: async () => { structuralWrites++; return hotel; } };
  const commercialApi = apiWith({ readAdmin: async () => adminState({ draftOffer: offer({ status: "DRAFT", snapshotHash: null }), capabilities: { ...adminState().capabilities, canCreateDraft: false, canEditDraft: true } }), updateDraft: async (_id, _offerId, command) => { commercialWrites++; return adminState({ draftOffer: offer({ ...command.offer, status: "DRAFT", version: 2, snapshotHash: null }), capabilities: { ...adminState().capabilities, canCreateDraft: false, canEditDraft: true } }); } });
  const app = await mount(t, HotelSetupsWorkspace, { api, commercialApi, language: "es" });
  await act(async () => [...app.container.querySelectorAll("button")].find(button => button.textContent.includes("Hotel sintético")).click());
  const commercialForm = app.container.querySelector('form[aria-label="Borrador"]'); assert(commercialForm); assert.equal(commercialForm.parentElement.closest("form"), null);
  await fill(app.field("Cuota fija por período (USD)"), "177"); assert.equal(app.field("Nombre del hotel").disabled, true);
  await act(async () => [...app.container.querySelectorAll("button")].find(button => button.textContent.includes("Segundo hotel")).click()); assert.match(app.container.textContent, /cambios sin guardar/);
  await click(app, "Seguir editando");
  await act(async () => commercialForm.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(commercialWrites, 1); assert.equal(structuralWrites, 0); assert.equal(app.field("Nombre del hotel").disabled, false);
});
test("owner acceptance uses the exact snapshot and its returned accepted version for one Checkout", async t => {
  let finishAcceptance; const accepted = acceptedState({ acceptedOffer: offer({ status: "ACCEPTED", version: 7, acceptedAt: now }) }); const calls = [], redirects = [];
  const api = apiWith({ accept: (_id, command) => { calls.push(["accept", structuredClone(command)]); return new Promise(resolve => { finishAcceptance = () => resolve(accepted); }); },
    checkout: async (_id, command) => { calls.push(["checkout", structuredClone(command)]); return { url: "https://checkout.stripe.com/c/pay/synthetic", attemptId: "attempt-one" }; } });
  const app = await mount(t, OwnerPanel, ownerProps(api, { onRedirect: url => redirects.push(url) }));
  assert.equal(app.button("Aceptar y continuar a Stripe").disabled, true);
  await act(async () => app.container.querySelector('input[type="checkbox"]').click());
  await act(async () => { app.button("Aceptar y continuar a Stripe").click(); app.button("Aceptar y continuar a Stripe").click(); }); assert.equal(calls.length, 1);
  await act(async () => finishAcceptance());
  assert.equal(calls[0][1].snapshotHash, "a".repeat(64)); assert.equal(calls[0][1].version, 1); assert.equal(calls[1][1].version, 7); assert.equal(redirects.length, 1);
  assert.equal(app.container.querySelector('input[type="checkbox"]'), null); assert.equal(app.button("Procesando…").disabled, true);
});
test("offer/context changes clear consent and abort former organization reads", async t => {
  let value = commercial(), finish; const signals = [];
  const api = apiWith({ readOwner: async (_id, signal) => { signals.push(signal); if (value.hotel.organizationId === "org-two") return new Promise(resolve => { finish = () => resolve(value); }); return value; } });
  const app = await mount(t, OwnerPanel, ownerProps(api)); await act(async () => app.container.querySelector('input[type="checkbox"]').click());
  value = commercial({ currentOffer: offer({ version: 2, snapshotHash: "b".repeat(64) }) }); await click(app, "Actualizar estado"); assert.equal(app.container.querySelector('input[type="checkbox"]').checked, false);
  value = commercial({ hotel: { id: "hotel-one", name: "Hotel B", organizationId: "org-two" } }); await app.render(ownerProps(api, { organizationId: "org-two" }));
  assert.equal(app.container.querySelector('input[type="checkbox"]'), null); assert.equal(signals[1].aborted, true);
  await act(async () => finish()); assert.equal(app.container.querySelector('input[type="checkbox"]').checked, false);
});
test("Stripe return is pending until backend confirmation and cancellation query never cancels a subscription", async t => {
  let value = acceptedState(); const api = apiWith({ readOwner: async () => value });
  const app = await mount(t, OwnerPanel, ownerProps(api, { returnState: "return" })); assert.match(app.container.textContent, /Pendiente de pago/); assert.doesNotMatch(app.container.textContent, /Suscripción activa/);
  value = acceptedState({ contract: contract({ status: "ACTIVE", stripeStatus: "active", lastInvoiceStatus: "paid" }), capabilities: { ...acceptedState().capabilities, canCheckout: false, blockReason: "SUBSCRIPTION_EXISTS" } });
  await click(app, "Actualizar estado"); assert.match(app.container.textContent, /Suscripción activa/);
  await app.render(ownerProps(api, { returnState: "cancel" })); assert.doesNotMatch(app.container.textContent, /Suscripción cancelada|sin completar este Checkout/);
});
test("a lost Checkout response retains its exact command across refresh and retry", async t => {
  const calls = [], redirects = []; let fail = true, value = acceptedState();
  const api = apiWith({ readOwner: async () => value, checkout: async (_id, command) => { calls.push(structuredClone(command)); if (fail) { value = acceptedState({ contract: contract({ latestCheckout: { id: "attempt-one", requestId: command.requestId, status: "OPEN", expiresAt: "2030-01-01T00:00:00Z" } }) }); throw new TypeError("lost response"); } return { url: "https://checkout.stripe.com/c/pay/synthetic", attemptId: "attempt-one" }; } });
  const app = await mount(t, OwnerPanel, ownerProps(api, { onRedirect: url => redirects.push(url) })); await click(app, "Continuar al pago");
  assert.equal(app.button("Continuar al pago").disabled, true); await click(app, "Actualizar estado"); fail = false; await click(app, "Reintentar la misma operación");
  assert.deepEqual(calls[0], calls[1]); assert.equal(redirects.length, 1);
});
test("a fresh owner page reuses the stored open Checkout request identity", async t => {
  const calls = []; const value = acceptedState({ contract: contract({ latestCheckout: { id: "attempt-one", requestId, status: "OPEN", expiresAt: "2030-01-01T00:00:00Z" } }) });
  const app = await mount(t, OwnerPanel, ownerProps(apiWith({ readOwner: async () => value, checkout: async (_id, command) => { calls.push(command); return { url: "https://checkout.stripe.com/c/pay/synthetic", attemptId: "attempt-one" }; } }), { onRedirect: () => {} }));
  await click(app, "Continuar al pago"); assert.equal(calls[0].requestId, requestId);
});
test("a completed Checkout awaiting contract confirmation cannot start another payment", async t => {
  let checkouts = 0;
  const value = acceptedState({ contract: contract({ latestCheckout: { id: "attempt-one", requestId, status: "COMPLETED", expiresAt: null } }), capabilities: { ...acceptedState().capabilities, canReconcile: true } });
  const api = apiWith({ readOwner: async () => value, checkout: async () => { checkouts++; throw new Error("must not run"); } });
  const app = await mount(t, OwnerPanel, ownerProps(api)); assert.equal(app.button("Continuar al pago").disabled, true); await click(app, "Continuar al pago");
  assert.equal(checkouts, 0); assert.match(app.container.textContent, /requiere confirmación/); assert(app.button("Verificar pago con Stripe"));
});
test("reconciliation of a definite expiry permits a new Checkout identity without canceling the contract", async t => {
  const calls = []; const value = acceptedState({ contract: contract({ latestCheckout: { id: "attempt-one", requestId, status: "REQUIRES_RECONCILIATION", expiresAt: null } }), capabilities: { ...acceptedState().capabilities, canCheckout: false, canReconcile: true, blockReason: "CHECKOUT_RECONCILIATION_REQUIRED" } });
  const api = apiWith({ readOwner: async () => value, reconcile: async id => { calls.push(["reconcile", id]); return acceptedState({ contract: contract({ latestCheckout: { id: "attempt-one", requestId, status: "EXPIRED", expiresAt: now } }) }); }, checkout: async (_id, command) => { calls.push(["checkout", command]); return { url: "https://checkout.stripe.com/c/pay/synthetic", attemptId: "attempt-two" }; } });
  const app = await mount(t, OwnerPanel, ownerProps(api, { onRedirect: () => {} })); await click(app, "Verificar pago con Stripe"); await click(app, "Continuar al pago");
  assert.deepEqual(calls[0], ["reconcile", "hotel-one"]); assert.notEqual(calls[1][1].requestId, requestId); assert.doesNotMatch(app.container.textContent, /Suscripción cancelada/);
});
test("account portal discloses organization-wide billing and sends no plan changes", async t => {
  const calls = [], redirects = []; const value = acceptedState({ contract: contract({ status: "PAST_DUE", stripeStatus: "past_due" }), capabilities: { ...acceptedState().capabilities, canCheckout: false, canPortal: true, blockReason: "SUBSCRIPTION_EXISTS" } });
  const api = apiWith({ readOwner: async () => value, portal: async (...args) => { calls.push(args); return { url: "https://billing.stripe.com/p/session_synthetic" }; } });
  const app = await mount(t, OwnerPanel, ownerProps(api, { onRedirect: url => redirects.push(url) })); assert.match(app.container.textContent, /pertenecen a toda la cuenta/);
  await click(app, "Datos de facturación de la cuenta"); assert.deepEqual(calls[0].slice(0, 2), ["hotel-one", "es"]); assert.equal(redirects.length, 1);
});
test("accepted expired offers request contract review and denied refresh clears billing details", async t => {
  let denied = false; const value = acceptedState({ capabilities: { ...acceptedState().capabilities, canCheckout: false, blockReason: "OFFER_EXPIRED" } });
  const api = apiWith({ readOwner: async () => { if (denied) throw new HotelCommercialApiError(404, "HOTEL_NOT_FOUND"); return value; } });
  const app = await mount(t, OwnerPanel, ownerProps(api)); assert.match(app.container.textContent, /revisar el contrato/); assert.equal(app.button("Continuar al pago"), undefined);
  denied = true; await click(app, "Actualizar estado"); assert.match(app.container.textContent, /no está disponible en tu cuenta/); assert.doesNotMatch(app.container.textContent, /Condiciones sintéticas/); assert.equal(app.container.querySelector("dl"), null);
});

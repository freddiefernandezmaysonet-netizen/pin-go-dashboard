import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://dashboard.synthetic.invalid/" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const data = source => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
function compile(file, imports = {}) {
  let code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText.replaceAll("import.meta.env.DEV", "true").replaceAll("import.meta.env.VITE_API_BASE", '"https://api.synthetic.invalid"')
    .replace(/import "[^"\n]+\.css";/g, "");
  for (const name of ["react", "react/jsx-runtime", ...Object.keys(imports)]) code = code.replaceAll(JSON.stringify(name), JSON.stringify(imports[name] ?? import.meta.resolve(name)));
  return data(code);
}
const apiUrl = compile("../../api/hotelGuestRegister.ts");
const { createHotelGuestRegisterApi, HotelGuestRegisterApiError, formatRegisterDate } = await import(apiUrl);
const ownerUrl = compile("./HotelGuestRegisterPanel.tsx", { "../../api/hotelGuestRegister": apiUrl });
const adminUrl = compile("../admin/HotelGuestRegisterAdminPanel.tsx", { "../../api/hotelGuestRegister": apiUrl });
const { default: OwnerPanel } = await import(ownerUrl), { default: AdminPanel } = await import(adminUrl);
const adminSetupsUrl = compile("../../api/adminHotelSetups.ts"), commercialUrl = compile("../../api/hotelCommercial.ts");
const stub = data("export default function Panel(){return null;}");
const { HotelSetupsWorkspace } = await import(compile("../admin/AdminHotelSetupsPage.tsx", {
  "../../api/adminHotelSetups": adminSetupsUrl, "../../api/hotelCommercial": commercialUrl,
  "./HotelOwnerAccessPanel": stub, "./HotelCommercialOfferPanel": stub, "./HotelGuestRegisterAdminPanel": adminUrl,
}));
const scope = { organizationId: "org-one", hotelId: "hotel-one" };
const stamp = "2026-11-30T16:00:00.000Z", roomKey = "10000000-0000-4000-8000-000000000002";
const actor = { kind: "GUEST", reference: "guest-session-synthetic" };
const currentStay = { arrival: { localDate: "2026-11-30", basis: "SCHEDULED" }, departure: { localDate: "2026-12-02", basis: "SCHEDULED" }, timezone: "America/Puerto_Rico", occupantCount: 2 };
function summary(overrides = {}) {
  return { id: "stay-one", reservationId: "reservation-one", reservationReference: "PG-2026-000123", guestName: "Persona de prueba", roomKey, roomLabel: "101", hotelName: "Hotel de prueba", timezone: "America/Puerto_Rico", jurisdictionCode: "US-PR", isEnabled: true, configVersion: 1, documentVersion: 2, currentStay: structuredClone(currentStay), sourceIssue: null, needsUpdate: false, state: "COMPLETE", createdAt: stamp, updatedAt: stamp, ...overrides };
}
function snapshot(version = 2, context = scope) {
  return { templateVersion: "PR_GUEST_REGISTER_V1", jurisdictionCode: "US-PR", scope: { ...context, reservationId: "reservation-one" }, version, recordedAt: stamp, actor, stay: structuredClone(currentStay),
    guests: [{ fullName: "Persona de prueba", residentialAddress: version === 1 ? "DIRECCIÓN HISTÓRICA PRIVADA" : "DIRECCIÓN ACTUAL PRIVADA" }, { fullName: "Acompañante de prueba", residentialAddress: "San Juan, Puerto Rico" }],
    correctionReason: version === 1 ? null : "Dirección corregida", fingerprint: String(version).repeat(64) };
}
function detail(version = 2, overrides = {}, context = scope) {
  const row = summary(overrides);
  return { ...context, item: { ...row, snapshot: row.documentVersion ? snapshot(version, context) : null, selectedVersion: row.documentVersion ? version : null,
    history: Array.from({ length: row.documentVersion }, (_, i) => ({ version: i + 1, recordedAt: stamp, actor, correctionReason: i ? "Corrección" : null })), canRevise: overrides.canRevise ?? true, canConfirmDates: overrides.canConfirmDates ?? true } };
}
function list(context = scope, items = [summary()]) { return { ...context, items, nextCursor: null }; }
function setup(overrides = {}) {
  return { id: scope.hotelId, organization: { id: scope.organizationId, name: "Cuenta de prueba", slug: "prueba" }, profile: { name: "Hotel de prueba", timezone: "America/Puerto_Rico" },
    categories: [{ key: "category-one", name: "Doble", capacity: 2 }], rooms: [{ key: roomKey, label: "101", categoryKey: "category-one" }], status: "PENDING_CONNECTIONS", version: 3, validationIssues: [], activity: [], createdAt: stamp, updatedAt: stamp, ...overrides };
}
function reservation() { return { id: "reservation-one", reference: "PG-2026-000123", guestName: "Persona de prueba", propertyId: "property-one", propertyName: "Alojamiento de prueba", checkIn: "2026-11-30T20:00:00.000Z", checkOut: "2026-12-02T15:00:00.000Z", occupantCount: 2, existingStayId: null }; }
function api(overrides = {}) {
  return { listOwner: async context => list(context), listAdmin: async context => list(context), read: async (context, _id, version) => detail(version ?? 2, {}, context),
    revise: async (context, _id, command) => detail(command.expectedVersion + 1, { documentVersion: command.expectedVersion + 1 }, context),
    download: async (_context, _id, version) => ({ blob: new Blob([`version-${version}`], { type: "text/csv" }), filename: `record-v${version}.csv` }),
    lookup: async context => ({ ...context, reservation: reservation() }), associate: async context => detail(2, {}, context), configure: async (context, _id, command) => detail(2, { isEnabled: command.isEnabled, configVersion: command.configVersion + 1, state: command.isEnabled ? "COMPLETE" : "DISABLED" }, context), ...overrides };
}
async function mount(t, component, props) {
  const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); container.remove(); });
  await act(async () => root.render(createElement(component, props)));
  return { container, root, props, component,
    button: label => [...container.querySelectorAll("button")].find(element => element.textContent === label || element.getAttribute("aria-label") === label),
    field: label => [...container.querySelectorAll("label")].find(element => [...element.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join("").trim() === label)?.querySelector("input,textarea,select"),
  };
}
async function render(app, props) { app.props = props; await act(async () => app.root.render(createElement(app.component, props))); }
async function click(app, label) { const button = app.button(label); assert(button, `Missing button ${label}`); await act(async () => button.click()); }
async function change(element, value) {
  assert(element, "Missing field");
  await act(async () => {
    if (element.tagName === "SELECT") { element.value = value; element.dispatchEvent(new dom.window.Event("change", { bubbles: true })); }
    else { const prototype = element.tagName === "TEXTAREA" ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, value); element.dispatchEvent(new dom.window.Event("input", { bubbles: true })); }
  });
}
async function openOwner(t, overrides = {}) {
  const calls = [], provider = api(overrides);
  const app = await mount(t, OwnerPanel, { ...scope, api: provider, language: "es", onDownload: file => calls.push(file) });
  await click(app, "Consultar PG-2026-000123");
  return { ...app, calls, provider };
}

test("API uses authenticated no-store scoped paths and refuses foreign hotel or revision data", async t => {
  const original = globalThis.fetch, requests = []; let response = { ok: true, ...list() };
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, init) => { requests.push({ url, init }); return new Response(JSON.stringify(response), { status: 200, headers: { "Content-Type": "application/json" } }); };
  const client = createHotelGuestRegisterApi("https://api.synthetic.invalid/");
  await client.listOwner(scope, "cursor-one");
  assert.match(requests[0].url, /\/api\/dashboard\/hotels\/hotel-one\/guest-register\?limit=25&cursor=cursor-one$/);
  assert.equal(requests[0].init.credentials, "include"); assert.equal(requests[0].init.cache, "no-store");
  response = { ok: true, ...list({ ...scope, hotelId: "same-org-other-hotel" }) };
  await assert.rejects(client.listOwner(scope), error => error instanceof HotelGuestRegisterApiError && error.status === 403);
  response = { ok: true, ...detail(1) };
  await assert.rejects(client.read(scope, "stay-one", 2), HotelGuestRegisterApiError);
  response = { ok: true, ...detail() }; response.item.snapshot.scope.organizationId = "another-organization";
  await assert.rejects(client.read(scope, "stay-one"), HotelGuestRegisterApiError);
  response = { ok: true, ...scope, reservation: reservation() };
  await client.lookup(scope, "PG-2026-000123");
  assert.match(requests.at(-1).url, /\/api\/internal\/admin\/hotel-setups\/hotel-one\/guest-register\/reservation\?reference=PG-2026-000123$/);
});

test("CSV response must match hotel, organization, stay and requested saved revision", async t => {
  const original = globalThis.fetch, requests = [];
  const headers = { "Content-Type": "text/csv; charset=utf-8", "X-Hotel-Id": scope.hotelId, "X-Organization-Id": scope.organizationId, "X-Guest-Stay-Id": "stay-one", "X-Guest-Register-Version": "1" };
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, init) => { requests.push({ url, init }); return new Response("saved-revision-one", { headers }); };
  const client = createHotelGuestRegisterApi("https://api.synthetic.invalid");
  const result = await client.download(scope, "stay-one", 1);
  assert.equal(await result.blob.text(), "saved-revision-one"); assert.match(requests[0].url, /export\.csv\?version=1$/);
  assert.equal(requests[0].init.credentials, "include"); assert.equal(requests[0].init.cache, "no-store");
  for (const field of ["X-Hotel-Id", "X-Organization-Id", "X-Guest-Stay-Id", "X-Guest-Register-Version"]) {
    const previous = headers[field]; headers[field] = "foreign";
    await assert.rejects(client.download(scope, "stay-one", 1), error => error instanceof HotelGuestRegisterApiError && error.status === 403);
    headers[field] = previous;
  }
  headers["Content-Type"] = "text/html";
  await assert.rejects(client.download(scope, "stay-one", 1), HotelGuestRegisterApiError);
});

test("owner can read and export a historical revision without editing the old record", async t => {
  const requested = [];
  const app = await openOwner(t, { download: async (...args) => { requested.push(args); return { blob: new Blob(["old"]), filename: "old.csv" }; } });
  assert.match(app.container.textContent, /DIRECCIÓN ACTUAL PRIVADA/);
  await change(app.field("Versión del registro"), "1");
  assert.match(app.container.textContent, /DIRECCIÓN HISTÓRICA PRIVADA/);
  assert.equal(app.button("Completar o corregir datos"), undefined);
  await click(app, "Descargar esta versión (CSV)");
  assert.equal(requested[0][2], 1); assert.equal(app.calls.length, 1);
});

test("changing organization removes old personal details and aborts a pending export", async t => {
  let finish, signal;
  const app = await openOwner(t, { download: async (_scope, _id, _version, requestSignal) => { signal = requestSignal; return new Promise(resolve => { finish = resolve; }); } });
  await click(app, "Descargar esta versión (CSV)");
  const other = { organizationId: "org-two", hotelId: "hotel-two" };
  await render(app, { ...app.props, ...other, api: api({ listOwner: async context => list(context, []) }) });
  assert.equal(signal.aborted, true); assert.doesNotMatch(app.container.textContent, /DIRECCIÓN ACTUAL PRIVADA|Persona de prueba/);
  await act(async () => finish({ blob: new Blob(["old"]), filename: "old.csv" }));
  assert.equal(app.calls.length, 0);
});

test("owner rejects a same-organization wrong-hotel response before displaying names", async t => {
  const app = await mount(t, OwnerPanel, { ...scope, api: api({ listOwner: async () => list({ ...scope, hotelId: "hotel-other" }) }), language: "es" });
  assert.match(app.container.textContent, /no está disponible/); assert.doesNotMatch(app.container.textContent, /Persona de prueba/);
});

test("authorization failure clears owner details and disables export", async t => {
  let denied = false;
  const app = await openOwner(t, { read: async (_scope, _id, version) => { if (denied) throw new HotelGuestRegisterApiError(403, "FORBIDDEN"); return detail(version ?? 2); } });
  denied = true; await change(app.field("Versión del registro"), "1");
  assert.doesNotMatch(app.container.textContent, /DIRECCIÓN ACTUAL PRIVADA|Persona de prueba/);
  assert.equal(app.button("Descargar esta versión (CSV)"), undefined);
  assert.match(app.container.textContent, /no está disponible/);
});

test("a delayed detail response cannot repopulate a different hotel", async t => {
  let finish, signal;
  const provider = api({ read: async (_scope, _id, _version, requestSignal) => { signal = requestSignal; return new Promise(resolve => { finish = resolve; }); } });
  const app = await mount(t, OwnerPanel, { ...scope, api: provider, language: "es" });
  await click(app, "Consultar PG-2026-000123");
  await render(app, { ...app.props, hotelId: "hotel-two", api: api({ listOwner: async context => list(context, []) }) });
  assert.equal(signal.aborted, true);
  await act(async () => finish(detail()));
  assert.doesNotMatch(app.container.textContent, /DIRECCIÓN ACTUAL PRIVADA/);
});

test("assisted correction retries the same command after an uncertain response", async t => {
  const writes = []; let version = 2;
  const app = await openOwner(t, { read: async (_scope, _id, requested) => detail(requested ?? version, { documentVersion: version }),
    revise: async (_scope, _id, command) => { writes.push(structuredClone(command)); if (writes.length === 1) throw new TypeError("connection lost"); version = 3; return detail(3, { documentVersion: 3 }); } });
  await click(app, "Completar o corregir datos");
  assert.equal(app.button("Actualizar registros").disabled, true, "An active correction cannot be discarded by refreshing the list");
  await change(app.field("Dirección residencial 1"), "Dirección corregida de prueba");
  await change(app.field("Motivo del registro o de la corrección"), "Corrección solicitada por la persona");
  await click(app, "Guardar nueva versión");
  assert.match(app.container.textContent, /No pudimos confirmar el guardado/);
  assert.equal(app.field("Dirección residencial 1").closest("fieldset").disabled, true);
  await click(app, "Reintentar guardado");
  assert.deepEqual(writes[1], writes[0]);
  assert.deepEqual(Object.keys(writes[0]).sort(), ["correctionReason", "expectedVersion", "guests", "requestId"]);
  assert.equal(writes[0].expectedVersion, 2); assert.match(app.container.textContent, /nueva versión del registro quedó guardada/);
});

test("actual-date controls require arrival before departure and send only explicit confirmations", async t => {
  const writes = [];
  const app = await openOwner(t, { revise: async (_scope, _id, command) => { writes.push(command); return detail(3, { documentVersion: 3 }); } });
  await click(app, "Completar o corregir datos");
  const checks = [...app.container.querySelectorAll('input[type="checkbox"]')];
  assert.equal(checks[1].disabled, true);
  await act(async () => checks[0].click());
  await change(app.field("Llegada confirmada"), "2026-01-01");
  assert.equal(checks[1].disabled, false);
  await act(async () => checks[1].click());
  await change(app.field("Salida confirmada"), "2026-01-02");
  await change(app.field("Motivo del registro o de la corrección"), "Fechas confirmadas por recepción");
  await click(app, "Guardar nueva versión");
  assert.deepEqual(writes[0].arrival, { localDate: "2026-01-01", basis: "CONFIRMED" });
  assert.deepEqual(writes[0].departure, { localDate: "2026-01-02", basis: "CONFIRMED" });
  assert.equal(Object.hasOwn(writes[0], "paymentState"), false); assert.equal(Object.hasOwn(writes[0], "identityStatus"), false);
});

test("invalid current source preserves authenticated history and CSV without presenting editable current data", async t => {
  const invalid = { currentStay: null, sourceIssue: "REGISTER_OCCUPANT_COUNT_INVALID", needsUpdate: true, state: "NEEDS_UPDATE", canRevise: false, canConfirmDates: false };
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ ok: true, ...detail(2, invalid) }), { status: 200 }));
  const parsed = await createHotelGuestRegisterApi("https://api.synthetic.invalid").read(scope, "stay-one");
  assert.equal(parsed.item.currentStay, null); assert.equal(parsed.item.canRevise, false);
  const app = await openOwner(t, { read: async () => parsed });
  assert.match(app.container.textContent, /requiere revisión/);
  assert.match(app.container.textContent, /DIRECCIÓN ACTUAL PRIVADA/);
  assert.equal(app.button("Completar o corregir datos"), undefined);
  await click(app, "Descargar esta versión (CSV)");
  assert.equal(app.calls.length, 1);
});

test("an archived canceled stay allows guest corrections without offering actual-date confirmations", async t => {
  const app = await openOwner(t, { read: async () => detail(2, { canConfirmDates: false }) });
  await click(app, "Completar o corregir datos");
  assert(app.field("Nombre completo 1"));
  assert.equal(app.container.querySelectorAll('input[type="checkbox"]').length, 0);
  assert.match(app.container.textContent, /no nuevas confirmaciones de fechas/);
});

test("admin lookup previews the reservation and repeats an uncertain association without a new key", async t => {
  const writes = [], busy = [], dirty = [];
  const provider = api({ associate: async (_scope, command) => { writes.push(structuredClone(command)); if (writes.length === 1) throw new TypeError("connection lost"); return detail(); } });
  const app = await mount(t, AdminPanel, { item: setup(), api: provider, language: "es", disabled: false, onBusy: value => busy.push(value), onDirty: value => dirty.push(value), onReloadHotel: () => {} });
  await change(app.field("Número o ID de reserva"), "PG-2026-000123"); await click(app, "Buscar reserva");
  assert.match(app.container.textContent, /Alojamiento de prueba/);
  await change(app.field("Habitación del hotel"), roomKey); await change(app.field("Jurisdicción documental"), "US-PR");
  await click(app, "Vincular y habilitar registro"); assert.match(app.container.textContent, /No pudimos confirmar el vínculo/);
  assert.equal(app.field("Número o ID de reserva").disabled, true); await click(app, "Reintentar vinculación");
  assert.deepEqual(writes[1], writes[0]); assert.equal(writes[0].setupVersion, 3);
  assert.equal(writes[0].jurisdictionCode, "US-PR"); assert.equal(writes[0].reservationId, "reservation-one");
  assert.equal(Object.hasOwn(writes[0], "organizationId"), false); assert.equal(dirty.at(-1), false); assert.equal(busy.at(-1), false);
});

test("admin cannot bind while structure is dirty or after its saved version changes", async t => {
  const calls = [];
  const props = { item: setup(), api: api({ associate: async () => { calls.push("write"); return detail(); } }), language: "es", disabled: true, onBusy: () => {}, onDirty: () => {}, onReloadHotel: () => {} };
  const app = await mount(t, AdminPanel, props);
  assert.equal(app.field("Número o ID de reserva").disabled, true);
  await render(app, { ...props, disabled: false });
  await change(app.field("Número o ID de reserva"), "PG-2026-000123"); await click(app, "Buscar reserva");
  await change(app.field("Habitación del hotel"), roomKey); await change(app.field("Jurisdicción documental"), "US-PR");
  assert.equal(app.button("Vincular y habilitar registro").disabled, false);
  await render(app, { ...props, disabled: false, item: setup({ version: 4 }) });
  assert.equal(app.button("Vincular y habilitar registro").disabled, true); assert.deepEqual(calls, []);
});

test("an uncertain capture toggle requires reconciliation before another mutation", async t => {
  const commands = []; let row = summary();
  const provider = api({ listAdmin: async context => list(context, [row]), configure: async (_scope, _id, command) => {
    commands.push(command); row = summary({ isEnabled: false, configVersion: 2, state: "DISABLED" }); throw new TypeError("response lost");
  } });
  const app = await mount(t, AdminPanel, { item: setup(), api: provider, language: "es", disabled: false, onBusy: () => {}, onDirty: () => {}, onReloadHotel: () => {} });
  await click(app, "Pausar captura");
  assert.equal(app.button("Pausar captura").disabled, true); assert.equal(commands.length, 1);
  await click(app, "Actualizar vínculos");
  assert.equal(app.button("Reanudar captura").disabled, false);
  await click(app, "Reanudar captura");
  assert.deepEqual(commands[1], { configVersion: 2, isEnabled: true });
});

test("unfinished hotel structure blocks new links while preserving existing capture controls", async t => {
  const writes = [];
  const app = await mount(t, AdminPanel, { item: setup({ status: "PREPARING" }), api: api({ configure: async (context, id, command) => {
    writes.push({ id, command }); return detail(2, { isEnabled: false, configVersion: 2, state: "DISABLED" }, context);
  } }), language: "es", disabled: false, onBusy: () => {}, onDirty: () => {}, onReloadHotel: () => {} });
  assert.equal(app.field("Número o ID de reserva").disabled, true);
  assert.equal(app.button("Vincular y habilitar registro").disabled, true);
  assert.match(app.container.textContent, /Completa y guarda la estructura/);
  await click(app, "Pausar captura");
  assert.equal(writes.length, 1); assert.equal(writes[0].command.isEnabled, false);
  assert.equal(app.button("Reanudar captura").disabled, false);
});

test("the admin documentary form is separate from structure saves and locks dirty structure controls", async t => {
  let updates = 0, lookups = 0;
  const item = setup();
  const setupApi = { list: async () => ({ items: [{ ...item, name: item.profile.name, roomCount: 1, categoryCount: 1 }], nextCursor: null }),
    read: async () => item, update: async () => { updates++; return item; } };
  const app = await mount(t, HotelSetupsWorkspace, { api: setupApi, registerApi: api({ lookup: async context => { lookups++; return { ...context, reservation: reservation() }; } }), language: "es" });
  await act(async () => app.container.querySelector(".pg-hotel-list-item").click());
  await change(app.field("Número o ID de reserva"), "PG-2026-000123");
  assert.equal(app.field("Nombre del hotel").disabled, true);
  await act(async () => app.field("Número o ID de reserva").dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  assert.equal(lookups, 1); assert.equal(updates, 0);
  const registerForm = app.container.querySelector('form[aria-label="Vincular y habilitar registro"]');
  assert.equal(registerForm.parentElement.closest("form"), null);
});

test("English UI and date-only presentation preserve calendar dates", async t => {
  const app = await mount(t, OwnerPanel, { ...scope, api: api(), language: "en" });
  await click(app, "View PG-2026-000123");
  assert.match(app.container.textContent, /Expected arrival/); assert.match(app.container.textContent, /Residential address/);
  assert.doesNotMatch(app.container.textContent, /Dirección residencial|Llegada prevista/);
  assert.match(formatRegisterDate("2026-11-30", "en"), /Nov 30, 2026/);
});

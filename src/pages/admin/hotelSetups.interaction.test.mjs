import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://dashboard.synthetic.invalid" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
function module(file, replacements = {}) {
  let output = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText.replaceAll("import.meta.env.DEV", "true")
    .replaceAll("import.meta.env.VITE_API_BASE", '"https://api.synthetic.invalid"')
    .replace('import "./AdminHotelSetupsPage.css";', "");
  for (const specifier of ["react", "react/jsx-runtime", ...Object.keys(replacements)]) {
    output = output.replaceAll(JSON.stringify(specifier), JSON.stringify(replacements[specifier] ?? import.meta.resolve(specifier)));
  }
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
}
const apiModule = module("../../api/adminHotelSetups.ts");
const { createAdminHotelSetupsApi, HotelSetupApiError } = await import(apiModule);
const ownerPanelModule = module("./HotelOwnerAccessPanel.tsx", { "../../api/adminHotelSetups": apiModule });
const commercialApiModule = module("../../api/hotelCommercial.ts");
const commercialPanelStub = `data:text/javascript;base64,${Buffer.from("export default function CommercialPanel(){return null;}").toString("base64")}`;
const { HotelSetupsWorkspace } = await import(module("./AdminHotelSetupsPage.tsx", { "../../api/adminHotelSetups": apiModule, "./HotelOwnerAccessPanel": ownerPanelModule,
  "../../api/hotelCommercial": commercialApiModule, "./HotelCommercialOfferPanel": commercialPanelStub, "./HotelGuestRegisterAdminPanel": commercialPanelStub }));

const categoryKey = "10000000-0000-4000-8000-000000000001";
const roomKey = "10000000-0000-4000-8000-000000000002";
function hotel(id = "hotel-one") {
  return {
    id, organization: { id: "org-one", name: "Cuenta de prueba", slug: "cuenta-prueba" },
    profile: { name: "Hotel de prueba", address1: "Calle de prueba 12", city: "San Juan", country: "Puerto Rico",
      timezone: "America/Puerto_Rico", checkInTime: "15:00", checkOutTime: "11:00", ownerName: "Persona de prueba", ownerEmail: "owner@example.invalid" },
    categories: [{ key: categoryKey, name: "Doble", capacity: 2 }],
    rooms: [{ key: roomKey, label: "101", categoryKey, floor: "1" }],
    status: "PREPARING", version: 1, createdAt: "2026-11-30T15:00:00.000Z", updatedAt: "2026-11-30T15:00:00.000Z", validationIssues: [],
    activity: [{ version: 1, action: "CREATED", actorUserId: "private-user-id", actorName: "Equipo Pin&Go", createdAt: "2026-11-30T15:00:00.000Z" }],
  };
}
function summary(value) { return { id: value.id, name: value.profile.name, organization: value.organization, status: value.status,
  version: value.version, categoryCount: value.categories.length, roomCount: value.rooms.length, updatedAt: value.updatedAt }; }
async function mount(t, overrides = {}, language = "es") {
  const calls = []; let value = hotel();
  const api = {
    list: async (...args) => { calls.push(["list", ...args]); return { items: [summary(value)], nextCursor: null }; },
    read: async (...args) => { calls.push(["read", ...args]); return structuredClone(value); },
    organizations: async (...args) => { calls.push(["organizations", ...args]); return [value.organization]; },
    ownerAccess: async () => ({ state: "NOT_READY", email: value.profile.ownerEmail }),
    update: async (id, command) => { calls.push(["update", id, structuredClone(command)]); value = { ...value, ...structuredClone(command), version: value.version + 1, status: "PREPARING" }; return structuredClone(value); },
    submit: async (id, version) => { calls.push(["submit", id, version]); value = { ...value, status: "PENDING_CONNECTIONS", version: version + 1 }; return structuredClone(value); },
    create: async command => { calls.push(["create", structuredClone(command)]); value = { ...value, ...structuredClone(command), id: "created-hotel", organization: { ...value.organization, name: command.organization.name ?? value.organization.name } }; return structuredClone(value); },
    ...overrides,
  };
  const container = document.createElement("div"); document.body.append(container);
  const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); container.remove(); });
  await act(async () => root.render(createElement(HotelSetupsWorkspace, { api, language })));
  const button = label => [...container.querySelectorAll("button")].find(element => element.textContent.trim() === label);
  const input = label => [...container.querySelectorAll("label")].find(element =>
    [...element.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join("").trim() === label)?.querySelector("input, select");
  return { container, calls, button, input, open: async () => act(async () => container.querySelector("[aria-pressed]").click()) };
}
async function fill(app, label, value) {
  const input = app.input(label); assert(input, `Missing input: ${label}`);
  await act(async () => {
    const prototype = input.tagName === "SELECT" ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
    input.dispatchEvent(new dom.window.Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
}
async function click(app, label) { const button = app.button(label); assert(button, `Missing button: ${label}`); await act(async () => button.click()); }
async function newHotel(app) {
  await click(app, "Preparar hotel");
  await fill(app, "Nombre de la cuenta", "Cuenta nueva");
  await fill(app, "Nombre del hotel", "Hotel nuevo");
}

test("structural submission uses saved version; editing pending setup requires a new structural review", async t => {
  const app = await mount(t); await app.open();
  assert.match(app.container.textContent, /Equipo Pin&Go/);
  assert.doesNotMatch(app.container.textContent, /private-user-id/);
  await click(app, "Completar estructura");
  assert.deepEqual(app.calls.find(call => call[0] === "submit"), ["submit", "hotel-one", 1]);
  assert.match(app.container.textContent, /Pendiente de conexiones/);
  assert.equal(app.button("Completar estructura"), undefined);
  await fill(app, "Nombre del hotel", "Hotel actualizado");
  assert.match(app.container.textContent, /devuelve el hotel a preparación/);
  await click(app, "Guardar preparación");
  const command = app.calls.find(call => call[0] === "update")[2];
  assert.equal(command.version, 2);
  assert.deepEqual(Object.keys(command).sort(), ["categories", "profile", "rooms", "version"]);
  assert.equal(app.button("Completar estructura").disabled, false);
  assert.doesNotMatch(app.container.textContent, /Activar hotel/);
});

test("version conflict retains edits and blocks another write until explicit reload", async t => {
  const app = await mount(t, { update: async () => { throw new HotelSetupApiError(409, "HOTEL_SETUP_VERSION_CONFLICT"); } });
  await app.open(); await fill(app, "Nombre del hotel", "Cambios que conservar"); await click(app, "Guardar preparación");
  assert.equal(app.input("Nombre del hotel").value, "Cambios que conservar");
  assert.equal(app.button("Guardar preparación").disabled, true);
  assert.match(app.container.textContent, /Tus cambios se conservan/);
  await click(app, "Descartar cambios y recargar");
  assert.equal(app.input("Nombre del hotel").value, "Hotel de prueba");
  await fill(app, "Nombre del hotel", "Nuevo intento");
  assert.equal(app.button("Guardar preparación").disabled, false);
});

test("ambiguous create retry reuses the exact UUID and payload without another account command", async t => {
  const commands = []; let created;
  const app = await mount(t, { create: async command => {
    commands.push(structuredClone(command));
    if (commands.length === 1) throw new TypeError("network interrupted");
    created = { ...hotel("created"), ...command, organization: hotel().organization };
    return created;
  }, read: async () => created });
  await newHotel(app); await click(app, "Guardar preparación");
  assert.equal(app.input("Nombre del hotel").disabled, true);
  assert.match(app.container.textContent, /sin crear otra cuenta/);
  await click(app, "Reintentar el mismo guardado");
  assert.deepEqual(commands[1], commands[0]);
  assert.match(commands[0].clientRequestId, /^[0-9a-f-]{36}$/);
  assert.match(app.container.textContent, /Preparación guardada/);
});

test("request-key conflict never rotates key or issues a second create after editing", async t => {
  const commands = [];
  const app = await mount(t, { create: async command => {
    commands.push(structuredClone(command)); throw new HotelSetupApiError(409, "HOTEL_SETUP_REQUEST_CONFLICT");
  } });
  await newHotel(app); await click(app, "Guardar preparación");
  assert.match(app.container.textContent, /ya se utilizó con otros datos/);
  await fill(app, "Nombre del hotel", "Conservar estos datos");
  assert.equal(app.input("Nombre del hotel").value, "Conservar estos datos");
  assert.equal(app.button("Guardar preparación").disabled, true);
  await act(async () => app.container.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(commands.length, 1);
});

test("bulk numbering retains leading zeros, rejects duplicates and prevents deleting an occupied category", async t => {
  const app = await mount(t); await app.open();
  await fill(app, "Primer número", "001"); await fill(app, "Cantidad", "2"); await click(app, "Añadir al borrador");
  assert.equal(app.input("Número o nombre 2").value, "001");
  assert.equal(app.input("Número o nombre 3").value, "002");
  assert.equal(app.button("Eliminar categoría 1").disabled, true);
  assert.equal(app.button("Completar estructura").disabled, true);
  await click(app, "Añadir al borrador");
  assert.match(app.container.textContent, /Ya existe una habitación/);
  assert.equal(app.input("Número o nombre 4"), undefined);
  await click(app, "Guardar preparación");
  const command = app.calls.find(call => call[0] === "update")[2];
  assert.deepEqual(command.rooms.map(room => room.label), ["101", "001", "002"]);
  assert.equal(new Set(command.rooms.map(room => room.key)).size, 3);
});

test("existing organization selection is explicit and a missing structure blocks submission", async t => {
  let created;
  const app = await mount(t, { create: async command => {
    assert.deepEqual(command.organization, { id: "org-one" });
    created = { ...hotel("created"), profile: command.profile, categories: [], rooms: [],
      validationIssues: [{ field: "rooms", code: "REQUIRED", message: "Añade habitaciones" }] };
    return created;
  }, read: async () => created });
  await click(app, "Preparar hotel");
  await act(async () => [...app.container.querySelectorAll('input[type="radio"]')][1].click());
  await fill(app, "Nombre del hotel", "Hotel existente");
  assert.equal(app.button("Guardar preparación").disabled, true);
  await fill(app, "Buscar cuenta por nombre", "Cuenta"); await click(app, "Buscar");
  await act(async () => app.container.querySelector('input[name="selected-organization"]').click());
  await click(app, "Guardar preparación");
  assert.equal(app.button("Completar estructura").disabled, true);
  assert.match(app.container.textContent, /Datos pendientes/);
});

test("changing hotels asks to discard unsaved edits and English errors remain localized", async t => {
  const app = await mount(t); await app.open(); await fill(app, "Nombre del hotel", "Pendiente");
  await click(app, "Preparar hotel");
  assert.equal(app.input("Nombre del hotel").value, "Pendiente");
  assert.match(app.container.textContent, /Tienes cambios sin guardar/);
  await click(app, "Seguir editando");
  assert.equal(app.input("Nombre del hotel").value, "Pendiente");
  const denied = await mount(t, { list: async () => { throw new HotelSetupApiError(403, "FORBIDDEN"); } }, "en");
  assert.match(denied.container.textContent, /platform administrator/);
});

test("invalid profile feedback identifies the editable field and keeps the entered value", async t => {
  const app = await mount(t, { update: async () => { throw new HotelSetupApiError(400, "HOTEL_SETUP_INPUT_INVALID", [
    { field: "profile.timezone", code: "INVALID_VALUE", message: "Selecciona una zona horaria IANA válida." },
  ]); } }, "en");
  await app.open(); await fill(app, "Timezone", "Invalid/Zone"); await click(app, "Save preparation");
  const alert = app.container.querySelector('[role="alert"]');
  assert.match(alert.textContent, /Timezone: Use a valid timezone/);
  assert.equal(app.input("Timezone").value, "Invalid/Zone");
  assert.equal(app.button("Save preparation").disabled, false);
});

test("API sends authenticated no-store requests, encodes identifiers and rejects malformed responses", async t => {
  const calls = []; const value = hotel();
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init }); return { ok: true, status: 200, json: async () => ({ ok: true, item: value, items: [], nextCursor: null }) };
  });
  const api = createAdminHotelSetupsApi("https://api.synthetic.invalid/");
  await api.list("after/id"); await api.read("hotel/id"); await api.submit("hotel/id", 3);
  assert.match(calls[0].url, /cursor=after%2Fid/); assert.match(calls[1].url, /hotel%2Fid$/);
  assert.equal(calls[2].init.credentials, "include"); assert.equal(calls[2].init.cache, "no-store");
  assert.deepEqual(JSON.parse(calls[2].init.body), { version: 3 });
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, status: 200, json: async () => ({ ok: true, item: { id: "wrong" } }) }));
  await assert.rejects(api.read("id"), error => error instanceof HotelSetupApiError && error.code === "HOTEL_SETUP_RESPONSE_INVALID");
});

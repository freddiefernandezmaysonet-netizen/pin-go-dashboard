import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { JSDOM } from "jsdom";
import { scope, stamp, booking, command, preview, quote, proposal, workspace, mutation } from "../../../tests/fixtures/hotel-stay-proposals.mjs";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://dashboard.synthetic.invalid/" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const data = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
function compile(file, imports = {}) {
  let code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText.replaceAll("import.meta.env.DEV", "true").replaceAll("import.meta.env.VITE_API_BASE", '"https://api.synthetic.invalid"').replace(/import "[^"\n]+\.css";/g, "");
  for (const name of ["react", "react/jsx-runtime", ...Object.keys(imports)]) code = code.replaceAll(JSON.stringify(name), JSON.stringify(imports[name] ?? import.meta.resolve(name)));
  return data(code);
}
const apiUrl = compile("../../api/hotelStayProposals.ts");
const { createHotelStayProposalsApi, HotelStayProposalsApiError, formatStayMoney, formatStayDate } = await import(apiUrl);
const panelUrl = compile("./HotelStayProposalsPanel.tsx", { "../../api/hotelStayProposals": apiUrl });
const { default: Panel } = await import(panelUrl);
const noopPanel = data("export default function EmptyPanel(){return null;}");
const router = data(`import React from ${JSON.stringify(import.meta.resolve("react"))};export function Link({children,to}){return React.createElement("a",{href:to},children)};export function useParams(){return {}};`);
const hotelsApiUrl = compile("../../api/hotels.ts");
const { HotelDetail } = await import(compile("./HotelsPage.tsx", { "react-router-dom": router, "../../api/hotels": hotelsApiUrl,
  "../../auth/AuthProvider": data("export function useAuth(){return {user:{orgId:'org-one'}}}"), "./HotelBillingPanel": noopPanel,
  "./HotelGuestRegisterPanel": noopPanel, "./HotelStayProposalsPanel": panelUrl }));

function provider(overrides = {}) {
  return { workspace: async context => workspace(context), preview: async (context, body) => preview(body, context),
    create: async (context, body) => { const checked = preview(body, context); return mutation(proposal({ id: body.proposalId, note: body.note, change: checked.change, beforePlan: checked.beforePlan, afterPlan: checked.afterPlan }, context)); },
    quote: async (context, id, body) => { const total = Number(body.lines.reduce((sum, line) => sum + (line.kind === "CREDIT" ? -1n : 1n) * BigInt(line.amountMinor), 0n));
      return mutation(proposal({ id, version: body.expectedVersion + 1, status: "QUOTED", quote: quote({ lines: body.lines, amountDifferenceMinor: total, settlement: total > 0 ? "PAYMENT_DUE" : total < 0 ? "CREDIT_DUE" : "NO_CHARGE", terms: body.terms, noChargeReason: body.noChargeReason ?? null }) }, context)); },
    approve: async (context, id, body) => mutation(proposal({ id, version: body.expectedVersion + 1, status: "APPROVED", quote: quote() }, context)),
    withdraw: async (context, id, body) => mutation(proposal({ id, version: body.expectedVersion + 1, status: "WITHDRAWN", withdrawalReason: body.reason }, context)), ...overrides };
}
async function mount(t, props = {}, Component = Panel) {
  const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
  const all = { ...scope, api: provider(), language: "es", ...props };
  t.after(async () => { await act(async () => root.unmount()); container.remove(); });
  await act(async () => root.render(createElement(Component, all)));
  return { container, root, props: all, Component,
    button: label => [...container.querySelectorAll("button")].find(element => element.textContent === label || element.getAttribute("aria-label") === label),
    field: label => [...container.querySelectorAll("input,textarea,select")].find(element => element.getAttribute("aria-label") === label) };
}
async function click(app, label) { const button = app.button(label); assert(button, `Missing button ${label}`); await act(async () => button.click()); }
async function change(element, value) {
  assert(element, "Missing field"); await act(async () => {
    if (element.tagName === "SELECT") { element.value = value; element.dispatchEvent(new dom.window.Event("change", { bubbles: true })); }
    else { const prototype = element.tagName === "TEXTAREA" ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, value); element.dispatchEvent(new dom.window.Event("input", { bubbles: true })); }
  });
}
async function render(app, props) { app.props = props; await act(async () => app.root.render(createElement(app.Component, props))); }
async function request(app) { await click(app, "Nueva solicitud"); await change(app.field("Reserva"), "booking-direct"); await change(app.field("Estadía de la reserva"), "stay-a"); await change(app.field("Nueva fecha de salida"), "2026-12-08"); }
async function openQuote(app) { await click(app, "Revisar proposal-one"); await click(app, "Preparar cotización"); }
async function fillQuote(app, amount = "150.10") { await change(app.field("Concepto 1"), "Noches adicionales"); await change(app.field("Importe (USD) 1"), amount); await change(app.field("Condiciones de la cotización"), "Tarifa acordada para el cambio."); }

test("API uses authenticated scoped no-store routes, exact command bodies and independent cursors", async t => {
  const calls = [], controller = new AbortController(); let response = workspace();
  t.mock.method(globalThis, "fetch", async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ ok: true, ...response }), { status: 200 }); });
  const client = createHotelStayProposalsApi("https://api.synthetic.invalid/");
  await client.workspace(scope, { bookingCursor: "booking-next", proposalCursor: "proposal-next" }, controller.signal);
  assert.match(calls[0].url, /\/api\/dashboard\/hotels\/hotel-one\/stay-proposals\?bookingCursor=booking-next&proposalCursor=proposal-next$/);
  assert.equal(calls[0].init.credentials, "include"); assert.equal(calls[0].init.cache, "no-store"); assert.equal(calls[0].init.signal, controller.signal);
  const body = command(); response = preview(body); await client.preview(scope, body, controller.signal);
  assert.equal(calls.at(-1).init.method, "POST"); assert.equal(calls.at(-1).init.headers["Content-Type"], "application/json"); assert.deepEqual(JSON.parse(calls.at(-1).init.body), body);
  response = mutation(proposal()); await client.create(scope, body); assert.deepEqual(JSON.parse(calls.at(-1).init.body), body);
  const approve = { commandId: "approve-one", expectedVersion: 2, quoteFingerprint: "a".repeat(64) };
  response = mutation(proposal({ version: 3, status: "APPROVED", quote: quote() })); await client.approve(scope, "proposal-one", approve);
  assert.match(calls.at(-1).url, /\/proposal-one\/approve$/); assert.deepEqual(JSON.parse(calls.at(-1).init.body), approve);
});

test("API rejects foreign nested scopes, extra scope keys, mismatched bookings and malformed quote totals", async t => {
  let response = workspace(); t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ ok: true, ...response })));
  const client = createHotelStayProposalsApi("https://api.synthetic.invalid");
  for (const alter of [value => { value.scope.hotelId = "other-hotel"; }, value => { value.scope.extra = true; },
    value => { value.configuration.scope.organizationId = "other-org"; }, value => { value.bookings[0].plan.scope.hotelId = "other-hotel"; },
    value => { value.proposals[0].proposal.afterPlan.scope.hotelId = "other-hotel"; }]) {
    response = workspace(); alter(response); await assert.rejects(client.workspace(scope), error => error instanceof HotelStayProposalsApiError && error.status === 403);
  }
  response = preview(); response.change.logicalStayId = "other-stay";
  await assert.rejects(client.preview(scope, command()), error => error.status === 502);
  response = mutation(proposal({ bookingId: "wrong-booking", beforePlan: { ...proposal().beforePlan, bookingId: "wrong-booking" }, afterPlan: { ...proposal().afterPlan, bookingId: "wrong-booking" } }));
  await assert.rejects(client.create(scope, command()), HotelStayProposalsApiError);
  response = workspace(); response.proposals[0] = { effectiveStatus: "QUOTED", proposal: proposal({ status: "QUOTED", quote: quote({ amountDifferenceMinor: 1 }) }) };
  await assert.rejects(client.workspace(scope), error => error.status === 502);
});

test("logical stay selection is independent of split room segments and preview is required before saving", async t => {
  const writes = [], checks = [], delegate = provider();
  const app = await mount(t, { api: provider({ preview: async (context, body) => { checks.push(structuredClone(body)); return preview(body, context); },
    create: async (...args) => { writes.push(structuredClone(args[1])); return delegate.create(...args); } }) });
  await request(app);
  assert.equal(app.field("Estadía de la reserva").options.length, 3, "Two logical stays plus placeholder; the three physical segments are not individual selections");
  assert.equal(app.field("Reserva").querySelector('option[value="booking-channel"]').disabled, true);
  assert.equal(app.button("Guardar solicitud").disabled, true); assert.equal(app.button("Actualizar solicitudes").disabled, true);
  await click(app, "Revisar disponibilidad"); assert.equal(app.button("Guardar solicitud").disabled, false);
  assert.match(app.container.textContent, /La solicitud no reserva estas habitaciones/);
  const comparison = app.container.querySelector('[aria-label="Revisión de la solicitud"]'); assert.match(comparison.textContent, /101/); assert.match(comparison.textContent, /102/); assert.doesNotMatch(comparison.textContent, /201/);
  await change(app.field("Nota para el hotel (opcional)"), "Dos noches adicionales"); assert.equal(app.button("Guardar solicitud").disabled, true);
  await click(app, "Revisar disponibilidad"); await click(app, "Guardar solicitud");
  assert.deepEqual(writes[0], checks[1]); assert.equal(writes[0].change.logicalStayId, "stay-a"); assert.equal(writes[0].change.expectedBookingVersion, 3);
  assert.equal(Object.hasOwn(writes[0].change, "requestId"), false); assert.equal(Object.hasOwn(writes[0], "organizationId"), false);
  assert.match(writes[0].commandId, /^[a-f\d-]{36}$/); assert.match(writes[0].proposalId, /^[a-f\d-]{36}$/);
  assert.match(app.container.textContent, /quedó guardada para revisión/); assert.equal(writes.length, 1);
});

test("room move preview preserves logical stay and sends the explicit category rate choice", async t => {
  const bodies = []; const app = await mount(t, { api: provider({ preview: async (context, body) => { bodies.push(body); return preview(body, context); } }) });
  await request(app); await change(app.field("Cambio solicitado"), "MOVE_ROOM"); await change(app.field("Cambio de habitación desde"), "2026-12-04");
  await change(app.field("Habitación propuesta"), "room201"); assert.equal(app.button("Revisar disponibilidad").disabled, true);
  assert.deepEqual([...app.field("Plan tarifario propuesto").options].map(option => option.value), ["", "suite-flex"]);
  await change(app.field("Plan tarifario propuesto"), "suite-flex"); await click(app, "Revisar disponibilidad");
  assert.deepEqual(bodies[0].change, { kind: "MOVE_ROOM", bookingId: "booking-direct", expectedBookingVersion: 3, logicalStayId: "stay-a", effectiveDate: "2026-12-04", roomId: "room201", ratePlanId: "suite-flex" });
});

test("manual quote handles exact cents, explicit credit lines and the delta rather than a booking total", async t => {
  const writes = [], delegate = provider(); const app = await mount(t, { api: provider({ quote: async (...args) => { writes.push(structuredClone(args[2])); return delegate.quote(...args); } }) });
  await openQuote(app); await fillQuote(app); await click(app, "Añadir concepto");
  await change(app.field("Concepto 2"), "Ajuste de cortesía"); await change(app.field("Tipo de ajuste 2"), "CREDIT"); await change(app.field("Importe (USD) 2"), "200,25");
  assert.match(app.container.textContent, /Crédito propuesto/); assert.match(app.container.textContent, /\$50\.15/); assert.match(app.container.textContent, /sólo al cambio solicitado/);
  await click(app, "Guardar cotización"); assert.equal(writes[0].lines[0].amountMinor, 15010); assert.equal(writes[0].lines[1].amountMinor, 20025); assert.equal(writes[0].expectedVersion, 1);
  assert.equal(Object.hasOwn(writes[0], "noChargeReason"), false); assert.equal(writes[0].validForMinutes, 60);
  assert.match(app.container.textContent, /La cotización quedó guardada/); assert.match(app.container.textContent, /\$50\.15/);
});

test("zero adjustment needs an explicit reason and precision limits never round a cent", async t => {
  const writes = [], delegate = provider(); const app = await mount(t, { api: provider({ quote: async (...args) => { writes.push(structuredClone(args[2])); return delegate.quote(...args); } }) });
  await openQuote(app); await fillQuote(app, "0.00"); assert.equal(app.button("Guardar cotización").disabled, true);
  await change(app.field("Motivo de la cotización sin cargo"), "Cambio de cortesía aprobado por recepción"); assert.equal(app.button("Guardar cotización").disabled, false);
  await change(app.field("Importe (USD) 1"), "90071992547409.91"); assert.equal(app.button("Guardar cotización").disabled, false); assert.match(app.container.textContent, /90,071,992,547,409\.91/);
  await change(app.field("Importe (USD) 1"), "90071992547409.92"); assert.equal(app.button("Guardar cotización").disabled, true);
  await change(app.field("Importe (USD) 1"), "1.001"); assert.equal(app.button("Guardar cotización").disabled, true);
  await change(app.field("Importe (USD) 1"), "0.00"); await click(app, "Guardar cotización");
  assert.equal(writes[0].noChargeReason, "Cambio de cortesía aprobado por recepción"); assert.equal(writes[0].lines[0].amountMinor, 0);
  assert.equal(formatStayMoney(Number.MAX_SAFE_INTEGER, "en"), "$90,071,992,547,409.91"); assert.equal(formatStayMoney(-1, "en"), "-$0.01");
});

test("an uncertain quote locks edits and retries its original command byte for byte", async t => {
  const writes = [], delegate = provider(); const app = await mount(t, { api: provider({ quote: async (...args) => {
    writes.push(structuredClone(args[2])); if (writes.length === 1) throw new TypeError("response lost"); return delegate.quote(...args);
  } }) });
  await openQuote(app); await fillQuote(app); await click(app, "Guardar cotización");
  assert.match(app.container.textContent, /No pudimos confirmar el guardado/); assert.equal(app.field("Importe (USD) 1").disabled, true);
  assert.equal(app.button("Cancelar").disabled, true); assert.equal(app.button("Actualizar solicitudes").disabled, true);
  await click(app, "Reintentar operación"); assert.deepEqual(writes[1], writes[0]); assert.equal(writes.length, 2); assert.equal(app.field("Importe (USD) 1"), undefined);
});

test("approval sends the reviewed version and fingerprint and does not execute the stay change", async t => {
  const writes = [], row = proposal({ status: "QUOTED", version: 2, quote: quote() }), delegate = provider();
  const app = await mount(t, { api: provider({ workspace: async () => workspace(scope, { proposals: [{ proposal: row, effectiveStatus: "QUOTED" }] }),
    approve: async (...args) => { writes.push(args[2]); return delegate.approve(...args); } }) });
  await click(app, "Revisar proposal-one"); await click(app, "Aprobar por el hotel");
  assert.equal(writes[0].expectedVersion, 2); assert.equal(writes[0].quoteFingerprint, "a".repeat(64));
  assert.match(app.container.textContent, /Aprobada por el hotel/); assert.match(app.container.textContent, /Las fechas y la habitación de la reserva se mantienen/);
  assert.equal(app.button("Aprobar por el hotel"), undefined); assert.equal(app.button("Nueva cotización"), undefined);
  assert.doesNotMatch(app.container.textContent, /Pago confirmado|Huésped aceptó|Enviar al huésped/); assert.equal(app.container.querySelectorAll("a").length, 0);
});

test("expired quotes can be replaced; stale requests can only be withdrawn", async t => {
  let state = "EXPIRED"; const writes = [], delegate = provider();
  const app = await mount(t, { api: provider({ workspace: async () => workspace(scope, { proposals: [{ effectiveStatus: state, proposal: proposal({ status: "QUOTED", version: 2, quote: quote({ expiresAt: "2026-01-01T00:00:00.000Z" }) }) }] }),
    withdraw: async (...args) => { writes.push(args[2]); return delegate.withdraw(...args); } }) });
  await click(app, "Revisar proposal-one"); assert(app.button("Nueva cotización")); assert.equal(app.button("Aprobar por el hotel"), undefined);
  state = "STALE"; await click(app, "Actualizar solicitudes"); await click(app, "Revisar proposal-one");
  assert.equal(app.button("Nueva cotización"), undefined); await click(app, "Retirar solicitud"); assert.equal(app.button("Confirmar retiro").disabled, true);
  await change(app.field("Motivo del retiro"), "El huésped conserva su estadía actual"); await click(app, "Confirmar retiro");
  assert.equal(writes[0].expectedVersion, 2); assert.equal(writes[0].reason, "El huésped conserva su estadía actual"); assert.match(app.container.textContent, /Retirada/);
});

test("the quote list and its open detail expire together without another request", async t => {
  let now = Date.parse(stamp), onTick;
  t.mock.method(Date, "now", () => now);
  t.mock.method(window, "setInterval", callback => { onTick = callback; return 1; });
  const row = proposal({ status: "QUOTED", version: 2, quote: quote({ expiresAt: new Date(now + 1000).toISOString() }) });
  const app = await mount(t, { api: provider({ workspace: async () => workspace(scope, { proposals: [{ proposal: row, effectiveStatus: "QUOTED" }] }) }) });
  await click(app, "Revisar proposal-one"); assert.equal(app.container.querySelectorAll(".pg-stay-status-quoted").length, 2);
  await act(async () => { now += 2000; onTick(); });
  assert.equal(app.container.querySelectorAll(".pg-stay-status-expired").length, 2); assert.equal(app.button("Aprobar por el hotel"), undefined);
});

test("organization or hotel changes abort a pending mutation and discard its late result", async t => {
  let finish, signal; const other = { organizationId: "org-other", hotelId: "hotel-other" };
  const app = await mount(t, { api: provider({ quote: async (_context, _id, _body, requestSignal) => { signal = requestSignal; return new Promise(resolve => { finish = resolve; }); } }) });
  await openQuote(app); await fillQuote(app); await click(app, "Guardar cotización");
  await render(app, { ...app.props, ...other, api: provider({ workspace: async context => workspace(context, { proposals: [], bookings: [] }) }) });
  assert.equal(signal.aborted, true); assert.doesNotMatch(app.container.textContent, /booking-direct|Solicitada en recepción/);
  await act(async () => finish(mutation(proposal({ version: 2, status: "QUOTED", quote: quote() }))));
  assert.doesNotMatch(app.container.textContent, /booking-direct|La cotización quedó guardada/); assert.match(app.container.textContent, /Todavía no hay solicitudes/);
});

test("a foreign workspace or access denial clears the current hotel data", async t => {
  const app = await mount(t, { api: provider({ workspace: async () => workspace({ ...scope, hotelId: "foreign" }) }) });
  assert.match(app.container.textContent, /no está disponible/); assert.doesNotMatch(app.container.textContent, /booking-direct/);
  await render(app, { ...app.props, api: provider({ approve: async () => { throw new HotelStayProposalsApiError(403, "PRIVATE_DIAGNOSTIC"); },
    workspace: async () => workspace(scope, { proposals: [{ effectiveStatus: "QUOTED", proposal: proposal({ status: "QUOTED", version: 2, quote: quote() }) }] }) }) });
  await click(app, "Revisar proposal-one"); await click(app, "Aprobar por el hotel");
  assert.match(app.container.textContent, /no está disponible/); assert.doesNotMatch(app.container.textContent, /booking-direct|PRIVATE_DIAGNOSTIC/);
});

test("version conflicts require refresh and booking and proposal paging keep their own cursors", async t => {
  const queries = [], app = await mount(t, { api: provider({ workspace: async (context, cursors) => { queries.push({ ...cursors }); return workspace(context, { nextBookingCursor: "booking-next", nextProposalCursor: "proposal-next" }); },
    quote: async () => { throw new HotelStayProposalsApiError(409, "VERSION_MISMATCH"); } }) });
  await click(app, "Siguientes reservas"); await click(app, "Siguientes solicitudes");
  assert.deepEqual(queries.at(-1), { bookingCursor: "booking-next", proposalCursor: "proposal-next" });
  await openQuote(app); await fillQuote(app); await click(app, "Guardar cotización");
  assert.match(app.container.textContent, /Actualiza la información antes de continuar/); assert.equal(app.button("Guardar cotización").disabled, true);
  assert.equal(app.button("Actualizar solicitudes").disabled, false); await click(app, "Actualizar solicitudes"); assert.equal(app.field("Importe (USD) 1"), undefined);
});

test("empty preparation and English UI remain truthful, including date-only calendar values", async t => {
  const app = await mount(t, { language: "en", api: provider({ workspace: async context => workspace(context, { readiness: "NOT_PROMOTED", inventoryRevision: null, configuration: null, bookings: [], proposals: [] }) }) });
  assert.match(app.container.textContent, /preparing this hotel’s inventory/); assert.equal(app.button("New request"), undefined); assert.doesNotMatch(app.container.textContent, /Nueva solicitud/);
  await render(app, { ...app.props, api: provider() }); await click(app, "New request"); assert(app.field("Stay within the reservation"));
  assert.match(formatStayDate("2026-12-01", "en"), /Dec 1, 2026/);
});

test("HotelDetail preserves owner scope while the manual stay proposal entry stays disconnected", async t => {
  const requests = [], room = booking().plan.logicalStays[0].segments[0];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    return new Response(JSON.stringify({ ok: false, error: "UNEXPECTED_DEFAULT_WORKSPACE_REQUEST" }), { status: 500 });
  });
  const item = { id: scope.hotelId, organization: { id: scope.organizationId, name: "Cuenta hotel" }, status: "PENDING_CONNECTIONS", version: 1,
    profile: { name: "Hotel de prueba", address1: "Calle ejemplo", city: "San Juan", region: "PR", postalCode: "00901", country: "Puerto Rico", timezone: "America/Puerto_Rico", checkInTime: "15:00", checkOutTime: "11:00" },
    categories: [{ key: room.categoryId, name: "Doble estándar", capacity: 2 }], rooms: [{ key: room.roomId, label: "101", categoryKey: room.categoryId, floor: "1" }], createdAt: stamp, updatedAt: stamp };
  const app = await mount(t, { id: scope.hotelId, api: { read: async () => item } }, HotelDetail);
  assert.match(app.container.textContent, /Hotel de prueba/);
  assert.equal(app.container.querySelectorAll(".pg-owner-rooms tbody tr").length, 1);
  assert.equal(app.container.querySelector('section[aria-label="Cambios de estadía"]'), null);
  assert.doesNotMatch(app.container.textContent, /Nueva solicitud|Preparar cotización|Aprobar por el hotel/);
  assert.deepEqual(requests, []);
  for (const foreign of [{ ...item, id: "hotel-other" }, { ...item, organization: { ...item.organization, id: "org-other" } }]) {
    await render(app, { ...app.props, api: { read: async () => foreign } });
    assert.deepEqual(requests, []); assert.equal(app.container.querySelector('section[aria-label="Cambios de estadía"]'), null);
    assert.doesNotMatch(app.container.textContent, /Hotel de prueba|booking-direct/);
  }
  let finish, requestSignal;
  await render(app, { ...app.props, api: { read: async (_id, signal) => { requestSignal = signal; return new Promise(resolve => { finish = resolve; }); } } });
  const other = { organizationId: "org-other", hotelId: "hotel-other" }, otherItem = { ...item, id: other.hotelId, organization: { id: other.organizationId, name: "Other account" }, profile: { ...item.profile, name: "Other hotel" } };
  await render(app, { ...app.props, id: other.hotelId, organizationId: other.organizationId, api: { read: async () => otherItem } });
  assert.equal(requestSignal.aborted, true); assert.match(app.container.textContent, /Other hotel/);
  await act(async () => finish(item)); assert.doesNotMatch(app.container.textContent, /Hotel de prueba|booking-direct/);
  assert.deepEqual(requests, []);
});

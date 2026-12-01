import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://dashboard.synthetic.invalid/" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const data = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
function compile(file, imports = {}) {
  let code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText.replaceAll("import.meta.env.DEV", "true").replaceAll("import.meta.env.VITE_API_BASE", '"https://api.synthetic.invalid"')
    .replace('import "./HotelsPage.css";', "");
  for (const name of ["react", "react/jsx-runtime", ...Object.keys(imports)]) code = code.replaceAll(JSON.stringify(name), JSON.stringify(imports[name] ?? import.meta.resolve(name)));
  return data(code);
}
const adminApiUrl = compile("../../api/adminHotelSetups.ts");
const { HotelSetupApiError } = await import(adminApiUrl);
const { default: OwnerPanel } = await import(compile("../admin/HotelOwnerAccessPanel.tsx", { "../../api/adminHotelSetups": adminApiUrl }));
const hotelsApiUrl = compile("../../api/hotels.ts");
const { createHotelsApi, HotelsApiError } = await import(hotelsApiUrl);
const simpleRouter = data(`import {createElement} from ${JSON.stringify(import.meta.resolve("react"))};export const Link=({to,children,...props})=>createElement('a',{href:to,...props},children);export const useParams=()=>({});`);
const ownerBridge = data("export const state={orgId:'org'};");
const { state: ownerState } = await import(ownerBridge);
const { HotelDetail, default: OwnerPage } = await import(compile("./HotelsPage.tsx", { "react-router-dom": simpleRouter, "../../api/hotels": hotelsApiUrl,
  "./HotelBillingPanel": data("export default function BillingPanel(){return null;}"),
  "./HotelGuestRegisterPanel": data("export default function RegisterPanel(){return null;}"),
  "../../auth/AuthProvider": data(`import {state} from ${JSON.stringify(ownerBridge)};export const useAuth=()=>({user:{orgId:state.orgId}});`) }));
async function mount(t, component, props = {}) {
  const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); container.remove(); });
  await act(async () => root.render(createElement(component, props)));
  return { container, root, button: name => [...container.querySelectorAll("button")].find(button => button.textContent === name) };
}
async function click(app, label) { assert(app.button(label), `Missing ${label}`); await act(async () => app.button(label).click()); }
async function input(element, value) {
  await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(element, value); element.dispatchEvent(new dom.window.Event("input", { bubbles: true })); });
}
const token = "A".repeat(43);
const pendingInvitation = { id: "invite", createdAt: "2026-11-30T12:00:00Z", expiresAt: "2026-12-03T12:00:00Z", acceptedAt: null, revokedAt: null };
function setup() { return { id: "hotel", organization: { id: "org", name: "Cuenta completa", slug: "cuenta" }, profile: { name: "Hotel de prueba", ownerEmail: "owner@example.invalid" },
  categories: [], rooms: [], status: "PENDING_CONNECTIONS", version: 1, validationIssues: [], activity: [], createdAt: "2026-11-30T12:00:00Z", updatedAt: "2026-11-30T12:00:00Z" }; }
async function panel(t, overrides = {}, initialState = "INVITABLE") {
  let current = setup(), access = { state: initialState, email: current.profile.ownerEmail }; const calls = [];
  const api = { ownerAccess: async () => access, read: async () => current,
    inviteOwner: async (id, version) => { calls.push(["invite", id, version]); current = { ...current, version: version + 1 }; access = { ...access, state: "PENDING", invitation: pendingInvitation }; return { item: current, access, token }; },
    revokeOwnerInvitation: async (id, invitationId, version) => { calls.push(["revoke", id, invitationId, version]); current = { ...current, version: version + 1 }; access = { ...access, state: "REVOKED" }; return { item: current, access }; },
    ...overrides };
  function Host() { const [item, setItem] = useState(current); return createElement(OwnerPanel, { item, api, language: "es", disabled: false, onBusy: () => {}, onChanged: setItem }); }
  return { ...(await mount(t, Host)), calls };
}
test("owner invitation shows account-wide scope, advances versions and explicitly replaces/revokes links", async t => {
  const app = await panel(t);
  assert.match(app.container.textContent, /administrador de toda la cuenta/);
  assert.match(app.container.textContent, /Cuenta completa/);
  await click(app, "Crear enlace de propietario");
  const link = app.container.querySelector("input[readonly]"); assert(link);
  assert.match(link.value, /organization-invitation\?lang=es#token=/);
  assert.match(app.container.textContent, /no se envía ningún correo automáticamente/);
  await click(app, "Crear enlace nuevo"); await click(app, "Revocar enlace");
  assert.deepEqual(app.calls, [["invite", "hotel", 1], ["invite", "hotel", 2], ["revoke", "hotel", "invite", 3]]);
  assert.equal(app.container.querySelector("input[readonly]"), null);
  assert.match(app.container.textContent, /fue revocada/);
});
test("lost invitation response blocks retries until explicit refresh, then offers replacement", async t => {
  let state = "INVITABLE", writes = 0;
  const app = await panel(t, { ownerAccess: async () => ({ state, email: "owner@example.invalid", ...(state === "PENDING" ? { invitation: pendingInvitation } : {}) }),
    inviteOwner: async () => { writes++; state = "PENDING"; throw new TypeError("lost response"); } });
  await click(app, "Crear enlace de propietario");
  assert.equal(app.button("Crear enlace de propietario").disabled, true); assert.equal(writes, 1);
  assert.match(app.container.textContent, /Actualiza el acceso/);
  await click(app, "Actualizar acceso");
  assert.equal(app.button("Crear enlace nuevo").disabled, false); assert.equal(writes, 1);
});
test("existing-owner and account-conflict states never offer promotion or a reset", async t => {
  for (const state of ["HAS_ACCESS", "ACCOUNT_CONFLICT", "NOT_READY"]) {
    const app = await panel(t, {}, state);
    assert.equal(app.button("Crear enlace de propietario"), undefined);
    assert.equal(app.button("Crear enlace nuevo"), undefined);
    assert.equal(app.calls.length, 0);
  }
});
test("changed owner/version cannot reuse an earlier invitation eligibility snapshot after a failed reload", async t => {
  let changeItem, requests = 0;
  const api = { ownerAccess: async () => { requests++; if (requests > 1) throw new Error("unavailable"); return { state: "INVITABLE", email: "first@example.invalid" }; } };
  function Host() { const [item, setItem] = useState({ ...setup(), profile: { name: "Hotel", ownerEmail: "first@example.invalid" } }); changeItem = setItem;
    return createElement(OwnerPanel, { item, api, language: "es", disabled: false, onBusy: () => {}, onChanged: setItem }); }
  const app = await mount(t, Host); assert.equal(app.button("Crear enlace de propietario").disabled, false);
  await act(async () => changeItem({ ...setup(), version: 2, profile: { name: "Hotel", ownerEmail: "second@example.invalid" } }));
  assert.equal(app.button("Crear enlace de propietario"), undefined); assert.doesNotMatch(app.container.textContent, /first@example/);
  assert.match(app.container.textContent, /No pudimos consultar/);
});
test("owner workspace renders only its safe DTO and clears details on denied refresh", async t => {
  let denied = false;
  const hotel = { ...setup(), organization: { id: "org", name: "Cuenta" }, profile: { name: "Hotel", address1: "Dirección", city: "San Juan", region: null, postalCode: null,
    country: "Puerto Rico", timezone: "America/Puerto_Rico", checkInTime: "15:00", checkOutTime: "11:00" }, categories: [{ key: "category", name: "Doble", capacity: 2 }], rooms: [{ key: "room", label: "101", categoryKey: "category", floor: "1" }] };
  const app = await mount(t, HotelDetail, { id: "hotel", organizationId: "org", language: "es", api: { read: async () => { if (denied) throw new HotelsApiError(404); return hotel; } } });
  assert.match(app.container.textContent, /todavía no están activados/); assert.match(app.container.textContent, /Doble/);
  assert.doesNotMatch(app.container.textContent, /owner@example|Historial|Invitación/); assert.equal(app.container.querySelector("form"), null);
  denied = true; await click(app, "Actualizar"); assert.match(app.container.textContent, /no está disponible en tu cuenta/); assert.equal(app.container.querySelector("table"), null);
});
test("owner API uses session scope, encoded paths and authenticated no-store reads", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { requests.push({ url, init }); return { ok: true, status: 200, json: async () => ({ ok: true, items: [], nextCursor: null }) }; });
  const api = createHotelsApi("https://api.synthetic.invalid"); await api.list("cursor/value");
  assert.match(requests[0].url, /cursor=cursor%2Fvalue/); assert.doesNotMatch(requests[0].url, /organization|orgId/);
  assert.equal(requests[0].init.credentials, "include"); assert.equal(requests[0].init.cache, "no-store");
  t.mock.method(globalThis, "fetch", async () => ({ ok: false, status: 403, json: async () => ({ ok: false }) }));
  await assert.rejects(api.read("other/hotel"), error => error instanceof HotelsApiError && error.status === 403);
});
test("an organization switch removes the former hotel's list immediately and aborts its request scope", async t => {
  ownerState.orgId = "org-a"; let finish; const signals = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    signals.push(init.signal);
    const payload = name => ({ ok: true, items: [{ id: name, name, status: "PREPARING", categoryCount: 1, roomCount: 1, updatedAt: "2026-11-30T12:00:00Z" }], nextCursor: null });
    if (ownerState.orgId === "org-a") return { ok: true, status: 200, json: async () => payload("Hotel organization A") };
    return new Promise(resolve => { finish = () => resolve({ ok: true, status: 200, json: async () => payload("Hotel organization B") }); });
  });
  const app = await mount(t, OwnerPage); assert.match(app.container.textContent, /Hotel organization A/);
  ownerState.orgId = "org-b"; await act(async () => app.root.render(createElement(OwnerPage)));
  assert.doesNotMatch(app.container.textContent, /Hotel organization A/); assert.equal(signals[0].aborted, true);
  await act(async () => finish()); assert.match(app.container.textContent, /Hotel organization B/);
});

const bridge = data("export const state={context:undefined,role:'ORG_ADMIN',mfa:false,properties:[],navigation:[],propertyReads:0,refreshes:0};");
const { state } = await import(bridge);
const loginRouter = data(`import {state} from ${JSON.stringify(bridge)}; export const useNavigate=()=> (...args)=>state.navigation.push(args); export const useLocation=()=>({search:''}); export const Link=()=>null;`);
const loginApi = data(`import {state} from ${JSON.stringify(bridge)};const user=()=>({id:'owner',email:'owner@example.invalid',orgId:'org',role:state.role,hotelWorkspace:state.context});export async function login(){return state.mfa?{mfaRequired:true,challengeToken:'test',destination:'test',expiresAt:new Date(Date.now()+300000).toISOString(),resendAfterSeconds:30}:{ok:true,user:user()};}export async function verifyLoginMfa(){return {ok:true,user:user()};}export async function resendLoginMfa(){throw Error('unused');}`);
const auth = data(`import {state} from ${JSON.stringify(bridge)};export const useAuth=()=>({refresh:async()=>{state.refreshes++;}});`);
const properties = data(`import {state} from ${JSON.stringify(bridge)};export async function fetchProperties(){state.propertyReads++;return {items:state.properties};}`);
const brand = data("export const useBrand=()=>({brand:{kind:'PIN_GO_STANDARD',displayName:'Pin&Go'},isCustomBrand:false});");
const { default: Login } = await import(compile("../LoginPage.tsx", { "react-router-dom": loginRouter, "../api/auth": loginApi, "../api/properties": properties,
  "../auth/AuthProvider": auth, "../auth/sessionExpiry": compile("../../auth/sessionExpiry.ts"), "../auth/loginError": compile("../../auth/loginError.ts"), "../branding/BrandProvider": brand }));
test("password and MFA login send hotel-only owners directly to hotels without property discovery", async t => {
  for (const mfa of [false, true]) {
    Object.assign(state, { context: { mode: "HOTEL_ONLY", hotelCount: 1 }, role: "ORG_ADMIN", mfa, properties: [], navigation: [], propertyReads: 0, refreshes: 0 });
    const app = await mount(t, Login);
    const submit = async () => act(async () => app.container.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    await submit();
    if (mfa) { assert.equal(state.navigation.length, 0); assert.equal(state.refreshes, 0); await input(app.container.querySelector('input[autocomplete="one-time-code"]'), "123456"); await submit(); }
    assert.deepEqual(state.navigation, [["/hotels", { replace: true }]]); assert.equal(state.propertyReads, 0); assert.equal(state.refreshes, 1);
  }
});
test("mixed, ordinary empty-property and cleaner login destinations stay unchanged", async t => {
  for (const scenario of [
    { context: { mode: "MIXED", hotelCount: 1 }, role: "ORG_ADMIN", properties: [{}], path: "/overview", reads: 1 },
    { context: undefined, role: "ORG_ADMIN", properties: [], path: "/onboarding/property", reads: 1 },
    { context: undefined, role: "CLEANER", properties: [], path: "/my-cleanings", reads: 0 },
  ]) {
    Object.assign(state, { ...scenario, mfa: false, navigation: [], propertyReads: 0, refreshes: 0 });
    const app = await mount(t, Login); await act(async () => app.container.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(state.navigation[0][0], scenario.path); assert.equal(state.propertyReads, scenario.reads);
  }
});

const invitationApiUrl = compile("../../api/organizationInvitations.ts");
const { default: Invitation } = await import(compile("../auth/OrganizationInvitationPage.tsx", {
  "react-router-dom": simpleRouter, "../../api/organizationInvitations": invitationApiUrl, "../../branding/BrandProvider": brand,
}));
test("hotel invitation removes the fragment, supports retry503 and creates credentials without auto-login", async t => {
  window.history.replaceState(null, "", `/organization-invitation?lang=es#token=${token}`);
  const calls = []; let fail = true;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    const inspect = url.endsWith("/inspect");
    if (!inspect && fail) return { ok: false, status: 503, json: async () => ({ error: "ORGANIZATION_INVITATION_RETRY_REQUIRED" }) };
    return { ok: true, status: 200, json: async () => ({ ok: true, data: inspect
      ? { organizationName: "Cuenta hotel", ownerEmailHint: "o***@example.invalid", expiresAt: "2026-12-03T12:00:00Z", hotel: { name: "Hotel de prueba" } }
      : { organizationId: "org", acceptedAt: "2026-11-30T12:00:00Z", user: { id: "owner", organizationId: "org", email: "owner@example.invalid", fullName: "Persona Dueña", role: "ORG_ADMIN", isActive: true, createdAt: "2026-11-30T12:00:00Z" } } }) };
  });
  const app = await mount(t, Invitation); assert.equal(window.location.hash, ""); assert.match(app.container.textContent, /Hotel de prueba/);
  await input(app.container.querySelector('input[type="text"]'), "Persona Dueña");
  for (const field of app.container.querySelectorAll('input[type="password"]')) await input(field, "Synthetic-Example-92!");
  await click(app, "Crear cuenta de propietario"); assert.match(app.container.textContent, /de forma segura/); assert.equal(app.container.querySelectorAll('input[type="password"]').length, 2);
  fail = false; await click(app, "Crear cuenta de propietario"); assert.match(app.container.textContent, /continúa en preparación/);
  assert.equal(app.container.querySelector("a").getAttribute("href"), "/login");
  assert.equal(app.container.querySelectorAll('input[type="password"]').length, 0);
  assert(calls.every(call => call.url.includes("/api/public/organization-invitations/")));
  assert.deepEqual(Object.keys(calls.at(-1).body).sort(), ["fullName", "password", "token"]);
});
test("generic invitation keeps English default and does not invent hotel context", async t => {
  window.history.replaceState(null, "", `/organization-invitation#token=${token}`);
  t.mock.method(globalThis, "fetch", async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: { organizationName: "Existing brand", ownerEmailHint: "o***@example.invalid", expiresAt: "2026-12-03T12:00:00Z" } }) }));
  const app = await mount(t, Invitation); assert.match(app.container.textContent, /Create your owner account/); assert.doesNotMatch(app.container.textContent, /Hotel in preparation/);
});

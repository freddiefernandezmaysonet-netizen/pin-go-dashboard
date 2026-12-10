import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const authApi = fs.readFileSync(new URL("../api/auth.ts", import.meta.url), "utf8");
const apiClient = fs.readFileSync(new URL("../api/client.ts", import.meta.url), "utf8");
const authProvider = fs.readFileSync(new URL("./AuthProvider.tsx", import.meta.url), "utf8");
const loginPage = fs.readFileSync(new URL("../pages/LoginPage.tsx", import.meta.url), "utf8");
const sessionExpiry = fs.readFileSync(new URL("./sessionExpiry.ts", import.meta.url), "utf8");

test("E8B UI maps server session errors to explicit login reasons", () => {
  assert.match(sessionExpiry, /SESSION_EXPIRED/);
  assert.match(sessionExpiry, /session_expired/);
  assert.match(sessionExpiry, /SESSION_REAUTH_REQUIRED/);
  assert.match(sessionExpiry, /reauth_required/);
});

test("E8B dashboard sends activity only through the dedicated endpoint", () => {
  assert.match(authApi, /export async function signalSessionActivity/);
  assert.match(authApi, /\/auth\/session\/activity/);
  assert.match(authApi, /res\.status === 404/);
  assert.match(authProvider, /signalSessionActivity/);
  assert.match(authProvider, /SESSION_ACTIVITY_SIGNAL_INTERVAL_MS/);
});

test("E8B activity is event-driven and never kept alive by a timer", () => {
  assert.match(authProvider, /pointerdown/);
  assert.match(authProvider, /touchstart/);
  assert.match(authProvider, /keydown/);
  assert.match(authProvider, /visibilitychange/);
  assert.doesNotMatch(authProvider, /setInterval/);
});

test("E8B shared API client preserves session-expiry reason", () => {
  assert.match(apiClient, /loginPathForSessionError/);
  assert.match(apiClient, /res\.clone\(\)\.json/);
  assert.match(apiClient, /window\.location\.href/);
});

test("E8B login explains expiration and security reauthentication bilingually", () => {
  assert.match(loginPage, /sessionNoticeFromSearch/);
  assert.match(loginPage, /role="status"/);
  assert.match(sessionExpiry, /Tu sesión expiró por seguridad/);
  assert.match(sessionExpiry, /Your session expired for security/);
  assert.match(sessionExpiry, /Actualizamos la seguridad de tu sesión/);
  assert.match(sessionExpiry, /We updated your session security/);
});

test("E8B UI preserves the certified MFA flow", () => {
  assert.match(loginPage, /verifyLoginMfa/);
  assert.match(loginPage, /resendLoginMfa/);
  assert.match(loginPage, /Trust this device for 30 days/);
  assert.match(authApi, /\/auth\/mfa\/verify/);
  assert.match(authApi, /\/auth\/mfa\/resend/);
});

// Protected link return integration coverage within the certified auth surface.
{

const { readFileSync } = await import("node:fs");

const { default: ts } = await import("typescript");
const { JSDOM } = await import("jsdom");
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://synthetic.test/login" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const data = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
function compile(path, imports = {}) {
  let code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  for (const name of ["react", "react/jsx-runtime", ...Object.keys(imports)]) code = code.replaceAll(JSON.stringify(name), JSON.stringify(imports[name] ?? import.meta.resolve(name)));
  return data(code);
}
const helperUrl = compile("./sessionExpiry.ts");
const helper = await import(helperUrl);
const destination = "/pin-ai/incidents/GI-012345ABCDEF";
const reservation = "/reservations/cmxddqkpq0000oajy55fxfyui";
test("only exact incident and reservation destinations survive login; duplicate and external targets are rejected", () => {
  assert.equal(helper.protectedReturnFromSearch(`?returnTo=${encodeURIComponent(destination)}`), destination);
  assert.equal(helper.protectedLoginPath("/login?reason=session_expired", destination), `/login?reason=session_expired&returnTo=${encodeURIComponent(destination)}`);
  for (const base of ["/login", "/login?reason=session_expired"]) {
    assert.equal(helper.protectedReturnFromSearch(new URL(helper.protectedLoginPath(base, reservation), "https://fixture.invalid").search), reservation);
  }
  for (const bad of [`${reservation}\n`, `${reservation}?x=1`, `${reservation}#x`, `${reservation}/edit`, "/reservations/000086", `/reservations/%63${reservation.slice(15)}`,"https://evil.test", "//evil.test", "/overview", `${destination}?x=1`, `${destination}#x`, `${destination}/..`, "/pin-ai/incidents/GI-INVALID", "%2Fpin-ai%2Fincidents%2FGI-012345ABCDEF"]) {
    assert.equal(helper.protectedReturnFromSearch(`?returnTo=${encodeURIComponent(bad)}`), null);
  }
  assert.equal(helper.protectedReturnFromSearch(`?returnTo=${destination}&returnTo=${destination}`), null);
  assert.equal(helper.protectedLoginPath("/login", "/overview"), "/login");
});
const bridgeUrl = data(`export const state = { search: '', pathname: "", sessionError: null, mfa: false, fail: false, navigation: [], refreshes: 0, propertyReads: 0, role: 'ORG_ADMIN' };`);
const { state } = await import(bridgeUrl);
const router = data(`import {state} from ${JSON.stringify(bridgeUrl)}; export const useNavigate=()=> (...args)=>state.navigation.push(args); export const useLocation=()=>({search:state.search, pathname:state.pathname}); export const Link=()=>null; export function Navigate(p) {state.navigation.push([p.to,{replace:p.replace}]); return null;}`);
const api = data(`import {state} from ${JSON.stringify(bridgeUrl)}; export async function login(){ if(state.fail) throw Error('bad'); return state.mfa ? {mfaRequired:true,challengeToken:'synthetic',destination:'test',expiresAt:new Date(Date.now()+300000).toISOString(),resendAfterSeconds:30} : {ok:true,user:{id:"user",orgId:"org",email:"a@example.com",role:state.role}}; } export async function verifyLoginMfa(){if(state.fail)throw Error('MFA_INVALID_CODE');return {ok:true,user:{id:"user",orgId:"org",email:"a@example.com",role:state.role}};} export async function resendLoginMfa(){throw Error('unused');} export async function logout(){throw Error('unused');}`);
const auth = data(`import {state} from ${JSON.stringify(bridgeUrl)}; export const useAuth=()=>({loading:false,user:null,sessionError:state.sessionError,refresh:async()=>{state.refreshes++;}});`);
const properties = data(`import {state} from ${JSON.stringify(bridgeUrl)}; export async function fetchProperties(){state.propertyReads++;return {items:[{}]};}`);
const brand = data(`export const useBrand=()=>({brand:{kind:'PIN_GO',displayName:'Pin&Go'},isCustomBrand:false});`);
const { default: Login } = await import(compile("../pages/LoginPage.tsx", { "react-router-dom":router, "../api/auth":api, "../api/properties":properties,
  "../auth/loginError":compile("./loginError.ts"), "../auth/AuthProvider":auth, "../auth/sessionExpiry":compile("./sessionExpiry.ts"), "../branding/BrandProvider":brand }));
const { RequireAuth } = await import(compile("./RequireAuth.tsx", { "react-router-dom":router, "../api/auth":api,
  "./AuthProvider":auth, "./sessionExpiry":helperUrl, "../branding/BrandProvider":brand }));

test("opening the reservation link signed out or expired goes to login with only the reservation pathname", async () => {
  for (const [error, reason] of [[null, null], ["SESSION_EXPIRED", "session_expired"]]) {
    Object.assign(state, { pathname:reservation, search:"?discard=this", sessionError:error, navigation:[] });
    const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
    try {
      await act(async()=>root.render(createElement(RequireAuth, {children:createElement("p",null,"private reservation")})));
      assert.equal(el.textContent,"");
      assert.equal(state.navigation.length,1);
      const [target, options]=state.navigation[0];
      const url=new URL(target, "https://synthetic.test");
      assert.equal(url.pathname,"/login");
      assert.deepEqual(options,{replace:true});
      assert.equal(url.searchParams.get("returnTo"),reservation);
      assert.equal(url.searchParams.get("reason"),reason);
      assert.equal(url.searchParams.has("discard"),false);
    } finally {await act(async()=>root.unmount());el.remove();}
  }
});
test("actual login and MFA preserve incident and reservation destinations, and failures never navigate", async () => {
  for (const destination of ["/pin-ai/incidents/GI-012345ABCDEF", reservation]) for (const mfa of [false, true]) {
    Object.assign(state, { role:"ORG_ADMIN", search:`?returnTo=${encodeURIComponent(destination)}`,mfa,fail:false,navigation:[],refreshes:0,propertyReads:0 });
    const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
    try {
      await act(async()=>root.render(createElement(Login)));
      const submit=async()=>{await act(async()=>el.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));};
      if (!mfa) {state.fail=true;await submit();assert.equal(state.navigation.length,0);state.fail=false;}
      await submit();
      if(mfa){
        assert.equal(state.navigation.length,0);
        assert.equal(state.refreshes,0, "MFA challenge must not refresh the authenticated session");
        const code=el.querySelector('input[autocomplete="one-time-code"]');assert.ok(code);
        await act(async()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(code,'123456');code.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
        state.fail=true;await submit();assert.equal(state.navigation.length,0);assert.equal(state.refreshes,0, "invalid OTP must not refresh the session");state.fail=false;await submit();
      }
      assert.deepEqual(state.navigation,[[destination,{replace:true}]]);assert.equal(state.refreshes,1);assert.equal(state.propertyReads,0);
    } finally {await act(async()=>root.unmount());el.remove();}
  }
});

test("cleaner login ignores host reservation destination and never fetches properties", async () => {
  Object.assign(state,{role:"CLEANER",search:`?returnTo=${encodeURIComponent(reservation)}`,mfa:false,fail:false,navigation:[],refreshes:0,propertyReads:0});
  const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
  try {
    await act(async()=>root.render(createElement(Login)));
    await act(async()=>el.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));
    assert.deepEqual(state.navigation,[["/my-cleanings",{replace:true}]]);
    assert.equal(state.propertyReads,0);
  } finally {await act(async()=>root.unmount());el.remove();}
});

}

 test("login distinguishes transport and HTTP failures without mislabeling unrelated failures", async () => {
  const ts = (await import("typescript")).default;
  const source = fs.readFileSync(new URL("./loginError.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  const {LoginRequestError,loginErrorMessage}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
  for (const [status,message] of [[0,"No se pudo conectar"],[401,"Verifica tu correo"],[403,"Acceso no permitido"],[429,"Demasiados intentos"],[500,"No pudimos completar"]]) {
    assert.ok(loginErrorMessage(new LoginRequestError(status)).includes(message));
  }
  for (const error of [new Error("LOGIN_USER_MISSING"),new TypeError("Failed to fetch"),null]) assert.ok(!loginErrorMessage(error).includes("contraseña"));
});

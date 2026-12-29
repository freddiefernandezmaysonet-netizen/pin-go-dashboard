import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://dashboard.example.test" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
function module(file, replacements = {}) {
  let source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText.replaceAll("import.meta.env.VITE_API_BASE", '"https://api.example.test"').replaceAll("import.meta.env.VITE_PIN_AI_MONTHLY_MEMBERSHIP_ENABLED", '"false"');
  for (const name of ["react", "react/jsx-runtime", "@tanstack/react-query", ...Object.keys(replacements)]) {
    source = source.replaceAll(JSON.stringify(name), JSON.stringify(replacements[name] ?? import.meta.resolve(name)));
  }
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}
const api = module("../../api/pinAIActivation.ts", { "../auth/sessionExpiry": module("../../auth/sessionExpiry.ts") });
const monthly=module("./PinAIMonthlySettingsCard.tsx", { "../../api/pinAIActivation": api });
const { PinAIMonthlySettingsCard,monthlyPinAIStatus } = await import(monthly);
const { PinAISettingsCard } = await import(module("./PinAISettingsCard.tsx", { "../../api/pinAIActivation": api, "./PinAIMonthlySettingsCard":monthly }));
test("new Pin AI host and administrator surfaces use English without browser language detection", () => {
  for (const file of ["./PinAISettingsCard.tsx", "./PinAIBillingCard.tsx", "../../pages/admin/AdminPinAIActivationPage.tsx"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /[áéíóúñ¿¡]/i);
    assert.doesNotMatch(source, /navigator\.language|useTranslation|setLocale/);
  }
  const admin = readFileSync(new URL("../../pages/admin/AdminPinAIActivationPage.tsx", import.meta.url), "utf8");
  assert.match(admin, /Pin AI · Organization enablement/);
  assert.match(admin, /Confirm change/);
  assert.match(admin, /USD \$1\.00 fee per reservation from any source/);
});
async function settle(check) {
  for (let n = 0; n < 100; n++) { if (check()) return; await act(async () => { await new Promise(r => setTimeout(r, 5)); }); }
  assert.fail("UI did not settle");
}
async function mount(t, { organizationEnabled = true, saveFails = false, saveError = "PIN_AI_ACTIVATION_CONFLICT",
  acceptedVersion = null, acceptedAt = null, exempt, hybrid = false } = {}) {
  let data = { ok: true, propertyId: "property-a", name: "Synthetic", enabled: false, revision: 0,
    billing: { version: hybrid ? "pin-ai-hybrid-usd-1-reservation-v2" : "pin-ai-connect-usd-1-reservation-v1", ...(hybrid ? { collectionMethod: "DIRECT_APPLICATION_FEE_OR_MEMBERSHIP" } : {}), amountCents: 100, currency: "USD", acceptedVersion, acceptedAt, collectionReady: false, ...(exempt === undefined ? {} : { exempt }) },
    organization: { enabled: organizationEnabled, revision: 1 }, state: "DISABLED" };
  const writes = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /\/properties\/property-a\/pin-ai-settings$/);
    assert.equal(init.credentials, "include"); assert.equal(init.cache, "no-store");
    if (init.method === "PUT") {
      const body = JSON.parse(init.body); writes.push(body);
      if (saveFails) return new Response(JSON.stringify({ ok: false, error: saveError }), { status: 409 });
      data = { ...data, enabled: body.enabled, revision: 1, state: "PENDING_ACTIVATION" };
    }
    return new Response(JSON.stringify(data));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const container = document.createElement("div"); document.body.append(container);
  const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); client.clear(); container.remove(); });
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(PinAISettingsCard, { propertyId: "property-a" }))));
  await settle(() => container.querySelector('input[type="checkbox"]'));
  const button = text => [...container.querySelectorAll("button")].find(b => b.textContent.includes(text));
  return { container, writes, button, toggle: () => container.querySelector('input[type="checkbox"]') };
}
test("host cannot enable a property before the organization is granted", async t => {
  const h = await mount(t, { organizationEnabled: false });
  assert.equal(h.toggle().disabled, true); assert.equal(h.button("Save").disabled, true);
  assert.match(h.container.textContent, /enable the service for your organization/);
  assert.equal(h.writes.length, 0);
});
test("saving passes both revisions and distinguishes configured from active", async t => {
  const h = await mount(t);
  await act(async () => h.toggle().click());
  await act(async () => h.container.querySelectorAll('input[type="checkbox"]')[1].click());
  await act(async () => h.button("Save").click());
  await settle(() => h.container.textContent.includes("Settings saved."));
  assert.deepEqual(h.writes, [{ enabled: true, expectedRevision: 0, organizationRevision: 1, acceptedTermsVersion: "pin-ai-connect-usd-1-reservation-v1" }]);
  assert.match(h.container.textContent, /activation pending/);
  assert.match(h.container.textContent, /separate enablement/);
});
test("a conflicting or uncertain save blocks replay until a fresh read", async t => {
  const h = await mount(t, { saveFails: true });
  await act(async () => h.toggle().click());
  await act(async () => h.container.querySelectorAll('input[type="checkbox"]')[1].click());
  await act(async () => h.button("Save").click());
  await settle(() => h.container.querySelector('[role="alert"]'));
  assert.equal(h.button("Save").disabled, true);
  assert.equal(h.toggle().disabled, true);
  await act(async () => h.button("Refresh").click());
  await settle(() => !h.toggle().disabled);
  assert.equal(h.toggle().checked, false); assert.equal(h.writes.length, 1);
});

test("price is disclosed and saving activation requires explicit consent", async t => {
  const h = await mount(t);
  assert.match(h.container.textContent, /Pin AI · Guest assistance/);
  assert.match(h.container.textContent, /Host fee:/);
  assert.match(h.container.textContent, /USD \$1\.00 per reservation/);
  await act(async () => h.toggle().click());
  assert.match(h.container.textContent, /I authorize Pin&Go to debit USD \$1\.00/);
  assert.equal(h.button("Save").disabled, true);
  assert.equal(h.container.querySelectorAll('input[type="checkbox"]')[1].checked, false);
  await act(async () => h.button("Save").click());
  assert.equal(h.writes.length, 0);
});

test("exempt properties retain explicit terms consent without a debit authorization", async t => {
  const h = await mount(t, { exempt: true });
  assert.match(h.container.textContent, /Host fee: Exempt/);
  assert.match(h.container.textContent, /Direct Booking and OTA reservations/);
  assert.match(h.container.textContent, /early check-in and late checkout remain separate/);
  await act(async () => h.toggle().click());
  assert.match(h.container.textContent, /I accept the Pin AI terms/);
  assert.doesNotMatch(h.container.textContent, /I authorize Pin&Go to debit/);
  assert.equal(h.button("Save").disabled, true);
  await act(async () => h.button("Save").click());
  assert.equal(h.writes.length, 0);
  await act(async () => h.container.querySelectorAll('input[type="checkbox"]')[1].click());
  await act(async () => h.button("Save").click());
  await settle(() => h.container.textContent.includes("Settings saved."));
  assert.deepEqual(h.writes, [{ enabled: true, expectedRevision: 0, organizationRevision: 1, acceptedTermsVersion: "pin-ai-connect-usd-1-reservation-v1" }]);
});

test("a false exemption flag keeps the standard debit consent", async t => {
  const h = await mount(t, { exempt: false });
  await act(async () => h.toggle().click());
  assert.match(h.container.textContent, /I authorize Pin&Go to debit USD \$1\.00/);
  assert.doesNotMatch(h.container.textContent, /Host fee: Exempt/);
});

test("reactivation with current acceptance does not ask for or submit renewed consent", async t => {
  const h = await mount(t, { acceptedVersion: "pin-ai-connect-usd-1-reservation-v1", acceptedAt: "2026-10-01T12:00:00Z" });
  await act(async () => h.toggle().click());
  assert.equal(h.container.querySelectorAll('input[type="checkbox"]').length, 1);
  assert.doesNotMatch(h.container.textContent, /I authorize/);
  assert.equal(h.button("Save").disabled, false);
  await act(async () => h.button("Save").click());
  await settle(() => h.container.textContent.includes("Settings saved."));
  assert.deepEqual(h.writes, [{ enabled: true, expectedRevision: 0, organizationRevision: 1 }]);
});
for (const evidence of [
  { acceptedVersion: "obsolete", acceptedAt: "2026-10-01T12:00:00Z" },
  { acceptedVersion: "pin-ai-connect-usd-1-reservation-v1", acceptedAt: null },
]) {
  test(`stale or incomplete consent requires a fresh checkbox: ${JSON.stringify(evidence)}`, async t => {
    const h = await mount(t, evidence);
    await act(async () => h.toggle().click());
    assert.equal(h.container.querySelectorAll('input[type="checkbox"]').length, 2);
    assert.equal(h.button("Save").disabled, true);
    await act(async () => h.container.querySelectorAll('input[type="checkbox"]')[1].click());
    await act(async () => h.button("Save").click());
    await settle(() => h.container.textContent.includes("Settings saved."));
    assert.equal(h.writes[0].acceptedTermsVersion, "pin-ai-connect-usd-1-reservation-v1");
  });
}

const { PinAIBillingCard } = await import(module("./PinAIBillingCard.tsx", {
  "../../api/pinAIActivation": api,
  "../../auth/useOrg": `data:text/javascript;base64,${Buffer.from('export const useOrg = () => ({orgId: "org-a", user: {id: "host-a"}, isReady: true})').toString("base64")}`,
}));
async function mountBilling(t, fails = false, status = "PENDING_BALANCE") {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /\/pin-ai\/billing$/); assert.equal(init.credentials, "include");
    return new Response(JSON.stringify(fails ? { ok: false } : { ok: true, currency: "USD", serviceReviews: 2,
      totals: [{ status, count: 1, amountCents: 100 }], recent: [{ reservationId: "res-a", reservationNumber: "PG-TEST",
        propertyName: "Synthetic", amountCents: 100, status, recordedAt: "2026-10-06" }] }), { status: fails ? 503 : 200 });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const container = document.createElement("div"); document.body.append(container); const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); client.clear(); container.remove(); });
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(PinAIBillingCard))));
  await settle(() => container.querySelector(fails ? '[role="alert"]' : "tbody tr"));
  return container;
}
for (const [status, label] of Object.entries({ PENDING_CONNECT: "Pending Connect debit",
  PENDING_BALANCE: "Pending available balance", PAID: "Paid", NEEDS_REVIEW: "Review required",
  PENDING_INVOICE: "Legacy record · review required" })) {
  test(`billing presents ${status} without treating pending charges as paid`, async t => {
    const container = await mountBilling(t, false, status);
    assert.equal(container.querySelector("tbody tr td:last-child").textContent, label);
    assert.match(container.querySelector("tbody tr").textContent, /PG-TEST.*USD 1\.00/);
    assert.match(container.textContent, /Charges for 2 reservations require review/);
  });
}
test("billing read failures show a controlled error and a refresh action", async t => {
  const container = await mountBilling(t, true);
  assert.match(container.querySelector('[role="alert"]').textContent, /could not be loaded/);
  assert.equal(container.querySelector("table"), null);
  assert.match(container.querySelector("button").textContent, /Refresh charges/);
});

for (const [code, message] of Object.entries({
  PIN_AI_CONNECT_ACCOUNT_REQUIRED: /Connect your Stripe account/,
  PIN_AI_CONNECT_ACCOUNT_INCOMPATIBLE: /not yet compatible/,
  PIN_AI_CONNECT_VERIFICATION_UNAVAILABLE: /We could not verify your Stripe account/,
})) {
  test(`activation explains ${code} and requires a fresh read before retry`, async t => {
    const h = await mount(t, { saveFails: true, saveError: code });
    await act(async () => h.toggle().click());
    await act(async () => h.container.querySelectorAll('input[type="checkbox"]')[1].click());
    await act(async () => h.button("Save").click());
    await settle(() => h.container.querySelector('[role="alert"]'));
    assert.match(h.container.querySelector('[role="alert"]').textContent, message);
    assert.equal(h.button("Save").disabled, true);
    assert.equal(h.writes.length, 1);
  });
}

 test("hybrid billing discloses intake timing, membership and cancellation before renewed consent", async t => {
  const h = await mount(t, { hybrid: true, acceptedVersion: "pin-ai-connect-usd-1-reservation-v1", acceptedAt: "2026-10-01T12:00:00Z" });
  assert.match(h.container.textContent, /guest total stays the same/);
  assert.match(h.container.textContent, /next Pin&Go membership invoice/);
  assert.match(h.container.textContent, /24 hours before check-in/);
  await act(async () => h.toggle().click());
  assert.equal(h.button("Save").disabled, true);
  assert.match(h.container.textContent, /cancelled reservations have no net Pin AI fee/);
  await act(async () => h.container.querySelectorAll('input[type="checkbox"]')[1].click());
  await act(async () => h.button("Save").click());
  await settle(() => h.writes.length === 1);
  assert.equal(h.writes[0].acceptedTermsVersion, "pin-ai-hybrid-usd-1-reservation-v2");
 });

async function mountMonthly(t,haas="NOT_INCLUDED",overrides={}){
 const monthlyTerms={version:"pin-ai-usd-10-property-monthly-v3",amountCents:1000};const haasTerms={version:"pin-ai-haas-included-v3",amountCents:0};
 let view={ok:true,enabled:false,propertyRevision:0,organizationRevision:1,termsVersion:null,exempt:false,haas,monthly:null,monthlyAvailable:true,monthlyTerms,haasTerms,...overrides};const writes=[];
 t.mock.method(globalThis,"fetch",async(url,init)=>{assert.equal(init.credentials,"include");if(init.method==="POST"){writes.push({url,body:JSON.parse(init.body)});if(url.endsWith("/included")){view={...view,enabled:true,termsVersion:haasTerms.version};return new Response(JSON.stringify({ok:true,state:"INCLUDED",enabled:true}));}if(url.endsWith("/cancel")){view={...view,monthly:{...view.monthly,cancelAtPeriodEnd:true}};return new Response(JSON.stringify({ok:true,state:"PAID"}));}return new Response(JSON.stringify({ok:false,error:"FIXTURE"}),{status:409});}return new Response(JSON.stringify(view));});
 const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});const container=document.createElement("div");document.body.append(container);const root=createRoot(container);t.after(async()=>{await act(async()=>root.unmount());client.clear();container.remove();});
 await act(async()=>root.render(createElement(QueryClientProvider,{client},createElement(PinAIMonthlySettingsCard,{propertyId:"property-a",legacy:createElement("div",null,"legacy settings")}))));await settle(()=>container.textContent.includes("Status:"));return{container,writes,button:s=>[...container.querySelectorAll("button")].find(b=>b.textContent.includes(s)),checkbox:()=>container.querySelector('input[type="checkbox"]')};
}
test("new monthly dashboard displays the full fee and requires consent before Checkout",async t=>{const h=await mountMonthly(t);assert.match(h.container.textContent,/USD \$10.00 per enabled property per month/);assert.equal(h.button("Activate with Stripe").disabled,true);await act(async()=>h.checkbox().click());await act(async()=>h.button("Activate with Stripe").click());await settle(()=>h.writes.length===1);assert.deepEqual(h.writes[0].body,{expectedRevision:0,organizationRevision:1,acceptedTermsVersion:"pin-ai-usd-10-property-monthly-v3",language:"en"});assert.match(h.writes[0].url,/\/checkout$/);});
test("HaaS shows included Pin AI; activation calls included route, never Checkout",async t=>{const h=await mountMonthly(t,"INCLUDED");assert.match(h.container.textContent,/Included in your HaaS membership/);assert.equal(h.button("Activate with Stripe"),undefined);assert.equal(h.button("Enable included Pin AI").disabled,true);await act(async()=>h.checkbox().click());await act(async()=>h.button("Enable included Pin AI").click());await settle(()=>h.container.textContent.includes("Enabled · included in HaaS"));assert.match(h.writes[0].url,/\/included$/);assert.equal(h.writes[0].body.acceptedTermsVersion,"pin-ai-haas-included-v3");});
test("confirmed paid coverage and cancel status are distinct from processing",()=>{const view={exempt:false,haas:"NOT_INCLUDED",monthly:{state:"PAYMENT_PENDING"}};assert.equal(monthlyPinAIStatus(view),"Payment confirmation pending");assert.equal(monthlyPinAIStatus({...view,monthly:{state:"PAID",paidThrough:"2030-01-01",cancelAtPeriodEnd:true}}),"Enabled · ends at renewal");});

test("verified HaaS can activate after a canceled monthly membership without another checkout",async t=>{
 const terminal=await mountMonthly(t,"INCLUDED",{monthly:{state:"CANCELED",canCancel:false,cancelAtPeriodEnd:true,paidThrough:"2026-12-20T00:00:00Z",revision:1}});
 assert.ok(terminal.button("Enable included Pin AI"));assert.equal(terminal.button("Activate with Stripe"),undefined);
 await act(async()=>terminal.checkbox().click());await act(async()=>terminal.button("Enable included Pin AI").click());await settle(()=>terminal.writes.length===1);assert.match(terminal.writes[0].url,/\/included$/);
});
test("verified HaaS with active monthly billing must cancel before switching",async t=>{
 const h=await mountMonthly(t,"INCLUDED",{monthly:{state:"PAID",canCancel:true,cancelAtPeriodEnd:false,paidThrough:"2030-01-01T00:00:00Z",revision:1}});
 assert.equal(h.button("Enable included Pin AI"),undefined);assert.equal(h.button("Activate with Stripe"),undefined);assert.ok(h.button("Stop monthly renewal"));
});

test("verified HaaS can activate after a provider-confirmed expired checkout",async t=>{
 const h=await mountMonthly(t,"INCLUDED",{monthly:{state:"CHECKOUT_EXPIRED",canCancel:false,cancelAtPeriodEnd:false,paidThrough:null,revision:1}});
 assert.ok(h.button("Enable included Pin AI"));assert.equal(h.button("Activate with Stripe"),undefined);
 await act(async()=>h.checkbox().click());await act(async()=>h.button("Enable included Pin AI").click());await settle(()=>h.writes.length===1);assert.match(h.writes[0].url,/\/included$/);
});

test("pending checkout can be canceled without opening another payment",async t=>{
 const h=await mountMonthly(t,"NOT_INCLUDED",{monthly:{state:"CHECKOUT_PENDING",canCancel:true,cancelAtPeriodEnd:false,paidThrough:null,revision:1}});
 const cancel=h.button("Cancel payment request");assert.ok(cancel);await act(async()=>cancel.click());await settle(()=>h.writes.length===1);assert.match(h.writes[0].url,/\/cancel$/);
});

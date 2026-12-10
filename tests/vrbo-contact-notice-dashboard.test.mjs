import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

const dir = await mkdtemp(path.join(process.cwd(), ".vrbo-card-test-"));
after(async () => rm(dir, { recursive: true, force: true }));
const outfile = path.join(dir, "team.mjs");
await build({
  entryPoints: ["src/pages/TeamPage.tsx"], outfile, bundle: true,
  jsx: "automatic", format: "esm", platform: "node", packages: "external",
  define: { "import.meta.env.VITE_API_BASE": JSON.stringify("https://api.fixture.invalid") },
});
const { default: TeamPage } = await import(pathToFileURL(outfile).href);
const extra = { id: "admin-fixture", email: "admin@example.invalid", fullName: "Admin Fixture" };
const ready = (ids = []) => ({ ok: true, status: "READY", canEdit: true, eligible: [extra], selectedIds: ids });
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" },
});
const find = (el, text) => Array.from(el.querySelectorAll("button")).find(b => b.textContent === text);
const tick = () => new Promise(resolve => setImmediate(resolve));

async function runUI(language, respond, assertUI, users = [], useNewPolicy = false) {
  const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "https://app.fixture.invalid" });
  Object.defineProperty(dom.window.navigator, "language", { value: language });
  const requests = [];
  const globals = {
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (rawUrl, init) => {
      const url = new URL(rawUrl);
      assert.equal(url.origin, "https://api.fixture.invalid");
      assert.equal(init.credentials, "include");
      if (url.pathname === "/api/team/users") return json({ ok: true, users });
      if (url.pathname === "/api/team/vrbo-contact-notice-policy" && !useNewPolicy) return json({ok:true,available:false});
      assert.ok(["/api/team/vrbo-contact-notice", "/api/team/vrbo-contact-notice-owner", "/api/team/vrbo-contact-notice-policy"].includes(url.pathname));
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(init.body) : undefined;
      requests.push({ method, body });
      return respond(method, body, requests);
    },
  };
  const before = Object.fromEntries(Object.keys(globals).map(k => [k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for (const [k,v] of Object.entries(globals)) Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
  const root = createRoot(dom.window.document.getElementById("root"));
  const update = async f => { await act(async () => { f(); await tick(); }); };
  try {
    await update(() => root.render(React.createElement(TeamPage)));
    await update(() => {});
    const card = dom.window.document.querySelector("section[aria-labelledby='vrbo-contact-notice-heading']");
    const click = async button => { assert.ok(button); await update(() => button.click()); };
    const select = async id => {
      const input = card.querySelector("select");
      assert.ok(input);
      await update(() => { input.value = id; input.dispatchEvent(new dom.window.Event("change",{bubbles:true})); });
    };
    await assertUI({card,click,select,requests,document:dom.window.document});
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [k,v] of Object.entries(before)) {
      if (v) Object.defineProperty(globalThis,k,v);
      else delete globalThis[k];
    }
  }
}

test("Spanish titular can save one additional administrator and clear it without activating email", async () => {
  await runUI("es-PR",(method,body)=>json(ready(method === "PUT" ? body.recipientIds : [])),async ({card,click,select,requests})=>{
    assert.match(card.textContent,/Guardar destinatarios no activa el envío/);
    assert.equal(card.querySelectorAll("select").length,1);
    assert.equal(card.querySelector("select").multiple,false);
    await select(extra.id);
    await click(find(card,"Guardar destinatarios"));
    assert.match(card.textContent,/Destinatarios guardados/);
    await select("");
    await click(find(card,"Guardar destinatarios"));
    assert.deepEqual(requests.filter(r=>r.method==="PUT").map(r=>r.body),[{recipientIds:[extra.id]},{recipientIds:[]}]);
    assert.match(card.textContent,/Guardar destinatarios no activa el envío/);
  });
});
test("escalated ownership or a different administrator never exposes edit choices", async () => {
  for (const status of ["OWNER_REQUIRED","READY"]) {
    await runUI("en-US",()=>json({ok:true,status,canEdit:false,selectedIds:[],eligible:[]}),({card,requests})=>{
      assert.equal(card.querySelector("form"),null);
      assert.match(card.textContent,status==="READY"? /Only the designated administrator/ : /administrator is required/);
      assert.doesNotMatch(card.textContent,/admin@example.invalid/);
      assert.ok(requests.every(r=>r.method==="GET"));
    });
  }
});
test("old API and invalid payloads have no save action or delivery claim", async () => {
  for (const reply of [
    ()=>json({ok:false},404),
    ()=>new Response("<html>fallback</html>",{headers:{"content-type":"text/html"}}),
    ()=>json({ok:true}),
    ()=>json({...ready(),selectedIds:["different-organization"]}),
    ()=>json({...ready(),status:"OWNER_REQUIRED"}),
  ]) {
    await runUI("en-US",reply,({card})=>{
      assert.match(card.textContent,/settings are unavailable/);
      assert.match(card.textContent,/does not activate email delivery/);
      assert.equal(card.querySelector("form"),null);
    });
  }
});
test("an uncertain save requires reload before another attempt and reads persisted state", async () => {
  let saved = [];
  await runUI("es-PR",(method,body)=>{
    if (method==="PUT") { saved=body.recipientIds; return json({ok:false},503); }
    return json(ready(saved));
  },async ({card,click,select,requests})=>{
    await select(extra.id);
    await click(find(card,"Guardar destinatarios"));
    assert.match(card.textContent,/No se pudo confirmar el guardado/);
    assert.equal(card.querySelector("form"),null);
    await click(find(card,"Recargar configuración"));
    assert.equal(card.querySelector("select").value,extra.id);
    assert.equal(requests.filter(r=>r.method==="PUT").length,1);
  });
});

test("Admin 1 can designate a local Admin 2 without opting into email; other admins cannot see the control", async () => {
  const unassigned = {ok:true,status:"OWNER_REQUIRED",canEdit:false,selectedIds:[],eligible:[]};
  await runUI("es-PR",()=>json(unassigned),({card})=>assert.equal(card.querySelector("#vrbo-initial-owner"),null));
  await runUI("es-PR",(method,body)=>json(method==="PUT"
    ? { ...unassigned,status:"READY",designatedOwnerId:body.ownerId }
    : { ...unassigned,initialOwnerChoices:[extra] }), async ({card,click,select,requests})=>{
    await select(extra.id);
    await click(find(card,"Revisar designación"));
    assert.equal(requests.filter(v=>v.method==="PUT").length,0);
    await click(find(card,"Confirmar designación"));
    assert.deepEqual(requests.filter(v=>v.method==="PUT").map(v=>v.body),[{ownerId:extra.id}]);
    assert.match(card.textContent,/Titular designado. No se envió ningún correo/);
    assert.equal(card.querySelector("#vrbo-initial-owner"),null);
  });
});

test("Team disables deactivation for the protected original without removing normal controls", async () => {
  const teamUser=(id, protectedAccount)=>({
    id,email:id+"@example.invalid",fullName:id,role:"ADMIN",isActive:true,
    lastLoginAt:null,createdAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",deactivationProtected:protectedAccount,
  });
  await runUI("es-PR",()=>json({ok:true,status:"OWNER_REQUIRED",canEdit:false,selectedIds:[],eligible:[]}),
    ({document})=>{
      const protectedRow=[...document.querySelectorAll("tbody tr")].find(r=>r.textContent.includes("fixture-original"));
      const regularRow=[...document.querySelectorAll("tbody tr")].find(r=>r.textContent.includes("fixture-newer"));
      assert.equal(find(protectedRow,"Cuenta original protegida en Equipo").disabled,true);
      assert.equal(find(regularRow,"Deactivate").disabled,false);
    },[teamUser("fixture-original",true),teamUser("fixture-newer",false)]);
});

test("Admin 1 starts selected; another or both can be saved without sending", async () => {
  const principal = { id: "primary", email: "primary@example.invalid", fullName: "Principal" };
  const value = selectedIds => ({ok:true, available:true, status:"READY", canEdit:true,
    adminOneId:principal.id, selectedIds, eligible:[principal,extra], defaultSelection:false, unavailableSelection:false});
  await runUI("es-PR",(method,body)=>json(method==="PUT" ? value(body.recipientIds)
    : {...value([principal.id]),defaultSelection:true}),async ({card,click,requests})=>{
    const boxes = [...card.querySelectorAll("input[type=checkbox]")];
    assert.equal(boxes.length,2);
    assert.deepEqual(boxes.map(b=>b.checked),[true,false]);
    await click(boxes[1]);
    await click(find(card,"Guardar destinatarios"));
    assert.match(card.textContent,/No se envió ningún correo/);
    await click(boxes[0]);
    await click(find(card,"Guardar destinatarios"));
    assert.deepEqual(requests.filter(r=>r.method==="PUT").map(r=>r.body),[
      {recipientIds:[principal.id,extra.id]}, {recipientIds:[extra.id]},
    ]);
  },[],true);
});

test("A non-primary administrator cannot edit or see recipient choices in the new panel", async () => {
  await runUI("en-US",()=>json({ok:true,available:true,status:"READY",canEdit:false,
    selectedIds:[],eligible:[],defaultSelection:true,unavailableSelection:false}),({card,requests})=>{
    assert.equal(card.querySelector("form"),null);
    assert.match(card.textContent,/Only Admin 1/);
    assert.ok(requests.every(r=>r.method==="GET"));
  },[],true);
});

import {build} from "esbuild";
import {JSDOM} from "jsdom";
import {createRoot} from "react-dom/client";
import React,{act} from "react";
import {MemoryRouter} from "react-router-dom";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
const temp=mkdtempSync(join(process.cwd(),".manual-return-test-"));
const dom=new JSDOM('<div id="root"></div>');
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.fetch=async()=>{throw Error("NO_NETWORK_ALLOWED");};
await build({entryPoints:["src/pages/public-booking/ManualPaymentReturnPage.tsx"],outfile:join(temp,"page.mjs"),bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",loader:{".css":"empty"},logLevel:"silent"});
const {default:Page}=await import(pathToFileURL(join(temp,"page.mjs")).href);
test("verified status cannot be forged by URL or repeat browser visits",async()=>{
 const root=createRoot(document.getElementById("root"));
 try{
  await act(async()=>root.render(React.createElement(MemoryRouter,{initialEntries:["/booking/manual-payment/status?lang=es&return=checkout&paid=true&session_id=secret&guestToken=private"]},React.createElement(Page))));
  assert.match(document.body.textContent,/confirma tu reservación únicamente después de verificar el pago con Stripe/);
  assert.ok(document.querySelector(".pbe-success-card"));
  assert.equal(document.querySelector('img[alt="Pin&Go"]').getAttribute("src"),"/pin-go-logo.png");
  assert.equal(document.querySelector('meta[name="robots"]').content,"noindex, nofollow, noarchive");
  assert.match(document.querySelector("h1").textContent,/Gracias/);
  assert.ok(!document.querySelector(".is-complete"));
  assert.match(document.body.textContent,/antes de intentar pagar nuevamente/);
  assert.match(document.body.textContent,/las fechas originales siguen vigentes/);
  assert.doesNotMatch(document.body.textContent,/secret|private/);
  assert.equal(document.querySelectorAll("a,form,input").length,0);
  await act(async()=>[...document.querySelectorAll("button")].find(b=>b.textContent==="EN").click());
  assert.match(document.body.textContent,/confirms your reservation only after verifying payment with Stripe/);
  assert.match(document.querySelector("h1").textContent,/Thank you/);
 }finally{await act(async()=>root.unmount());}
});
test("back from Checkout never claims no charge or cancelled booking",async()=>{
 const root=createRoot(document.getElementById("root"));
 try{
  await act(async()=>root.render(React.createElement(MemoryRouter,{initialEntries:["/booking/manual-payment/status?lang=en&return=back"]},React.createElement(Page))));
  assert.match(document.body.textContent,/You returned from Stripe/);assert.doesNotMatch(document.body.textContent,/no charge|booking cancelled/i);assert.match(document.body.textContent,/before trying to pay again/);
 }finally{await act(async()=>root.unmount());}
});
test("public return route precedes protected host shell",()=>{
 const router=readFileSync("src/app/routes/router.tsx","utf8");
 assert.ok(router.indexOf('path: "/booking/manual-payment/status"')>0);
 assert.ok(router.indexOf('path: "/booking/manual-payment/status"')<router.indexOf("<RequireHost>\n        <AppShell />"));
});
test.after(()=>{dom.window.close();rmSync(temp,{recursive:true,force:true});});

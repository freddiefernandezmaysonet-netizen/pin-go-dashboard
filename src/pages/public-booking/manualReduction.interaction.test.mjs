import assert from "node:assert/strict";
import test from "node:test";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
import {JSDOM} from "jsdom";
const temp=mkdtempSync(join(process.cwd(),".manual-reduction-test-"));
const dom=new JSDOM('<div id="root"></div>',{url:"https://app.pin-ngo.com/"});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,"navigator",{configurable:true,value:dom.window.navigator});
const {default:React,act}=await import("react"),{createRoot}=await import("react-dom/client");
await build({entryPoints:["src/pages/public-booking/ManualPaidReductionCard.tsx","src/components/reservations/ManualReductionReviewPanel.tsx"],outdir:temp,bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",outExtension:{".js":".mjs"},logLevel:"silent"});
const {ManualPaidReductionCard}=await import(pathToFileURL(join(temp,"pages/public-booking/ManualPaidReductionCard.mjs")).href);
const {ManualReductionReviewPanel}=await import(pathToFileURL(join(temp,"components/reservations/ManualReductionReviewPanel.mjs")).href);
const btn=s=>[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===s);
const options={available:true,currentCheckIn:"2027-02-14",currentCheckOut:"2027-02-18",currentTotalAmount:438,amountCollected:438};
const preview={currentCheckIn:options.currentCheckIn,currentCheckOut:options.currentCheckOut,proposedCheckIn:"2027-02-14",proposedCheckOut:"2027-02-17",
 currentAmount:438,proposedAmount:388,amountCollected:438,differenceCents:-5000,currency:"usd",fingerprint:"a".repeat(64),frozenTerms:"Fixture frozen policy",reductionPolicy:{outcome:"NO_REFUND_DUE",currentNights:4,proposedNights:3}};
const response=d=>({ok:true,json:async()=>d});
test("guest no-refund confirmation requires explicit consent and reviewed fingerprint; dates update without a refund",async()=>{
 let requests=[],applied=false;globalThis.fetch=async(raw,opts={})=>{
  const p=new URL(raw).pathname;
  if(p.endsWith("/preview"))return response({ok:true,preview});
  if(p.endsWith("/confirm")){requests.push(JSON.parse(opts.body));applied=true;return response({ok:true,status:"APPLIED",refundConfirmedCents:0});}
  return response({ok:true,...options,...(applied?{available:false,status:"APPLIED",currentTotalAmount:388}:{})});
 };
 const root=createRoot(document.getElementById("root"));
 try{
  await act(async()=>root.render(React.createElement(ManualPaidReductionCard,{apiBase:"https://example.test",guestToken:"fake",language:"es",onChanged:()=>{}})));
  const dates=[...document.querySelectorAll('input[type=date]')],setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,"value").set;
  await act(async()=>{setter.call(dates[1],"2027-02-17");dates[1].dispatchEvent(new dom.window.Event("input",{bubbles:true}));});
  await act(async()=>btn("Revisar cambio").click());assert.equal(btn("Confirmar sin reembolso").disabled,true);
  await act(async()=>document.querySelector('input[type=checkbox]').click());assert.equal(btn("Confirmar sin reembolso").disabled,false);
  await act(async()=>btn("Confirmar sin reembolso").click());
  assert.equal(requests.length,1);assert.equal(requests[0].acceptNoRefundReduction,true);assert.equal(requests[0].expectedFingerprint,preview.fingerprint);
  assert.match(document.body.textContent,/Cambio registrado sin reembolso/);assert.match(document.body.textContent,/388\.00/);assert.match(document.body.textContent,/438\.00/);
 }finally{await act(async()=>root.unmount());}
});
test("host must explicitly approve exact refund; waiting provider status never claims returned funds",async()=>{
 const initial={reference:"m1",status:"HOST_APPROVAL_REQUIRED",currentCheckIn:"2027-02-14T20:00Z",currentCheckOut:"2027-02-18T15:00Z",proposedCheckIn:"2027-02-13T20:00Z",proposedCheckOut:"2027-02-17T15:00Z",currentTotalAmount:438,proposedTotalAmount:388,differenceCents:-5000,amountCollected:438,currency:"usd",refund:null};
 let status=initial,posts=[];globalThis.fetch=async(raw,opts={})=>{
  if(new URL(raw).pathname.endsWith("/approve")){posts.push(JSON.parse(opts.body));status={...initial,status:"APPLIED",refund:{state:"PENDING",amountCents:5000,confirmedCents:0,outstandingCents:5000,operationsState:"DONE"}};}
  return response({ok:true,status});
 };
 const root=createRoot(document.getElementById("root"));
 try{
  await act(async()=>root.render(React.createElement(ManualReductionReviewPanel,{apiBase:"https://example.test",reservationId:"r1",es:true,onChanged:()=>{}})));
  const approve=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Aprobar y devolver"));assert.ok(approve);
  await act(async()=>approve.click());assert.equal(posts.length,0);await act(async()=>btn("Confirmar").click());
  assert.deepEqual(posts,[{reference:"m1",expectedRefundCents:5000}]);assert.match(document.body.textContent,/Reembolso confirmado:.*0\.00/);assert.match(document.body.textContent,/Por confirmar:.*50\.00/);
  status={...status,refund:{...status.refund,state:"SUCCEEDED",confirmedCents:5000,outstandingCents:0}};
  await act(async()=>btn("Actualizar estado").click());assert.match(document.body.textContent,/Reembolso confirmado:.*50\.00/);assert.equal(posts.length,1);
 }finally{await act(async()=>root.unmount());}
});
test.after(()=>{dom.window.close();rmSync(temp,{recursive:true,force:true});});

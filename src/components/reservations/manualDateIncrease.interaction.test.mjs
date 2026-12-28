import assert from "node:assert/strict";
import test from "node:test";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
import {JSDOM} from "jsdom";
const temp=mkdtempSync(join(process.cwd(),".manual-date-change-test-"));
const dom=new JSDOM('<div id="root"></div>',{url:"https://app.pin-ngo.com/"});
globalThis.window=dom.window;globalThis.document=dom.window.document;
globalThis.sessionStorage=dom.window.sessionStorage;
Object.defineProperty(globalThis,"navigator",{configurable:true,value:dom.window.navigator});
Object.defineProperty(navigator,"language",{configurable:true,value:"es-PR"});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {default:React,act}=await import("react");
const {createRoot}=await import("react-dom/client");
const {MemoryRouter,Routes,Route}=await import("react-router-dom");
await build({entryPoints:["src/components/reservations/ManualReservationDateChangePanel.tsx"],outfile:join(temp,"panel.mjs"),bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",define:{"import.meta.env":"{}"},logLevel:"silent"});
const {ManualReservationDateChangePanel}=await import(pathToFileURL(join(temp,"panel.mjs")).href);
const button=name=>[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===name);
const reservation={id:"r1",source:"MANUAL",manualStripePayment:true,manualStripePaymentLinksEnabled:true,status:"ACTIVE",checkIn:"2027-02-14T20:00:00Z",checkOut:"2027-02-18T15:00:00Z",totalAmount:438,currency:"usd",property:{id:"p1",timezone:"America/Puerto_Rico"}};
const preview={reservationUpdatedAt:"2026-12-27T12:00:00Z",current:{checkIn:reservation.checkIn,checkOut:reservation.checkOut,totalAmount:438,currency:"usd"},proposed:{checkIn:reservation.checkIn,checkOut:"2027-02-19T15:00:00Z",nights:5,totalAmount:538,currency:"usd"},difference:100,paymentHandledOutsidePinGo:false,paymentAction:"ADDITIONAL_PAYMENT_REQUIRED"};
const req={id:"req1",propertyId:"p1",kind:"DATE_CHANGE",targetReservationId:"r1",state:"AWAITING_PAYMENT",checkIn:"2027-02-14",checkOut:"2027-02-19",amountCents:10000,currency:"usd",canEmail:true};
const link={kind:"LINK",request:req,url:"https://checkout.stripe.com/c/pay/cs_fake",expiresAt:Math.floor(Date.now()/1000)+3600};
const reply=(data,ok=true)=>({ok,json:async()=>data});
test("reviewed higher price creates an additional link, retains original reservation, recovers status and never PATCHes",async()=>{
 let posts=[],state="AWAITING_PAYMENT",existed=false,failFirst=true;
 globalThis.fetch=async(raw,options={})=>{
  const u=new URL(raw),p=u.pathname;
  if(p.endsWith("/dates/preview"))return reply({ok:true,preview});
  if(p.endsWith("/date-increase")){posts.push(JSON.parse(options.body));existed=true;if(failFirst){failFirst=false;throw Error("LOST_RESPONSE");}return reply(link);}
  if(p.endsWith("/manual-payment-requests")){assert.equal(u.searchParams.get("targetReservationId"),"r1");return reply({items:existed?[{...req,state}]:[]});}
  if(p.endsWith("/manual-stripe-reduction"))return reply({ok:true,status:null});
  if(p.endsWith("/reservations/r1"))return reply(reservation);
  assert.fail("Unexpected path or mutation: "+p+" "+options.method);
 };
 const root=createRoot(document.getElementById("root"));
 try{
  await act(async()=>root.render(React.createElement(MemoryRouter,{initialEntries:["/reservations/r1"]},React.createElement(Routes,null,React.createElement(Route,{path:"/reservations/:id",element:React.createElement(ManualReservationDateChangePanel)})))));
  await act(async()=>button("Change dates").click());
  const dates=[...document.querySelectorAll('input[type="date"]')];
  const setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,"value").set;
  await act(async()=>{setter.call(dates[1],"2027-02-19");dates[1].dispatchEvent(new dom.window.Event("input",{bubbles:true}));});
  await act(async()=>button("Review change").click());assert.ok(button("Crear enlace de pago adicional"));
  assert.match(document.body.textContent,/Las fechas originales no cambiarán/);
  await act(async()=>button("Crear enlace de pago adicional").click());assert.match(document.body.textContent,/No se confirmó el enlace/);
  await act(async()=>button("Crear enlace de pago adicional").click());
  assert.equal(posts.length,2);assert.equal(posts[0].clientRequestId,posts[1].clientRequestId);
  assert.equal(posts[1].expectedProposedTotalAmount,538);assert.equal(posts[1].expectedReservationUpdatedAt,preview.reservationUpdatedAt);
  assert.match(document.body.textContent,/Pendiente de pago/);assert.ok(button("Copiar enlace"));
  state="CONFIRMED";await act(async()=>button("Actualizar estado").click());assert.match(document.body.textContent,/Pago confirmado y cambio aplicado/);assert.ok(!button("Copiar enlace"));
 }finally{await act(async()=>root.unmount());}
});
test.after(()=>{dom.window.close();rmSync(temp,{recursive:true,force:true});});

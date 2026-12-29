import assert from "node:assert/strict";
import test from "node:test";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
import {JSDOM} from "jsdom";
const temp=mkdtempSync(join(process.cwd(),".manual-payment-test-"));
const dom=new JSDOM('<div id="root"></div>',{url:"https://app.pin-ngo.com/"});
globalThis.window=dom.window;globalThis.document=dom.window.document;
globalThis.sessionStorage=dom.window.sessionStorage;
Object.defineProperty(globalThis,"navigator",{configurable:true,value:dom.window.navigator});
Object.defineProperty(navigator,"language",{configurable:true,value:"es-PR"});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.alert=()=>{};
const {default:React,act}=await import("react");
const {createRoot}=await import("react-dom/client");
const {MemoryRouter}=await import("react-router-dom");
await build({entryPoints:["src/pages/properties/PropertyCalendarPage.tsx","src/components/reservations/ManualStripePaymentPanel.tsx","src/components/reservations/manualStripePaymentFlow.ts"],outdir:temp,bundle:true,platform:"node",format:"esm",packages:"external",jsx:"automatic",define:{"import.meta.env":"{}"},logLevel:"silent",outExtension:{".js":".mjs"}});
const direct=await import(pathToFileURL(join(temp,"pages/properties/PropertyCalendarPage.mjs")).href);
const {ManualStripePaymentPanel}=await import(pathToFileURL(join(temp,"components/reservations/ManualStripePaymentPanel.mjs")).href);
const helper=await import(pathToFileURL(join(temp,"components/reservations/manualStripePaymentFlow.mjs")).href);
const button=(name)=>[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===name);
const request={id:"r1",propertyId:"p1",clientRequestId:"once",state:"AWAITING_PAYMENT",checkIn:"2027-02-14",checkOut:"2027-02-18",amountCents:43800,currency:"usd",canEmail:true};
const goodLink={kind:"LINK",request,url:"https://checkout.stripe.com/c/pay/cs_fake",expiresAt:Math.floor(Date.now()/1000)+3600};
function reply(data,ok=true){return {ok,json:async()=>data};}
function mountPage(enabled,posts=[],calendarReads=[],management=false,discountEnabled=false,config={}){const quoteReads=config.quoteReads??[];const root=createRoot(document.getElementById("root"));
 globalThis.fetch=async(raw,options={})=>{const u=new URL(raw);const p=u.pathname;
 if(p.endsWith("manual-payment-requests")&&options.method==="POST"){
 posts.push(JSON.parse(options.body));return reply({...goodLink,request:{...request,amountCents:posts.at(-1).expectedAmountCents}});
 }
 if(p.endsWith("manual-payment-requests"))return reply({items:posts.length||management?[{...request,canCancel:true}]:[]});
 if(p.endsWith("manual-reservations")&&options.method==="POST"){posts.push(JSON.parse(options.body));return reply({});}
 if(p.endsWith("manual-reservations/quote")){
 const checkIn=u.searchParams.get("checkIn"),checkOut=u.searchParams.get("checkOut");
 const nights=(Date.parse(checkOut)-Date.parse(checkIn))/86400000;
 quoteReads.push({checkIn,checkOut});
 const kind=u.searchParams.get("manualDiscountKind"),valueMinor=Number(u.searchParams.get("manualDiscountValueMinor"));
 const base={totalAmount:100*nights+38,nights,nightlySubtotal:100*nights,cleaningFee:38,amenitiesTotal:0,taxesTotal:0};
 if(!kind)return reply({item:base});
 const amount=kind==="PERCENT"?base.nightlySubtotal*valueMinor/10000:valueMinor/100;
 return reply({item:{...base,totalAmount:base.totalAmount-amount,accommodationDiscountTotal:amount,accommodationSubtotalAfterDiscount:base.nightlySubtotal-amount,manualDiscountSnapshot:{scope:"ACCOMMODATION",version:1,kind,valueMinor,appliedAmountCents:amount*100}}});
 }
 if(p.endsWith("nightly-rates")&&options.method!=="PUT")return reply({rates:[]});
 if(p.endsWith("blocked-dates")&&options.method==="POST"){config.blockWrites?.push(JSON.parse(options.body));return reply({});}
 if(p.endsWith("nightly-rates")&&options.method==="PUT"){config.rateWrites?.push(JSON.parse(options.body));return {...reply({}),text:async()=>"{}"};}
 if(p.endsWith("blocked-dates")||p.endsWith("/reservations")){calendarReads.push(p);return reply({items:p.endsWith("/reservations")?(config.reservations??[]):[]});}
 return reply({item:{id:"p1",baseNightlyRate:159,manualStripePaymentEnabled:enabled,manualStripePaymentManagementEnabled:management,manualReservationDiscountEnabled:discountEnabled}});
 };
 return {root,async render(){await act(async()=>root.render(React.createElement(MemoryRouter,{initialEntries:[config.route??"/calendar?from=2027-02-14&to=2027-02-18"]},React.createElement(direct.PropertyCalendarPage,{propertyId:"p1",view:config.view??"actions"}))));if(config.open!==false)await act(async()=>button("Create Reservation").click());}};
}
test("feature disabled preserves exactly the two legacy payment options",async()=>{
 const {root,render}=mountPage(false);try{await render();const s=[...document.querySelectorAll("select")].find(s=>[...s.options].some(x=>x.value==="NONE"));assert.deepEqual([...s.options].map(x=>x.value),["NONE","PAID"]);assert.ok(!document.querySelector('[aria-label="Stripe payment requests"]'));}finally{await act(async()=>root.unmount());}
});
test("calendar shows existing Stripe management but only legacy creation choices during pause",async()=>{
 const {root,render}=mountPage(false,[],[],true);
 try{await render();const select=[...document.querySelectorAll("select")].find(s=>[...s.options].some(x=>x.value==="NONE"));
 assert.deepEqual([...select.options].map(x=>x.value),["NONE","PAID"]);assert.ok(document.querySelector('[aria-label="Stripe payment requests"]'));
 assert.match(document.body.textContent,/New links are paused/);
 assert.ok(button("Cancel request"));assert.ok(!button("Get payment link"));
 }finally{await act(async()=>root.unmount());}
});
test("English host calendar remains English with Spanish browser; optional Stripe choice and no premature confirmation",async()=>{
 const {root,render}=mountPage(true);try{await render();const s=[...document.querySelectorAll("select")].find(s=>[...s.options].some(x=>x.value==="NONE"));assert.deepEqual([...s.options].map(x=>x.value),["NONE","PAID","STRIPE_LINK"]);assert.deepEqual([...s.options].map(x=>x.textContent),["Payment not recorded","Payment collected manually","Collect payment via Stripe"]);s.value="STRIPE_LINK";await act(async()=>s.dispatchEvent(new dom.window.Event("change",{bubbles:true})));
 assert.ok(button("Create payment request"));assert.ok(document.querySelector('[aria-label="Stripe payment requests"]'));assert.ok(!document.querySelector('[data-payment-state="CONFIRMED"]'));
 }finally{await act(async()=>root.unmount());}
});
test("new Stripe submit uses dedicated endpoint, frozen cents, idempotency key, no legacy POST",async()=>{
 const posts=[],calendarReads=[],quoteReads=[];const {root,render}=mountPage(true,posts,calendarReads,false,false,{quoteReads});try{
 await render();const name=document.querySelector('input[placeholder="Guest name"]');
 const setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,"value").set;
 await act(async()=>{setter.call(name,"Fixture guest");name.dispatchEvent(new dom.window.Event("input",{bubbles:true}));});
 const select=[...document.querySelectorAll("select")].find(v=>[...v.options].some(x=>x.value==="STRIPE_LINK"));
 select.value="STRIPE_LINK";await act(async()=>select.dispatchEvent(new dom.window.Event("change",{bubbles:true})));
 const readsBefore=calendarReads.length;
 await act(async()=>button("Create payment request").click());
 assert.ok(calendarReads.slice(readsBefore).some(path=>path.endsWith("blocked-dates")), "Refresh blocked dates after Stripe hold");
 assert.ok(calendarReads.slice(readsBefore).some(path=>path.endsWith("/reservations")), "Refresh reservations after Stripe hold");
 assert.equal(posts.length,1);assert.equal(posts[0].expectedAmountCents,43800);assert.equal(posts[0].guestName,"Fixture guest");
 assert.deepEqual(quoteReads.at(-1),{checkIn:"2027-02-14",checkOut:"2027-02-18"});assert.ok(posts[0].clientRequestId);assert.equal(posts[0].checkIn,"2027-02-14");assert.equal(posts[0].checkOut,"2027-02-18");
 assert.ok(!("paymentState" in posts[0]));assert.match(document.body.textContent,/Awaiting payment/);
 }finally{await act(async()=>root.unmount());}
});
test("optional discount quote updates Stripe amount and preserves fee; invalid percentage prevents submit",async()=>{
 const posts=[];const {root,render}=mountPage(true,posts,[],false,true);try{
 await render();
 const type=document.querySelector("#manual-discount-kind");assert.ok(type);assert.equal(type.value,"NONE");
 const setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,"value").set;
 const change=async(input,value)=>act(async()=>{setter.call(input,value);input.dispatchEvent(new dom.window.Event("input",{bubbles:true}));});
 await change(document.querySelector('input[placeholder="Guest name"]'),"Fixture guest");
 const pay=[...document.querySelectorAll("select")].find(s=>[...s.options].some(o=>o.value==="STRIPE_LINK"));
 pay.value="STRIPE_LINK";await act(async()=>pay.dispatchEvent(new dom.window.Event("change",{bubbles:true})));
 type.value="PERCENT";await act(async()=>type.dispatchEvent(new dom.window.Event("change",{bubbles:true})));
 const amount=document.querySelector('[aria-label="Discount percentage"]');await change(amount,"101");
 assert.ok(button("Create payment request").disabled);
 await change(amount,"10");assert.match(document.body.textContent,/Discount: −\$40\.00/);assert.match(document.body.textContent,/Cleaning: \$38\.00/);assert.match(document.body.textContent,/\$398\.00/);
 await act(async()=>button("Create payment request").click());assert.equal(posts.length,1);assert.equal(posts[0].expectedAmountCents,39800);assert.deepEqual(posts[0].manualDiscount,{kind:"PERCENT",valueMinor:1000});
 }finally{await act(async()=>root.unmount());}
});
test("panel displays pending safe checkout, copies it, and hides it after confirmation",async()=>{
 let state="AWAITING_PAYMENT",copy="",calls=[];
 Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async t=>{copy=t;}}});
 globalThis.fetch=async(raw,options={})=>{calls.push([String(raw),options.method]);return String(raw).endsWith("/link")?reply(goodLink):reply({items:[{...request,state}]});};
 const root=createRoot(document.getElementById("root"));
 try{
 await act(async()=>root.render(React.createElement(ManualStripePaymentPanel,{apiBase:"https://api.pin-ngo.com",propertyId:"p1",es:true,revision:0,initial:null,onChanged:()=>{}})));
 assert.match(document.body.textContent,/Pendiente de pago/);
 await act(async()=>button("Obtener enlace").click());assert.ok(button("Copiar enlace"));await act(async()=>button("Copiar enlace").click());assert.equal(copy,goodLink.url);
 state="CONFIRMED";await act(async()=>button("Actualizar estado").click());assert.match(document.body.textContent,/Reserva confirmada/);assert.ok(!button("Copiar enlace"));assert.ok(!button("Enviar por correo"));assert.equal(calls.filter(c=>c[1]==="POST").length,1);
 }finally{await act(async()=>root.unmount());}
});
test("panel English processing: no link or email until server says awaiting",async()=>{
 globalThis.fetch=async()=>reply({items:[{...request,state:"PROCESSING"}]});
 const root=createRoot(document.getElementById("root"));try{await act(async()=>root.render(React.createElement(ManualStripePaymentPanel,{apiBase:"https://api.pin-ngo.com",propertyId:"p1",es:false,revision:0,initial:goodLink,onChanged:()=>{}})));
 assert.match(document.body.textContent,/Stripe payment processing/);assert.ok(!button("Copy link"));assert.ok(!button("Send by email"));
 }finally{await act(async()=>root.unmount());}
});
test("unverified contact and unsafe link are not displayed",()=>{
 assert.throws(()=>helper.parsePaymentLink({...goodLink,url:"https://fake.example/checkout"},"p1"),/INVALID_PAYMENT_LINK/);
 assert.throws(()=>helper.parsePaymentLink({...goodLink,request:{...request,propertyId:"p2"}},"p1"),/INVALID_PAYMENT_RESPONSE/);
 assert.throws(()=>helper.parsePaymentLink({...goodLink,expiresAt:1},"p1"),/PAYMENT_LINK_UNAVAILABLE/);
 assert.equal(helper.isPaymentHold({reason:"MANUAL_PAYMENT_HOLD"}),true);
 assert.equal(helper.isPaymentHold({reason:"owner stay"}),false);
});
test("paused issuance preserves an existing request and cancel control without showing a payment link",async()=>{
 let cancelCalls=0,state="AWAITING_PAYMENT";
 globalThis.fetch=async(raw,opts={})=>{
  if(String(raw).endsWith("/cancel")){assert.equal(opts.method,"POST");cancelCalls++;state="CLOSED_UNPAID";return reply({kind:"CLOSED",request:{...request,state,canCancel:false}});}
  return reply({items:[{...request,state,canCancel:state!=="CLOSED_UNPAID"}]});
 };
 const root=createRoot(document.getElementById("root"));
 try{
  await act(async()=>root.render(React.createElement(ManualStripePaymentPanel,{apiBase:"https://api.pin-ngo.com",propertyId:"p1",es:true,revision:0,initial:goodLink,issuanceEnabled:false,onChanged:()=>{}})));
  assert.match(document.body.textContent,/emisión de enlaces nuevos está pausada/);assert.match(document.body.textContent,/Pendiente de pago/);
  assert.ok(!button("Copiar enlace"));assert.ok(!button("Obtener enlace"));assert.ok(!button("Enviar por correo"));
  await act(async()=>button("Cancelar solicitud").click());await act(async()=>button("Confirmar cancelación").click());
  assert.equal(cancelCalls,1);assert.match(document.body.textContent,/Solicitud cerrada sin pago/);
 }finally{await act(async()=>root.unmount());}
});

const cell=date=>document.querySelector(`[data-calendar-date="${date}"]`);
const dateInputs=()=>[...document.querySelectorAll('input[type="date"]')];
async function changeInput(input,value){
 const setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,"value").set;
 await act(async()=>{setter.call(input,value);input.dispatchEvent(new dom.window.Event("input",{bubbles:true}));input.dispatchEvent(new dom.window.Event("change",{bubbles:true}));});
}
test("single calendar selects actual checkout even if another reservation begins that day; quotes and unpaid submit use four nights",async()=>{
 const posts=[],quoteReads=[];
 const {root,render}=mountPage(true,posts,[],false,false,{view:"single",route:"/calendar?from=2027-02-01",quoteReads,reservations:[{id:"next",status:"ACTIVE",checkIn:"2027-02-18",checkOut:"2027-02-20"}]});
 try{
  await render();
  assert.ok(button("Create Reservation").disabled);assert.equal(quoteReads.length,0);
  await act(async()=>cell("2027-02-14").click());
  assert.equal(dateInputs()[0].value,"2027-02-14");assert.equal(dateInputs()[1].value,"");
  assert.ok(button("Create Reservation").disabled);assert.equal(quoteReads.length,0);
  await act(async()=>cell("2027-02-18").click());
  assert.equal(dateInputs()[1].value,"2027-02-18");
  assert.match(cell("2027-02-18").getAttribute("aria-label"),/Check-out.*Booked/);
  assert.notEqual(cell("2027-02-18").style.background,cell("2027-02-17").style.background);
  assert.deepEqual(quoteReads.at(-1),{checkIn:"2027-02-14",checkOut:"2027-02-18"});
  assert.match(document.body.textContent,/4 nights/);assert.match(document.body.textContent,/\$438\.00/);
  assert.ok(!button("Block Dates"));assert.ok(!button("Manual Rate"));
  await changeInput(document.querySelector('input[placeholder="Guest name"]'),"Fixture guest");
  await act(async()=>button("Create Reservation").click());
  assert.equal(posts.length,1);assert.equal(posts[0].checkOut,"2027-02-18");assert.equal(posts[0].paymentState,"NONE");
 }finally{await act(async()=>root.unmount());}
});
test("manual paid date fields reject equal and reversed dates; cross-month one-night checkout is exact",async()=>{
 const posts=[],quoteReads=[];
 const {root,render}=mountPage(true,posts,[],false,false,{view:"actions",route:"/calendar?from=2027-01-31&to=2027-01-31",quoteReads});
 try{
  await render();assert.equal(dateInputs()[1].value,"");assert.ok(button("Create Reservation").disabled);
  await changeInput(dateInputs()[1],"2027-01-31");assert.ok(button("Create Reservation").disabled);assert.equal(quoteReads.length,0);
  await changeInput(dateInputs()[1],"2027-01-30");assert.ok(button("Create Reservation").disabled);assert.equal(quoteReads.length,0);
  await changeInput(dateInputs()[1],"2027-02-01");assert.deepEqual(quoteReads.at(-1),{checkIn:"2027-01-31",checkOut:"2027-02-01"});assert.match(document.body.textContent,/1 night/);assert.match(document.body.textContent,/\$138\.00/);
  await changeInput(document.querySelector('input[placeholder="Guest name"]'),"Fixture guest");
  const pay=[...document.querySelectorAll("select")].find(s=>[...s.options].some(o=>o.value==="PAID"));
  pay.value="PAID";await act(async()=>pay.dispatchEvent(new dom.window.Event("change",{bubbles:true})));
  await act(async()=>button("Create Reservation").click());assert.equal(posts.length,1);assert.equal(posts[0].checkIn,"2027-01-31");assert.equal(posts[0].checkOut,"2027-02-01");assert.equal(posts[0].paymentState,"PAID");
 }finally{await act(async()=>root.unmount());}
});
test("cancel manual mode preserves original inclusive block and nightly-rate selection",async()=>{
 const blockWrites=[],rateWrites=[];
 const {root,render}=mountPage(false,[],[],false,false,{view:"single",route:"/calendar?from=2027-02-01",open:false,blockWrites,rateWrites});
 try{
  await render();await act(async()=>cell("2027-02-14").click());await act(async()=>cell("2027-02-18").click());
  await act(async()=>button("Create Reservation").click());assert.equal(dateInputs()[1].value,"2027-02-18");
  await changeInput(dateInputs()[1],"2027-02-17");
  await act(async()=>button("Cancel").click());await act(async()=>button("Block Dates").click());
  assert.deepEqual(blockWrites,[{startDate:"2027-02-14",endDate:"2027-02-19",reason:"Calendar block"}]);
  await act(async()=>cell("2027-02-14").click());await act(async()=>cell("2027-02-18").click());
  await act(async()=>button("Manual Rate").click());
  await changeInput(document.querySelector('input[placeholder="199.00"]'),"99");
  await act(async()=>button("Apply Manual Rate").click());
  assert.deepEqual(rateWrites[0].rates.map(r=>r.date),["2027-02-14","2027-02-15","2027-02-16","2027-02-17","2027-02-18"]);
 }finally{await act(async()=>root.unmount());}
});

test.after(()=>{dom.window.close();rmSync(temp,{recursive:true,force:true});});
test("cancellation requires confirmation; uncertain outcome hides link, confirmed unpaid closes",async()=>{
 let state="AWAITING_PAYMENT",cancelRequested=false,posts=0;
 globalThis.fetch=async(raw,opts={})=>{
   const current={...request,state,canCancel:state!=="CLOSED_UNPAID",cancelRequested};
   if(String(raw).endsWith("/cancel")){posts++;cancelRequested=true;if(posts===2)state="CLOSED_UNPAID";return reply({kind:posts===1?"PENDING_VERIFICATION":"CLOSED",request:{...current,state,cancelRequested,canCancel:posts===1}});}
   return reply({items:[current]});
 };
 const root=createRoot(document.getElementById("root"));
 try{await act(async()=>root.render(React.createElement(ManualStripePaymentPanel,{apiBase:"https://api.pin-ngo.com",propertyId:"p1",es:true,revision:0,initial:goodLink,onChanged:()=>{}})));
 assert.ok(button("Copiar enlace"));await act(async()=>button("Cancelar solicitud").click());assert.equal(posts,0);
 await act(async()=>button("Confirmar cancelación").click());assert.equal(posts,1);assert.ok(!button("Copiar enlace"));assert.ok(!button("Obtener enlace"));assert.match(document.body.textContent,/fechas siguen retenidas/);
 await act(async()=>button("Verificar cancelación").click());await act(async()=>button("Confirmar cancelación").click());assert.equal(posts,2);assert.match(document.body.textContent,/Solicitud cerrada sin pago/);
 }finally{await act(async()=>root.unmount());}
});

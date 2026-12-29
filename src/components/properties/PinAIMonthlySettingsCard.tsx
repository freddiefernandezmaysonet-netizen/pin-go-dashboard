import {useRef,useState} from "react";
import type {CSSProperties} from "react";
import {useQuery} from "@tanstack/react-query";
import {beginPinAIMonthlyCheckout,cancelPinAIMonthly,enablePinAIHaasIncluded,getPinAIMonthlySettings,getPinAIProperty,setPinAIProperty,PinAIActivationError,type PinAIMonthlySettings} from "../../api/pinAIActivation";
const body:CSSProperties={margin:0,color:"#475569",fontSize:14,lineHeight:1.6};
const button=(disabled:boolean,primary=false):CSSProperties=>({minHeight:44,borderRadius:8,padding:"10px 16px",fontWeight:600,fontFamily:"inherit",fontSize:14,border:`1px solid ${primary?"#1d4ed8":"#cbd5e1"}`,background:primary?"#1d4ed8":"white",color:primary?"white":"#334155",opacity:disabled?.55:1});
export function monthlyPinAIStatus(view:PinAIMonthlySettings,now=Date.now()){
 if(view.exempt)return "Exempt";
 if(view.haas==="REVIEW")return "Hardware membership requires review";
 if(view.haas==="INCLUDED"){
  if(view.monthly&&!["CANCELED","CHECKOUT_EXPIRED"].includes(view.monthly.state))
   return view.monthly.cancelAtPeriodEnd?"HaaS included · waiting for confirmed cancellation":"HaaS included · existing monthly billing requires review";
  return view.enabled&&view.termsVersion===view.haasTerms.version?"Enabled · included in HaaS":"Included in HaaS";
 }
 const row=view.monthly;if(!row)return view.enabled?"Existing terms · optional upgrade":"Disabled";
 if(row.state==="PAID"&&row.paidThrough&&new Date(row.paidThrough).getTime()>now)return row.cancelAtPeriodEnd?"Enabled · ends at renewal":"Enabled · monthly";
 if(["CHECKOUT_PENDING","PAYMENT_PENDING"].includes(row.state))return "Payment confirmation pending";
 if(row.state==="PAST_DUE")return "Payment overdue";
 if(row.state==="PAID_REVIEW"||row.state==="RISK_REVIEW")return "Payment requires review";
 return "Inactive";
}
export function PinAIMonthlySettingsCard({propertyId,legacy}:{propertyId:string;legacy:React.ReactNode}){
 const query=useQuery({queryKey:["pin-ai-monthly",propertyId],queryFn:({signal})=>getPinAIMonthlySettings(propertyId,signal),retry:false});
 const [accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");const working=useRef(false);const view=query.data;
 if(view?.exempt||view&&view.haas==="NOT_INCLUDED"&&!view.monthlyAvailable&&!view.monthly&&view.termsVersion!=="pin-ai-usd-10-property-monthly-v3")return <>{legacy}</>;
 async function submit(action:"checkout"|"included"|"cancel"|"disable-included"|"disable-legacy"){
  if(!view||working.current)return;if((action==="checkout"||action==="included")&&!accepted)return;working.current=true;setBusy(true);setNotice("");
  try{
   if(action==="checkout"){
    const result=await beginPinAIMonthlyCheckout(propertyId,view);const url=new URL(result.checkoutUrl);if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw new Error("Invalid checkout URL");window.location.assign(url.href);return;
   }else if(action==="included") await enablePinAIHaasIncluded(propertyId,view);
   else if(action==="disable-included"||action==="disable-legacy")await setPinAIProperty(await getPinAIProperty(propertyId),false);
   else await cancelPinAIMonthly(propertyId);
   await query.refetch();setNotice(action==="cancel"?"Cancellation requested. Check the confirmed status above.":"Settings updated.");setAccepted(false);
  }catch(error){const code=error instanceof PinAIActivationError?error.code:"";setNotice(code==="PIN_AI_HAAS_REVIEW"?"Your hardware membership needs review. No payment request was created.":"We could not confirm the change. Refresh the status before trying again.");}finally{working.current=false;setBusy(false);}
 }
 const row=view?.monthly;
 const checkout=!!view&&view.monthlyAvailable&&view.haas==="NOT_INCLUDED"&&(!row||["CHECKOUT_PENDING","CHECKOUT_EXPIRED","CANCELED"].includes(row.state));
 const included=!!view&&view.haas==="INCLUDED"&&(!row||["CANCELED","CHECKOUT_EXPIRED"].includes(row.state))&&(view.termsVersion!==view.haasTerms.version||!view.enabled);
 return <section aria-labelledby={`pin-ai-monthly-title-${propertyId}`} style={{border:"1px solid #bfdbfe",borderRadius:18,padding:18,background:"white",display:"grid",gap:14,minWidth:0,color:"#0f172a",overflowWrap:"anywhere"}}>
 <h2 id={`pin-ai-monthly-title-${propertyId}`} style={{margin:0,fontSize:20,fontWeight:600}}>Pin AI · Guest assistance</h2><p style={body}>Answers stay-related questions and follows up on issues for this property.</p>
 {query.isPending?<p role="status" style={body}>Loading settings…</p>:null}{query.isError?<p role="alert" style={body}>We could not load the billing status. No new payment is authorized.</p>:null}
 {view?<><p style={{...body,fontWeight:700}}>Status: {monthlyPinAIStatus(view)}</p>
 {view.haas==="INCLUDED"?<p style={body}>Included in your HaaS membership. No additional monthly or per-reservation Pin AI fee.</p>:view.haas==="REVIEW"?<p style={body}>We need to verify the hardware contract and its assigned property before changing Pin AI billing.</p>:<p style={body}>Optional add-on: USD $10.00 per enabled property per month, plus applicable taxes. No Pin AI charge per reservation after the new monthly terms take effect. Your base membership is billed separately.</p>}
 {view.haas==="INCLUDED"&&row&&!["CANCELED","CHECKOUT_EXPIRED"].includes(row.state)?<p style={body}>An existing separate monthly membership must be confirmed canceled before switching to the included HaaS terms. No new payment request is authorized.</p>:null}
 {view.enabled&&!view.monthly&&view.haas==="NOT_INCLUDED"?<p style={body}>Existing billing terms remain in effect until you accept and pay for the new monthly plan. Prior charges remain separate.</p>:null}
 {row?.cancelAtPeriodEnd&&row.paidThrough?<p style={body}>No further renewal is scheduled. Paid period ends {new Date(row.paidThrough).toLocaleDateString("en-US")}.</p>:null}
 {(checkout||included)?<label style={{...body,display:"flex",gap:12,alignItems:"flex-start",padding:12,background:"#eff6ff",borderRadius:12}}><input type="checkbox" checked={accepted} disabled={busy} onChange={e=>setAccepted(e.target.checked)} style={{width:20,height:20,accentColor:"#1d4ed8"}}/>{included?"I accept the included HaaS Pin AI terms for this property.":"I authorize the recurring USD $10 monthly Pin AI subscription for this property plus applicable taxes. Activation requires confirmed payment. I can stop renewal from these settings."}</label>:null}
 <div style={{display:"flex",flexWrap:"wrap",gap:10}}>{checkout?<button disabled={busy||!accepted} style={button(busy||!accepted,true)} type="button" onClick={()=>void submit("checkout")}>{row?.state==="CHECKOUT_PENDING"?"Continue to secure payment":"Activate with Stripe"}</button>:null}{included?<button disabled={busy||!accepted} style={button(busy||!accepted,true)} type="button" onClick={()=>void submit("included")}>Enable included Pin AI</button>:null}{view.haas==="INCLUDED"&&view.enabled&&view.termsVersion===view.haasTerms.version?<button disabled={busy} style={button(busy)} type="button" onClick={()=>void submit("disable-included")}>Disable Pin AI</button>:null}{view.enabled&&!row&&view.haas==="NOT_INCLUDED"?<button disabled={busy} style={button(busy)} type="button" onClick={()=>void submit("disable-legacy")}>Disable existing Pin AI</button>:null}{row?.canCancel&&["CHECKOUT_PENDING","PAID","PAST_DUE","PAYMENT_PENDING","PAID_REVIEW","RISK_REVIEW","INACTIVE"].includes(row.state)&&!row.cancelAtPeriodEnd?<button disabled={busy} style={button(busy)} type="button" onClick={()=>void submit("cancel")}>{row.state==="CHECKOUT_PENDING"?"Cancel payment request":"Stop monthly renewal"}</button>:null}</div></>:null}
 {notice?<p role="status" style={body}>{notice}</p>:null}<button type="button" style={{...button(busy||query.isFetching),justifySelf:"start"}} disabled={busy||query.isFetching} onClick={()=>void query.refetch()}>Refresh status</button></section>;
}

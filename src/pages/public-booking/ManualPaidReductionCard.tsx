import {useEffect,useRef,useState} from "react";
type Options={available:boolean;status?:"APPLIED"|"HOST_APPROVAL_REQUIRED";currentCheckIn:string;currentCheckOut:string;currency?:string;currentTotalAmount:number;amountCollected:number;reviewReference?:string;operationsState?:string|null;refund?:{state:string;confirmedCents:number;outstandingCents:number;totalCents:number}|null};
type Preview={currentCheckIn:string;currentCheckOut:string;proposedCheckIn:string;proposedCheckOut:string;currentAmount:number;proposedAmount:number;amountCollected:number;differenceCents:number;currency:string;fingerprint:string;frozenTerms:string;reductionPolicy:{outcome:"NO_REFUND_DUE"|"HOST_APPROVAL_REQUIRED";currentNights:number;proposedNights:number;refundAmountCents?:number|null;reviewReason?:string}};
const box={border:"1px solid #dbeafe",borderRadius:16,background:"#fff",padding:16,display:"grid",gap:12} as const;
const btn={border:"1px solid #2563eb",borderRadius:8,padding:"10px 14px",background:"#fff",color:"#173d7d",cursor:"pointer"} as const;
function validPreview(p:unknown):p is Preview{
 const x=p as Preview;
 return !!x&&typeof x.fingerprint==="string"&&/^[a-f0-9]{64}$/.test(x.fingerprint)&&typeof x.frozenTerms==="string"&&
  ["NO_REFUND_DUE","HOST_APPROVAL_REQUIRED"].includes(x.reductionPolicy?.outcome)&&
  Number.isSafeInteger(x.differenceCents)&&x.differenceCents<0&&
  Number.isFinite(x.proposedAmount)&&Number.isFinite(x.amountCollected)&&Number.isFinite(x.currentAmount)&&
  Math.round((x.proposedAmount-x.currentAmount)*100)===x.differenceCents;
}
export function ManualPaidReductionCard({apiBase,guestToken,language,onChanged}:{apiBase:string;guestToken:string;language?:string;onChanged:()=>void}){
 const es=language==="es",base=`${apiBase}/api/public-booking/manage/${encodeURIComponent(guestToken)}/manual-reduction`;
 const [options,setOptions]=useState<Options|null>(null),[checkIn,setCheckIn]=useState(""),[checkOut,setCheckOut]=useState("");
 const [preview,setPreview]=useState<Preview|null>(null),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const attempt=useRef<{fingerprint:string;id:string}|null>(null),lock=useRef(false);
 const t=(a:string,b:string)=>es?a:b;
 const money=(n:number)=>new Intl.NumberFormat(es?"es-PR":"en-US",{style:"currency",currency:"USD"}).format(n);
 async function request(suffix:string,body?:unknown){
  const res=await fetch(base+suffix,{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const d=await res.json().catch(()=>({}));
  if(!res.ok||d.ok!==true)throw Error(d.error??"UNCONFIRMED");
  return d;
 }
 async function refresh(){
  try{const d=await request("");setOptions(d);setCheckIn(d.currentCheckIn);setCheckOut(d.currentCheckOut);return d;}
  catch{setOptions(null);setError(t("No se pudo verificar el estado del cambio. No vuelvas a confirmar sin revisar.","Could not verify change status. Do not confirm again without checking."));return null;}
 }
 useEffect(()=>{setPreview(null);setConsent(false);attempt.current=null;void refresh();},[base]);
 async function review(){
  if(lock.current||!checkIn||!checkOut||checkOut<=checkIn)return;
  lock.current=true;setBusy(true);setError("");setNotice("");setConsent(false);setPreview(null);
  try{const d=await request("/preview",{checkInDate:checkIn,checkOutDate:checkOut});
    if(!validPreview(d.preview))throw Error("INVALID_PREVIEW");setPreview(d.preview);
  }catch(e){setError(e instanceof Error&&e.message==="MANUAL_REDUCTION_ONLY"?t("Este formulario es solo para cambios que reducen el precio. Comunícate con tu anfitrión para otros cambios.","This form only supports lower-price changes. Contact your host for other changes."):t("No se pudo preparar el cambio. Verifica fechas y disponibilidad.","Could not prepare the change. Check dates and availability."));}
  finally{setBusy(false);lock.current=false;}
 }
 async function confirm(){
  if(lock.current||!preview||(preview.reductionPolicy.outcome==="NO_REFUND_DUE"&&!consent))return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   if(attempt.current?.fingerprint!==preview.fingerprint)attempt.current={fingerprint:preview.fingerprint,id:crypto.randomUUID()};
   const d=await request("/confirm",{checkInDate:preview.proposedCheckIn,checkOutDate:preview.proposedCheckOut,clientRequestId:attempt.current.id,
     expectedFingerprint:preview.fingerprint,acceptNoRefundReduction:preview.reductionPolicy.outcome==="NO_REFUND_DUE"&&consent});
   if(!["APPLIED","HOST_APPROVAL_REQUIRED"].includes(d.status)||d.refundConfirmedCents!==0)throw Error("INVALID_RESPONSE");
   setNotice(d.status==="APPLIED"?t("Cambio registrado sin reembolso. Revisa las fechas actualizadas y espera las instrucciones de acceso confirmadas.","Change recorded without a refund. Review the updated dates and wait for confirmed access instructions."):
     t("Solicitud registrada para aprobación del anfitrión. Tus fechas y el pago original siguen vigentes; no se ha emitido un reembolso.","Request recorded for host approval. Your original dates and payment remain valid; no refund has been issued."));
   setPreview(null);setConsent(false);attempt.current=null;await refresh();onChanged();
  }catch{setError(t("No se confirmó el resultado. Verifica el estado antes de reintentar.","The result was not confirmed. Verify status before retrying."));}
  finally{setBusy(false);lock.current=false;}
 }
 async function withdraw(){
  if(lock.current||!options?.reviewReference||options.status!=="HOST_APPROVAL_REQUIRED")return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{const d=await request("/withdraw",{reference:options.reviewReference});if(d.status!=="CANCELLED")throw Error("UNCONFIRMED");
   setNotice(t("Solicitud retirada. Las fechas y pago original permanecen iguales.","Request withdrawn. Original dates and payment are unchanged."));await refresh();onChanged();
  }catch{setError(t("No se pudo verificar si la solicitud se retiró.","Could not verify that the request was withdrawn."));}
  finally{setBusy(false);lock.current=false;}
 }
 function edit(){setPreview(null);setConsent(false);setNotice("");}
 return <section style={box} aria-label={t("Cambiar fechas de reserva pagada","Change dates of paid reservation")}>
   <h2 style={{margin:0}}>{t("Solicitar cambio de fechas","Request a date change")}</h2>
   <p style={{margin:0}}>{t("La política aceptada al pagar determina si corresponde un reembolso. Se muestran las condiciones antes de confirmar.","The policy accepted at payment determines whether a refund applies. Review the terms before confirming.")}</p>
   {options?.status==="HOST_APPROVAL_REQUIRED"&&<div role="status">{t("Pendiente de aprobación del anfitrión. No se han cambiado las fechas ni devuelto dinero.","Awaiting host approval. Dates have not changed and no money has been refunded.")}<br/><button style={btn} disabled={busy} onClick={()=>void withdraw()}>{t("Retirar solicitud","Withdraw request")}</button></div>}
   {options?.status==="APPLIED"&&<div role="status">{t("Cambio registrado. Precio actualizado: ","Change recorded. Updated price: ")}{money(options.currentTotalAmount)} · {t("Importe cobrado originalmente: ","Gross amount collected: ")}{money(options.amountCollected)}
     {options.refund&&<p>{t("Reembolso confirmado: ","Confirmed refund: ")}{money(options.refund.confirmedCents/100)} · {t("Por confirmar: ","Outstanding: ")}{money(options.refund.outstandingCents/100)} {options.refund.state==="REVIEW"&&t("Requiere revisión.","Requires review.")}</p>}{options.operationsState&&options.operationsState!=="DONE"&&<p>{t("La actualización operativa todavía requiere verificación.","The operational update still needs verification.")}</p>}</div>}
   {options?.available&&!preview&&<><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
       <label>{t("Entrada","Check-in")}<input type="date" value={checkIn} onChange={e=>{setCheckIn(e.target.value);edit();}}/></label>
       <label>{t("Salida","Check-out")}<input type="date" value={checkOut} onChange={e=>{setCheckOut(e.target.value);edit();}}/></label>
     </div><button type="button" style={btn} disabled={busy||!checkIn||!checkOut||checkOut<=checkIn} onClick={()=>void review()}>{t("Revisar cambio","Review change")}</button></>}
   {preview&&<div style={{display:"grid",gap:8}}>
     <div>{t("Fechas actuales","Current dates")}: {preview.currentCheckIn} – {preview.currentCheckOut} · {money(preview.currentAmount)}</div>
     <div>{t("Fechas propuestas","Proposed dates")}: {preview.proposedCheckIn} – {preview.proposedCheckOut} · {money(preview.proposedAmount)}</div>
     <div>{t("Importe cobrado","Amount collected")}: {money(preview.amountCollected)} · {t("Diferencia de precio","Price difference")}: {money(preview.differenceCents/100)}</div>
     <details><summary>{t("Política aceptada al pagar","Policy accepted at payment")}</summary><p style={{whiteSpace:"pre-wrap"}}>{preview.frozenTerms}</p></details>
     {preview.reductionPolicy.outcome==="NO_REFUND_DUE"?
       <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t("Acepto cambiar las fechas sin recibir un reembolso de la diferencia.","I accept the date change without a refund of the price difference.")}</label>:
       <p>{t("La diferencia requiere aprobación del anfitrión. Aún no hay un importe de reembolso aprobado.","The difference requires host approval. No refund amount has been approved yet.")}</p>}
     <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={btn} disabled={busy||(preview.reductionPolicy.outcome==="NO_REFUND_DUE"&&!consent)} onClick={()=>void confirm()}>{preview.reductionPolicy.outcome==="NO_REFUND_DUE"?t("Confirmar sin reembolso","Confirm without refund"):t("Solicitar aprobación","Request approval")}</button>
     <button style={btn} disabled={busy} onClick={edit}>{t("Editar fechas","Edit dates")}</button></div>
   </div>}
   <button type="button" style={btn} disabled={busy} onClick={()=>void refresh()}>{t("Verificar estado","Check status")}</button>
   {error&&<p role="alert" style={{color:"#991b1b",margin:0}}>{error}</p>}
   {notice&&<p role="status" style={{margin:0}}>{notice}</p>}
 </section>;
}

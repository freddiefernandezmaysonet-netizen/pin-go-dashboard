import {useCallback,useEffect,useRef,useState} from "react";
type Review={reference:string;status:"HOST_APPROVAL_REQUIRED"|"APPLIED";currentCheckIn:string;currentCheckOut:string;proposedCheckIn:string;proposedCheckOut:string;currentTotalAmount:number;proposedTotalAmount:number;differenceCents:number;currency:string;amountCollected:number;reviewReason:string|null;operationsState?:string|null;refund:{amountCents:number;confirmedCents:number;outstandingCents:number;state:string;operationsState:string}|null};
const box={display:"grid",gap:8,background:"#f8fafc",border:"1px solid #dbeafe",borderRadius:12,padding:14,marginTop:12,fontFamily:"inherit",fontSize:13,color:"#0f172a"} as const;
const btn={border:"1px solid #bfdbfe",borderRadius:12,minHeight:40,padding:"8px 14px",background:"#fff",color:"#1d4ed8",fontFamily:"inherit",fontSize:13,fontWeight:800,cursor:"pointer"} as const;
export function ManualReductionReviewPanel({apiBase,reservationId,timezone,es,onChanged}:{apiBase:string;reservationId:string;timezone?:string|null;es:boolean;onChanged:()=>void}){
 const path=`${apiBase}/api/dashboard/reservations/${encodeURIComponent(reservationId)}/manual-stripe-reduction`;
 const [review,setReview]=useState<Review|null>(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState<"approve"|"decline"|null>(null),[error,setError]=useState("");
 const running=useRef(false);
 const t=(a:string,b:string)=>es?a:b;
 const money=(v:number)=>new Intl.NumberFormat(es?"es-PR":"en-US",{style:"currency",currency:"USD"}).format(v);
 const day=(v:string)=>new Date(v).toLocaleDateString(es?"es-PR":"en-US",{timeZone:timezone??"America/Puerto_Rico",year:"numeric",month:"short",day:"numeric"});
 const refresh=useCallback(async()=>{
  try{const r=await fetch(path,{credentials:"include",cache:"no-store"}),d=await r.json();if(!r.ok||d.ok!==true)throw Error();
   setReview(d.status??null);
  }catch{setReview(null);setError(es?"No fue posible verificar la solicitud de reducción.":"Could not verify reduction request.");}
 },[path,es]);
 useEffect(()=>{setConfirm(null);void refresh();},[refresh]);
 async function act(action:"approve"|"decline"){
  if(running.current||!review||review.status!=="HOST_APPROVAL_REQUIRED"||confirm!==action)return;
  running.current=true;setBusy(true);setError("");setConfirm(null);
  try{const r=await fetch(path+"/"+action,{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({reference:review.reference,...(action==="approve"?{expectedRefundCents:-review.differenceCents}:{})})});
    const d=await r.json();if(!r.ok||d.ok!==true)throw Error();
    await refresh();onChanged();
  }catch{setError(t("Resultado no confirmado. Verifica el estado antes de reintentar.","Result not confirmed. Check status before retrying."));await refresh();}
  finally{running.current=false;setBusy(false);}
 }
 if(!review&&!error)return null;
 return <section style={box} aria-label={t("Reducción de precio","Price reduction")}>
  <strong>{t("Solicitud de reducción de precio","Price reduction request")}</strong>
  {review&&<>
   <div>{t("Actualmente","Current")}: {day(review.currentCheckIn)} – {day(review.currentCheckOut)} · {money(review.currentTotalAmount)}</div>
   <div>{t("Propuesto","Proposed")}: {day(review.proposedCheckIn)} – {day(review.proposedCheckOut)} · {money(review.proposedTotalAmount)}</div>
   <div>{t("Importe cobrado","Gross collected")}: {money(review.amountCollected)}</div>
   {review.status==="HOST_APPROVAL_REQUIRED"?<>
    <span>{t("Las fechas originales siguen vigentes. Aprobar registra las nuevas fechas si están disponibles y autoriza devolver exactamente ","The original dates remain valid. Approval records the new dates if available and authorizes a refund of exactly ")}{money(-review.differenceCents/100)}.</span>
    {confirm?<div style={{display:"flex",gap:8,flexWrap:"wrap"}}><span>{confirm==="approve"?t("Confirma que autorizas este reembolso.","Confirm that you authorize this refund."):t("¿Rechazar la solicitud sin cambiar fechas ni pago?","Decline with no date or payment changes?")}</span>
      <button style={btn} disabled={busy} onClick={()=>void act(confirm)}>{t("Confirmar","Confirm")}</button><button style={btn} disabled={busy} onClick={()=>setConfirm(null)}>{t("Volver","Back")}</button></div>:
     <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={btn} disabled={busy} onClick={()=>setConfirm("approve")}>{t("Aprobar y devolver ","Approve and refund ")}{money(-review.differenceCents/100)}</button>
      <button style={btn} disabled={busy} onClick={()=>setConfirm("decline")}>{t("Rechazar","Decline")}</button></div>}
   </>:<>
    <span>{t("Cambio registrado.","Change recorded.")}</span>
    {review.refund?<><span>{t("Reembolso confirmado: ","Confirmed refund: ")}{money(review.refund.confirmedCents/100)} · {t("Por confirmar: ","Outstanding: ")}{money(review.refund.outstandingCents/100)}</span>
     {review.refund.state==="REVIEW"&&<span style={{color:"#991b1b"}}>{t("Requiere revisión del reembolso. No emitas otro reembolso.","Refund requires review. Do not issue another refund.")}</span>}
     {review.refund.operationsState!=="DONE"&&<span>{t("Actualización operativa pendiente de verificar.","Operational update remains unverified.")}</span>}</>:<><span>{t("El huésped confirmó sin reembolso.","Guest confirmed without a refund.")}</span>{review.operationsState&&review.operationsState!=="DONE"&&<span>{t("Actualización operativa pendiente de verificar.","Operational update remains unverified.")}</span>}</>}
   </>}
  </>}
  <button type="button" style={btn} disabled={busy} onClick={()=>void refresh()}>{t("Actualizar estado","Refresh status")}</button>
  {error&&<span role="alert" style={{color:"#991b1b"}}>{error}</span>}
 </section>;
}

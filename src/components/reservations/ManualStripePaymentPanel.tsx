import {useCallback,useEffect,useRef,useState} from "react";
import type {CSSProperties} from "react";
import {parsePaymentRequest,parsePaymentLink,paymentStatusLabel} from "./manualStripePaymentFlow";
import type {PaymentRequestView,LinkView} from "./manualStripePaymentFlow";
// Match the existing Calendar / Reservation Detail cards and controls.
const section:CSSProperties={fontFamily:"inherit",fontSize:13,color:"#0f172a",background:"#fff",border:"1px solid #bfdbfe",borderRadius:16,padding:16,display:"grid",gap:12,minWidth:0,marginTop:16};
const card:CSSProperties={background:"#f8fafc",border:"1px solid #dbeafe",borderRadius:12,padding:14,display:"grid",gap:8,minWidth:0};
const actions:CSSProperties={display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"};
const header:CSSProperties={...actions,justifyContent:"space-between"};
const button:CSSProperties={fontFamily:"inherit",fontSize:13,fontWeight:800,color:"#1d4ed8",background:"#fff",border:"1px solid #bfdbfe",borderRadius:12,minHeight:40,padding:"8px 14px",cursor:"pointer"};
const primary:CSSProperties={...button,color:"#fff",background:"#0f172a",borderColor:"#0f172a"};
const input:CSSProperties={fontFamily:"inherit",fontSize:13,fontWeight:700,color:"#0f172a",border:"1px solid #bfdbfe",borderRadius:12,padding:"10px 12px",width:"100%",boxSizing:"border-box",minWidth:0,background:"#fff"};
type Props={apiBase:string;propertyId:string;targetReservationId?:string;es:boolean;revision:number;initial:LinkView|null;issuanceEnabled?:boolean;onChanged:()=>void;};
export function ManualStripePaymentPanel({apiBase,propertyId,targetReservationId,es,revision,initial,issuanceEnabled=true,onChanged}:Props){
 const endpoint=`${apiBase}/api/dashboard/properties/${encodeURIComponent(propertyId)}/manual-payment-requests`;
 const [items,setItems]=useState<PaymentRequestView[]>([]);
 const [link,setLink]=useState<LinkView|null>(null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [loaded,setLoaded]=useState(false);
 const [cancelConfirm,setCancelConfirm]=useState<string|null>(null);
 const latest=useRef(0);
 const refresh=useCallback(async()=>{
   const sequence=++latest.current;
   try{
     const res=await fetch(endpoint+(targetReservationId?"?targetReservationId="+encodeURIComponent(targetReservationId):""),{credentials:"include",cache:"no-store"});
     if(!res.ok)throw Error("STATUS_UNAVAILABLE");
     const data=await res.json();
     if(!Array.isArray(data.items))throw Error("INVALID_RESPONSE");
     if(sequence===latest.current){
       const verified=data.items.map((x:unknown)=>parsePaymentRequest(x,propertyId));
       if(targetReservationId&&verified.some((item:PaymentRequestView)=>item.kind!=="DATE_CHANGE"||item.targetReservationId!==targetReservationId))throw Error("INVALID_RESPONSE");
       setItems(verified);setLoaded(true);
       // A lost create response can be recovered by exact durable request ID.
       try{
         const key=`pingo-manual-stripe-request:${propertyId}`;
         const outstanding=sessionStorage.getItem(key);
         if(outstanding && verified.some((item:PaymentRequestView)=>item.clientRequestId===outstanding))
           sessionStorage.removeItem(key);
       }catch{/* browser storage unavailable; do not infer result */}
     }
   }catch{if(sequence===latest.current){setLoaded(false);setNotice(es?"No se pudo verificar el estado.":"Could not verify status.");}}
 },[endpoint,propertyId,targetReservationId,es]);
 useEffect(()=>{void refresh();return()=>{latest.current++;};},[refresh,revision]);
 useEffect(()=>{if(initial?.request.propertyId===propertyId&&(!targetReservationId||initial.request.targetReservationId===targetReservationId)){setLink(initial);setItems(old=>[initial.request,...old.filter(x=>x.id!==initial.request.id)]);}},[initial,propertyId,targetReservationId]);
 async function requestLink(id:string){
   if(!issuanceEnabled||busy)return;
   setBusy(true);setNotice("");
   try{
     const res=await fetch(`${endpoint}/${encodeURIComponent(id)}/link`,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
     if(!res.ok){const response=await res.json().catch(()=>({}));if(response.error==="PAYMENT_LINK_WINDOW_UNAVAILABLE"){setLink(null);await refresh();onChanged();throw Error("PAYMENT_LINK_WINDOW_UNAVAILABLE");}throw Error("LINK_UNAVAILABLE");}
     const data=parsePaymentLink(await res.json(),propertyId);
     if(targetReservationId&&data.request.targetReservationId!==targetReservationId)throw Error("REQUEST_MISMATCH");
     setLink(data);await refresh();onChanged();
   }catch(e){setNotice(e instanceof Error&&e.message==="PAYMENT_LINK_WINDOW_UNAVAILABLE"?(es?"No queda tiempo suficiente para crear el enlace. Verifica el estado de la solicitud.":"There is not enough time to create the link. Check the request status."):(es?"No se pudo obtener el enlace. Verifica el estado antes de reintentar.":"Could not retrieve the link. Check status before retrying."));}
   finally{setBusy(false);}
 }
 async function copyLink(){
   if(!issuanceEnabled||!loaded||link?.kind!=="LINK"||link.expiresAt*1000<=Date.now()||items.find(x=>x.id===link.request.id)?.state!=="AWAITING_PAYMENT"||items.find(x=>x.id===link.request.id)?.cancelRequested)return;
   try{await navigator.clipboard.writeText(link.url);setNotice(es?"Enlace copiado.":"Link copied.");}
   catch{setNotice(es?"Selecciona el enlace y cópialo manualmente.":"Select and copy the link manually.");}
 }
 async function email(id:string){
   if(!issuanceEnabled||busy)return;
   setBusy(true);setNotice("");
   try{
     const r=await fetch(`${endpoint}/${encodeURIComponent(id)}/email`,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
     const data=await r.json();
     if(!r.ok||data.status!=="SENT")throw Error("EMAIL_NOT_CONFIRMED");
     setNotice(es?"Stripe: solicitud de pago enviada por correo.":"Stripe payment request email sent.");
   }catch{setNotice(es?"Envío no confirmado. Verifica antes de reenviar.":"Delivery not confirmed. Verify before sending again.");}
   finally{setBusy(false);}
 }
 async function cancel(id:string){
   if(busy)return;
   setBusy(true);setNotice("");setLink(null);setCancelConfirm(null);
   try{
     const res=await fetch(`${endpoint}/${encodeURIComponent(id)}/cancel`,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
     if(!res.ok)throw Error("CANCELLATION_NOT_VERIFIED");
     const data=await res.json(),item=parsePaymentRequest(data.request,propertyId);
     if(item.id!==id)throw Error("REQUEST_MISMATCH");
     setItems(prev=>prev.map(x=>x.id===id?item:x));
     setNotice(item.state==="CLOSED_UNPAID"?(es?"Solicitud cerrada sin pago. Fechas liberadas en Pin&Go.":"Request closed unpaid. Dates released in Pin&Go."):
       item.state==="CONFIRMED"?(es?"Stripe confirmó el pago; la reserva sigue confirmada.":"Stripe confirmed payment; the reservation remains confirmed."):
       (es?"Cancelación pendiente de verificación. Las fechas siguen retenidas hasta confirmar el estado del pago.":"Cancellation awaiting verification. Dates remain held until payment status is confirmed."));
   }catch{setNotice(es?"No se pudo verificar la cancelación. No liberes las fechas ni vuelvas a enviar el enlace.":"Cancellation could not be verified. Do not unblock dates or resend the link.");}
   finally{await refresh();onChanged();setBusy(false);}
 }
 const current=items.find(x=>x.id===link?.request.id);
 const showLink=issuanceEnabled&&loaded&&link?.kind==="LINK"&&current?.state==="AWAITING_PAYMENT"&&!current?.cancelRequested&&link.expiresAt*1000>Date.now();
 return <section style={section} aria-label={es?"Solicitudes de pago Stripe":"Stripe payment requests"}>
   <div style={header}><strong style={{fontSize:15,fontWeight:950,color:"#0f172a"}}>{es?"Solicitudes de pago Stripe":"Stripe payment requests"}</strong>
    <button type="button" style={button} disabled={busy} onClick={()=>{void refresh();onChanged();}}>{es?"Actualizar estado":"Refresh status"}</button></div>
   {!issuanceEnabled&&<p>{es?"La emisión de enlaces nuevos está pausada. Puedes verificar o cancelar solicitudes existentes.":"New links are paused. You can review or cancel existing requests."}</p>}
   {loaded&&items.length===0&&<p>{es?"No hay solicitudes registradas.":"No requests recorded."}</p>}
   {items.map(item=><article key={item.id} style={card} data-payment-state={item.state}>
      <strong>{item.kind==="DATE_CHANGE"?(es?"Cambio de fechas · ":"Date change · "):""}{item.kind==="DATE_CHANGE"&&item.state==="CONFIRMED"?(es?"Pago confirmado y cambio aplicado":"Payment confirmed and change applied"):paymentStatusLabel(item.state,es)}</strong>
      {item.kind==="DATE_CHANGE"&&item.state!=="CONFIRMED"&&<span>{es?"Las fechas originales siguen vigentes hasta confirmar el pago y el cambio.":"Original dates remain valid until payment and the change are confirmed."}</span>}
      {item.reviewReason==="PAYMENT_CONFIRMED_AFTER_ARRIVAL_CUTOFF"&&<span>{es?"Stripe confirmó el pago después de la hora de llegada. No se ha activado la reservación. Requiere revisión.":"Stripe confirmed payment after arrival time. The reservation has not been activated. Review required."}</span>}
      {item.reviewReason==="PAYMENT_LINK_WINDOW_UNAVAILABLE"&&item.state==="CLOSED_UNPAID"&&<span>{es?"No hubo tiempo suficiente para emitir un enlace. Se liberaron las fechas de esta solicitud.":"There was not enough time to issue a link. This request’s dates were released."}</span>}
      <span>{item.checkIn} → {item.checkOut} · {new Intl.NumberFormat(es?"es-PR":"en-US",{style:"currency",currency:"USD"}).format(item.amountCents/100)}</span>
      {item.state==="CONFIRMED"&&item.reservationNumber&&<span>#{item.reservationNumber}</span>}
      {issuanceEnabled&&!item.cancelRequested&&(item.state==="HOLD_STAGED"||item.state==="AWAITING_PAYMENT")&&<div style={actions}>
        <button style={primary} type="button" disabled={busy} onClick={()=>void requestLink(item.id)}>{es?"Obtener enlace":"Get payment link"}</button>
        {item.state==="AWAITING_PAYMENT"&&item.canEmail&&<button style={button} type="button" disabled={busy} onClick={()=>void email(item.id)}>{es?"Enviar por correo":"Send by email"}</button>}
      </div>}
      {item.cancelRequested&&item.state!=="CLOSED_UNPAID"&&item.state!=="CONFIRMED"&&<span>{es?"Cancelación solicitada · no liberar fechas manualmente":"Cancellation requested · do not unblock manually"}</span>}
      {item.canCancel&&loaded&&<div style={actions}>
        {cancelConfirm===item.id?<><span>{es?"¿Cancelar solicitud? Solo se liberará si Stripe confirma que no hay pago.":"Cancel request? Dates will only be released if Stripe confirms no payment."}</span>
          <button type="button" style={button} disabled={busy} onClick={()=>void cancel(item.id)}>{es?"Confirmar cancelación":"Confirm cancellation"}</button>
          <button type="button" style={button} onClick={()=>setCancelConfirm(null)}>{es?"Volver":"Back"}</button></>:
          <button type="button" style={button} disabled={busy} onClick={()=>setCancelConfirm(item.id)}>{item.cancelRequested?(es?"Verificar cancelación":"Verify cancellation"):(es?"Cancelar solicitud":"Cancel request")}</button>}
      </div>}
   </article>)}
   {showLink&&link.kind==="LINK"&&<div style={card}>
     <span>{es?"Enlace válido hasta":"Link valid through"} {new Date(link.expiresAt*1000).toLocaleString(es?"es-PR":"en-US",{timeZone:"America/Puerto_Rico"})} (PR)</span>
     <input aria-label={es?"Enlace de pago":"Payment link"} readOnly value={link.url} style={input}/>
     <button style={button} type="button" onClick={()=>void copyLink()}>{es?"Copiar enlace":"Copy link"}</button>
   </div>}
   {notice&&<p role="status">{notice}</p>}
 </section>;
}

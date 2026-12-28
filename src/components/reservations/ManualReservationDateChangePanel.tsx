import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  buildManualReservationDateChangeReviewModel,
  confirmManualReservationDateChange,
  dateKeyInTimezone,
  nightsBetween,
  requestManualReservationDateChangePreview,
  requestManualDateIncreaseLink,
} from "./manualReservationDateChangeFlow.js";

import {ManualReductionReviewPanel} from "./ManualReductionReviewPanel";
import {ManualStripePaymentPanel} from "./ManualStripePaymentPanel";
import {parsePaymentLink,type LinkView} from "./manualStripePaymentFlow";

const API_BASE = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_BASE || "https://api.pin-ngo.com";

type ReservationSummary = {
  id: string;
  source?: string | null;
  manualStripePayment?: boolean;
  manualStripePaymentLinksEnabled?:boolean;
  manualStripePaymentManagementEnabled?:boolean;
  status?: string | null;
  checkIn: string;
  checkOut: string;
  totalAmount?: number | null;
  currency?: string | null;
  property?: { id?:string;timezone?: string | null } | null;
};

type DateChangePreview = {
  reservationUpdatedAt: string;
  current: { checkIn: string; checkOut: string; totalAmount: number | null; currency: string };
  proposed: { checkIn: string; checkOut: string; nights: number; totalAmount: number; currency: string };
  difference: number | null;
  paymentHandledOutsidePinGo: boolean;
  paymentAction?: "NO_PAYMENT_REQUIRED" | "PRICE_CHANGE_REVIEW_REQUIRED" | "ADDITIONAL_PAYMENT_REQUIRED";
  reductionPolicy?:{outcome:string;nonRefundableReasons:string[]};
};

function money(value: number | null | undefined, currency = "usd") {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: String(currency || "usd").toUpperCase(),
  }).format(Number(value));
}

export function ManualReservationDateChangePanel() {
  const { id } = useParams();
  const [reservation, setReservation] = useState<ReservationSummary | null>(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [editing, setEditing] = useState(false);
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState<DateChangePreview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [paymentLink,setPaymentLink]=useState<LinkView|null>(null);
  const [paymentRevision,setPaymentRevision]=useState(0);
  const paymentAttemptRef=useRef<{fingerprint:string;id:string}|null>(null);
  const inFlight=useRef(false);
  // Reservation Detail is an English Dashboard surface, not the guest portal.
  const es=false;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!id) return;
      try {
        const response = await fetch(`${API_BASE}/api/dashboard/reservations/${encodeURIComponent(id)}`, { credentials: "include" });
        if (!response.ok) return;
        const data = (await response.json()) as ReservationSummary;
        if (cancelled) return;
        setReservation(data);
        // Refreshing provider status must not overwrite an in-progress edit.
        if(!editing){setCheckIn(dateKeyInTimezone(data.checkIn, data.property?.timezone));
          setCheckOut(dateKeyInTimezone(data.checkOut, data.property?.timezone));}
      } catch {
        // Reservation Detail owns the primary load/error experience.
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id,paymentRevision,editing]);

  const proposedNights = useMemo(() => nightsBetween(checkIn, checkOut), [checkIn, checkOut]);
  const reviewModel = useMemo(() => {
    if (!preview) return null;
    return buildManualReservationDateChangeReviewModel({
      preview,
      timezone: reservation?.property?.timezone,
    });
  }, [preview, reservation?.property?.timezone]);

  if (!reservation || String(reservation.source ?? "").toUpperCase() !== "MANUAL" || String(reservation.status ?? "").toUpperCase() !== "ACTIVE") return null;

  async function reviewChange() {
    if (!id || !checkIn || !checkOut || proposedNights <= 0) return;
    try {
      setWorking(true);
      setError(null);
      setMessage(null);
      setPreview(null);
      const reviewed = await requestManualReservationDateChangePreview({
        apiBase: API_BASE,
        reservationId: id,
        checkInDate: checkIn,
        checkOutDate: checkOut,
      });
      setPreview(reviewed as DateChangePreview);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to review reservation change.");
    } finally {
      setWorking(false);
    }
  }

  async function confirmChange() {
    if (!id || !preview || inFlight.current) return;
    inFlight.current=true;
    try {
      setWorking(true);
      setError(null);
      setMessage(null);
      if(preview.paymentAction==="ADDITIONAL_PAYMENT_REQUIRED"){
        const propertyId=reservation?.property?.id;
        if(!propertyId||!reservation.manualStripePaymentLinksEnabled)throw Error("Payment links are unavailable.");
        const fingerprint=JSON.stringify([id,preview.reservationUpdatedAt,preview.proposed.checkIn,preview.proposed.checkOut,preview.proposed.totalAmount]);
        if(paymentAttemptRef.current?.fingerprint!==fingerprint)paymentAttemptRef.current={fingerprint,id:crypto.randomUUID()};
        const data=await requestManualDateIncreaseLink({apiBase:API_BASE,propertyId,reservationId:id,preview,
          timezone:reservation.property?.timezone,clientRequestId:paymentAttemptRef.current.id});
        setPaymentLink(parsePaymentLink(data,propertyId));
        setPaymentRevision(x=>x+1);
        setMessage(es?"Solicitud registrada. Las fechas originales siguen vigentes hasta confirmar el pago y el cambio.":"Request recorded. The original dates remain valid until payment and the change are confirmed.");
        setEditing(false);setPreview(null);paymentAttemptRef.current=null;
        return;
      }
      await confirmManualReservationDateChange({
        apiBase: API_BASE,
        reservationId: id,
        preview,
        timezone: reservation.property?.timezone,
      });
      setMessage("Reservation dates and pricing updated successfully.");
      setEditing(false);
      window.setTimeout(() => window.location.reload(), 1000);
    } catch (caught) {
      if(preview.paymentAction==="ADDITIONAL_PAYMENT_REQUIRED"){
        // Keep the reviewed proposal and exact idempotency key for an uncertain
        // response. The persisted list remains the authority after a reload.
        setPaymentRevision(x=>x+1);
        setError(es?"No se confirmó el enlace. Revisa el estado antes de reintentar.":"Payment link not confirmed. Check status before retrying.");
      }else{
        setPreview(null);
        setError(caught instanceof Error ? caught.message : "Unable to update reservation dates. Review the change again.");
      }
    } finally {
      inFlight.current=false;
      setWorking(false);
    }
  }

  const currentCheckIn = dateKeyInTimezone(reservation.checkIn, reservation.property?.timezone);
  const currentCheckOut = dateKeyInTimezone(reservation.checkOut, reservation.property?.timezone);
  const currentNights = nightsBetween(currentCheckIn, currentCheckOut);

  return (
    <div style={{ border: "1px solid #dbeafe", borderRadius: 16, padding: 16, background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: "#111827" }}>Stay dates</div>
          <div style={{ marginTop: 4, fontSize: 13, color: "#6b7280" }}>{reservation.manualStripePayment ? "Review the dates and the price. If the total stays the same, the original Stripe payment is preserved." : "Change this manual reservation. Review the new Pin&Go price before confirming; payment remains outside Pin&Go."}</div>
        </div>
        {!editing ? <button type="button" onClick={() => { setEditing(true); setMessage(null); setError(null); setPreview(null); }} style={{ border: "1px solid #2563eb", background: "#2563eb", color: "#fff", borderRadius: 10, padding: "9px 14px", fontWeight: 700, cursor: "pointer" }}>Change dates</button> : null}
      </div>

      {editing ? <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 16 }}>
          <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700 }}>Check-in<input type="date" value={checkIn} onChange={(event) => { setCheckIn(event.target.value); setPreview(null); }} style={{ padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }} /></label>
          <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700 }}>Check-out<input type="date" value={checkOut} onChange={(event) => { setCheckOut(event.target.value); setPreview(null); }} style={{ padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }} /></label>
        </div>

        {!reviewModel ? <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: "#f8fafc", fontSize: 13, color: "#374151" }}>
          <strong>Current reservation</strong><br />{currentCheckIn} – {currentCheckOut} · {currentNights} nights · {money(reservation.totalAmount, reservation.currency ?? "usd")}<br /><br />
          <strong>Proposed dates</strong><br />{checkIn || "—"} – {checkOut || "—"} · {proposedNights} nights
        </div> : null}

        {reviewModel ? <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: "#f8fafc", border: "1px solid #dbeafe", fontSize: 13, color: "#374151", lineHeight: 1.6 }}>
          <strong>Review before confirming</strong><br /><br />
          <strong>Current reservation</strong><br />{reviewModel.current.checkInDate} – {reviewModel.current.checkOutDate} · {reviewModel.current.nights} nights<br />{money(reviewModel.current.totalAmount, reviewModel.current.currency)}<br /><br />
          <strong>Proposed reservation</strong><br />{reviewModel.proposed.checkInDate} – {reviewModel.proposed.checkOutDate} · {reviewModel.proposed.nights} nights<br />{money(reviewModel.proposed.totalAmount, reviewModel.proposed.currency)}<br /><br />
          <strong>Price difference</strong><br />{reviewModel.difference == null ? "—" : `${reviewModel.difference >= 0 ? "+" : ""}${money(reviewModel.difference, reviewModel.proposed.currency)}`}<br />
          <span style={{ color: "#6b7280" }}>{reviewModel.paymentAction === "NO_PAYMENT_REQUIRED" ? "No additional payment or refund is required. The original Stripe payment remains intact." : reviewModel.paymentAction === "ADDITIONAL_PAYMENT_REQUIRED" ? (es?"Crear el enlace para cobrar únicamente la diferencia. Las fechas originales no cambiarán hasta que Stripe confirme el pago y Pin&Go aplique el ajuste.":"Create a link for only the additional amount. Original dates stay unchanged until Stripe confirms payment and Pin&Go applies the change.") : reviewModel.paymentAction === "PRICE_CHANGE_REVIEW_REQUIRED" ? (reviewModel.reductionPolicy?.outcome==="NO_REFUND_DUE"?(es?"La política original no permite reembolso por esta reducción. Se requiere confirmar las condiciones antes de cambiar fechas.":"The original policy does not refund this reduction. Confirmation of the terms is required before changing dates.") : (es?"Las fechas y el pago original no han cambiado. Se requiere revisar la diferencia y cualquier reembolso.":"The original dates and payment remain unchanged. Any refund requires review.")) : "Payment is handled outside Pin&Go. Confirming updates the reservation and its operational schedule; it does not create a Stripe charge."}</span>
        </div> : null}

        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          {!reviewModel ? <button type="button" disabled={working || proposedNights <= 0} onClick={reviewChange} style={{ border: "1px solid #2563eb", background: "#2563eb", color: "#fff", borderRadius: 10, padding: "10px 14px", fontWeight: 700, cursor: working ? "default" : "pointer", opacity: working || proposedNights <= 0 ? 0.65 : 1 }}>{working ? "Calculating..." : "Review change"}</button> : <button type="button" disabled={working || reviewModel.paymentAction === "PRICE_CHANGE_REVIEW_REQUIRED" || (reviewModel.paymentAction==="ADDITIONAL_PAYMENT_REQUIRED"&&!reservation.manualStripePaymentLinksEnabled)} onClick={confirmChange} style={{ border: "1px solid #2563eb", background: "#2563eb", color: "#fff", borderRadius: 10, padding: "10px 14px", fontWeight: 700, cursor: working ? "default" : "pointer", opacity: working ? 0.65 : 1 }}>{working ? (es?"Procesando…":"Updating...") : reviewModel.paymentAction==="ADDITIONAL_PAYMENT_REQUIRED"?(es?"Crear enlace de pago adicional":"Create additional payment link"):"Confirm change"}</button>}
          {reviewModel ? <button type="button" disabled={working} onClick={() => setPreview(null)} style={{ border: "1px solid #d1d5db", background: "#fff", color: "#374151", borderRadius: 10, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Edit dates</button> : null}
          <button type="button" disabled={working} onClick={() => { setEditing(false); setCheckIn(currentCheckIn); setCheckOut(currentCheckOut); setError(null); setPreview(null); }} style={{ border: "1px solid #d1d5db", background: "#fff", color: "#374151", borderRadius: 10, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>Cancel</button>
        </div>
      </> : null}

      {(reservation.manualStripePaymentLinksEnabled||reservation.manualStripePaymentManagementEnabled)&&id&&<ManualReductionReviewPanel apiBase={API_BASE} reservationId={id}
        es={es} timezone={reservation.property?.timezone} onChanged={()=>setPaymentRevision(x=>x+1)}/>}
      {(reservation.manualStripePaymentLinksEnabled||reservation.manualStripePaymentManagementEnabled)&&reservation.property?.id&&id&&<div style={{marginTop:12}}>
        <ManualStripePaymentPanel apiBase={API_BASE} propertyId={reservation.property.id} targetReservationId={id}
          es={es} revision={paymentRevision} initial={paymentLink} issuanceEnabled={reservation.manualStripePaymentLinksEnabled===true} onChanged={()=>{setPaymentRevision(x=>x+1);}}/>
      </div>}
      {error ? <div style={{ marginTop: 12, color: "#991b1b", fontSize: 13, fontWeight: 600 }}>{error}</div> : null}
      {message ? <div style={{ marginTop: 12, color: "#065f46", fontSize: 13, fontWeight: 600 }}>{message}</div> : null}
    </div>
  );
}

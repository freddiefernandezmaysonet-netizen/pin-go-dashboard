import { useEffect, useRef, useState } from "react";
import { HotelCommercialApiError, hotelCommercialApi, type CommercialLanguage, type HotelCheckoutCommand, type HotelCommercial, type HotelCommercialApi, type HotelOfferAcceptance } from "../../api/hotelCommercial";
import HotelOfferSummary from "../../components/hotels/HotelOfferSummary";
import { formatHotelDate, hotelCommercialBlockReason, hotelCommercialError, isUncertainCommercialError } from "../../components/hotels/hotelCommercialPresentation";

const copy = {
  es: { title: "Plan y facturación", intro: "Revisa la oferta acordada con Pin&Go para este hotel.", refresh: "Actualizar estado", loading: "Consultando facturación…", offer: "Oferta para tu hotel", acceptedOffer: "Oferta aceptada", accept: "Acepto los importes, la frecuencia de renovación y las condiciones de esta oferta", pay: "Aceptar y continuar a Stripe", resume: "Continuar al pago", working: "Procesando…", acceptedAt: "Oferta aceptada el", contract: "Estado de facturación", AWAITING_PAYMENT: "Pendiente de pago", ACTIVE: "Suscripción activa", PAST_DUE: "Pago pendiente de regularizar", CANCELED: "Suscripción cancelada", REQUIRES_REVIEW: "En revisión por Pin&Go", unknown: "Estado pendiente de confirmar", periodStart: "Período actual desde", periodEnd: "Período actual hasta", cancelAtEnd: "La suscripción está programada para terminar al finalizar este período.", confirming: "Recibimos tu regreso desde Stripe. Estamos consultando el estado confirmado del pago.", canceled: "Has regresado sin completar este Checkout. Puedes revisar el estado y continuar con la oferta disponible.", retry: "Reintentar la misma operación", noOffer: "Pin&Go está preparando tu oferta. Aparecerá aquí cuando esté lista para revisión.", noActivation: "La preparación operativa del hotel continúa por separado. Pin&Go confirmará las conexiones y las pruebas antes de habilitar la operación.", secure: "Stripe mostrará el total definitivo antes de confirmar el pago.", checkoutOpen: "Hay un Checkout pendiente para esta oferta. Continuar reutiliza el intento disponible.", checkoutUncertain: "El resultado del intento anterior requiere confirmación antes de iniciar otro pago.", checkoutExpired: "El Checkout anterior venció. Puedes continuar si la oferta sigue disponible.", refreshNeeded: "Actualiza la oferta antes de continuar.", invoice: "Última factura", paid: "Pagada", open: "Pendiente", draft: "Borrador", void: "Anulada", uncollectible: "Pendiente de revisión", preview: "Solo puedes aceptar la oferta vigente de este hotel.", billingAccount: "Datos de facturación de la cuenta", billingScope: "Los métodos de pago y el historial de facturas pertenecen a toda la cuenta. Para cambiar las condiciones comerciales, contacta con Pin&Go.", reconcile: "Verificar pago con Stripe" },
  en: { title: "Plan and billing", intro: "Review the offer agreed with Pin&Go for this hotel.", refresh: "Refresh status", loading: "Checking billing…", offer: "Your hotel’s offer", acceptedOffer: "Accepted offer", accept: "I accept the amounts, renewal frequency and terms of this offer", pay: "Accept and continue to Stripe", resume: "Continue to payment", working: "Processing…", acceptedAt: "Offer accepted on", contract: "Billing status", AWAITING_PAYMENT: "Awaiting payment", ACTIVE: "Active subscription", PAST_DUE: "Payment needs attention", CANCELED: "Canceled subscription", REQUIRES_REVIEW: "Under review by Pin&Go", unknown: "Status awaiting confirmation", periodStart: "Current period starts", periodEnd: "Current period ends", cancelAtEnd: "The subscription is scheduled to end at the close of this period.", confirming: "You have returned from Stripe. We are checking the confirmed payment status.", canceled: "You have returned without completing this Checkout. Review its status and continue with the available offer.", retry: "Retry the same operation", noOffer: "Pin&Go is preparing your offer. It will appear here when it is ready for review.", noActivation: "Hotel operational preparation continues separately. Pin&Go will confirm connections and testing before enabling operations.", secure: "Stripe will show the final total before you confirm payment.", checkoutOpen: "A Checkout is pending for this offer. Continuing reuses the available attempt.", checkoutUncertain: "The previous attempt needs confirmation before another payment can begin.", checkoutExpired: "The previous Checkout expired. You can continue if the offer remains available.", refreshNeeded: "Refresh the offer before continuing.", invoice: "Latest invoice", paid: "Paid", open: "Awaiting payment", draft: "Draft", void: "Voided", uncollectible: "Needs review", preview: "You can only accept this hotel’s current offer.", billingAccount: "Account billing details", billingScope: "Payment methods and invoice history belong to the entire account. Contact Pin&Go to change the commercial terms.", reconcile: "Verify payment with Stripe" },
};
type Pending = { kind: "accept"; command: HotelOfferAcceptance } | { kind: "checkout"; command: HotelCheckoutCommand };
const redirectToStripe = (url: string) => window.location.assign(url);
type HotelBillingPanelProps = {
  hotelId: string; organizationId: string; api?: HotelCommercialApi; language?: CommercialLanguage;
  returnState?: "return" | "cancel" | null; onRedirect?: (url: string) => void;
};
export default function HotelBillingPanel(props: HotelBillingPanelProps) {
  return <HotelBillingWorkspace key={`${props.organizationId}:${props.hotelId}`} {...props} />;
}
function HotelBillingWorkspace({ hotelId, organizationId, api = hotelCommercialApi, language = "es", returnState, onRedirect = redirectToStripe }: HotelBillingPanelProps) {
  const text = copy[language];
  const [data, setData] = useState<HotelCommercial | null>(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null), [consentIdentity, setConsentIdentity] = useState<string | null>(null), [uncertain, setUncertain] = useState(false), [stale, setStale] = useState(false);
  const [reload, setReload] = useState(0), [polls, setPolls] = useState(0);
  const locked = useRef(false), pending = useRef<Pending | null>(null), active = useRef<AbortController | null>(null);
  const snapshot = data?.hotel.id === hotelId && data.hotel.organizationId === organizationId ? data : null;
  const offer = snapshot?.acceptedOffer ?? snapshot?.currentOffer;
  const identity = offer ? `${hotelId}:${organizationId}:${offer.id}:${offer.version}:${offer.snapshotHash}` : null;
  const consent = identity !== null && identity === consentIdentity;
  useEffect(() => {
    const controller = new AbortController();
    api.readOwner(hotelId, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (value.hotel.organizationId !== organizationId) throw new HotelCommercialApiError(403, "HOTEL_COMMERCIAL_CONTEXT_CHANGED");
      setData(value); setError(null); setStale(false);
    }).catch(reason => { if (!controller.signal.aborted) { setData(null); setConsentIdentity(null); setError(reason); } }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, hotelId, organizationId, reload]);
  useEffect(() => () => active.current?.abort(), [hotelId, organizationId]);
  const paymentPending = snapshot?.contract?.status === "AWAITING_PAYMENT";
  useEffect(() => {
    if (returnState !== "return" || !paymentPending || loading || busy || error || polls >= 5) return;
    const timer = window.setTimeout(() => { setPolls(value => value + 1); setReload(value => value + 1); }, 5000);
    return () => window.clearTimeout(timer);
  }, [returnState, paymentPending, loading, busy, error, polls]);
  function refresh() {
    if (locked.current) return;
    setLoading(true); setConsentIdentity(null); setError(null); setReload(value => value + 1);
  }
  function checkoutCommand(value: HotelCommercial): HotelCheckoutCommand | null {
    const accepted = value.acceptedOffer;
    if (!accepted?.snapshotHash || !value.capabilities.canCheckout) return null;
    const last = value.contract?.latestCheckout;
    if (last?.status === "COMPLETED") return null;
    const reuse = last && ["CREATING", "OPEN", "REQUIRES_RECONCILIATION"].includes(last.status);
    return { requestId: reuse ? last.requestId : crypto.randomUUID(), offerId: accepted.id, version: accepted.version, snapshotHash: accepted.snapshotHash, language };
  }
  async function execute(action: Pending) {
    if (locked.current) return;
    locked.current = true; pending.current = action; setBusy(true); setError(null);
    const controller = new AbortController(); active.current = controller;
    let redirecting = false;
    try {
      let checkout: HotelCheckoutCommand;
      if (action.kind === "accept") {
        const value = await api.accept(hotelId, action.command, controller.signal);
        if (controller.signal.aborted) return;
        if (value.hotel.organizationId !== organizationId || value.acceptedOffer?.id !== action.command.offerId || value.acceptedOffer.snapshotHash !== action.command.snapshotHash) throw new HotelCommercialApiError(409, "HOTEL_COMMERCIAL_CONTEXT_CHANGED");
        setData(value); setConsentIdentity(null);
        const command = checkoutCommand(value);
        if (!command) { pending.current = null; setUncertain(false); return; }
        checkout = command; pending.current = { kind: "checkout", command };
      } else checkout = action.command;
      const result = await api.checkout(hotelId, checkout, controller.signal);
      if (controller.signal.aborted) return;
      pending.current = null; setUncertain(false); onRedirect(result.url); redirecting = true;
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason);
      if (isUncertainCommercialError(reason)) setUncertain(true);
      else { pending.current = null; setUncertain(false); setConsentIdentity(null); setStale(true); }
      if (reason instanceof HotelCommercialApiError && [401, 403, 404].includes(reason.status)) setData(null);
    } finally { locked.current = redirecting; if (!controller.signal.aborted && !redirecting) setBusy(false); }
  }
  async function manageBilling(kind: "portal" | "reconcile") {
    if (locked.current || loading || !snapshot || !(kind === "portal" ? snapshot.capabilities.canPortal : snapshot.capabilities.canReconcile)) return;
    locked.current = true; setBusy(true); setError(null);
    const controller = new AbortController(); active.current = controller;
    let redirecting = false;
    try {
      if (kind === "portal") {
        const result = await api.portal(hotelId, language, controller.signal);
        if (controller.signal.aborted) return;
        onRedirect(result.url); redirecting = true;
      } else {
        const value = await api.reconcile(hotelId, controller.signal);
        if (controller.signal.aborted) return;
        if (value.hotel.organizationId !== organizationId) throw new HotelCommercialApiError(403, "HOTEL_COMMERCIAL_CONTEXT_CHANGED");
        setData(value); setConsentIdentity(null); setStale(false);
        const last = value.contract?.latestCheckout;
        if (value.contract?.status !== "AWAITING_PAYMENT" || last?.status === "OPEN" || last?.status === "EXPIRED" || last?.status === "COMPLETED") { pending.current = null; setUncertain(false); }
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(reason);
        if (reason instanceof HotelCommercialApiError && [401, 403, 404].includes(reason.status)) { setData(null); setConsentIdentity(null); }
      }
    } finally { locked.current = redirecting; if (!controller.signal.aborted && !redirecting) setBusy(false); }
  }
  const acceptanceReady = snapshot?.capabilities.canAccept && (!snapshot.capabilities.blockReason || snapshot.capabilities.blockReason === "ACCEPTANCE_REQUIRED");
  function continuePayment() {
    if (!snapshot || !offer?.snapshotHash || locked.current || stale || uncertain || loading) return;
    if (snapshot.acceptedOffer) { const command = checkoutCommand(snapshot); if (command) void execute({ kind: "checkout", command }); }
    else if (acceptanceReady && consent) void execute({ kind: "accept", command: { requestId: crypto.randomUUID(), offerId: offer.id, version: offer.version, snapshotHash: offer.snapshotHash, accepted: true } });
  }
  const disabled = loading || busy || stale || uncertain;
  const status = snapshot?.contract?.status;
  const contractText = status && status in text ? text[status as keyof typeof text] : text.unknown;
  const lastCheckout = snapshot?.contract?.latestCheckout;
  const invoice = snapshot?.contract?.lastInvoiceStatus;
  return <section className="pg-owner-card pg-commercial" aria-label={text.title}>
    <div className="pg-commercial-header"><div><h2>{text.title}</h2><p className="pg-commercial-muted">{text.intro}</p></div><button type="button" className="pg-commercial-button" disabled={loading || busy} onClick={refresh}>{text.refresh}</button></div>
    {loading && <p role="status">{text.loading}</p>}{error ? <p role="alert" className="pg-commercial-error">{hotelCommercialError(error, language, Boolean(pending.current))}</p> : null}
    {returnState === "return" && (!snapshot || paymentPending) && !error && <p role="status" className="pg-commercial-note">{text.confirming}</p>}
    {returnState === "cancel" && (!snapshot?.contract || paymentPending) && <p className="pg-commercial-note">{text.canceled}</p>}
    {uncertain && <div className="pg-commercial-actions"><button type="button" className="pg-commercial-button" disabled={busy || loading} onClick={() => pending.current && void execute(pending.current)}>{text.retry}</button></div>}
    {stale && <p className="pg-commercial-note">{text.refreshNeeded}</p>}
    {snapshot && <>
      {snapshot.contract && <div className="pg-commercial-card pg-commercial-card-tint"><h3>{text.contract}</h3><p className="pg-commercial-badge">{contractText}</p>
        {snapshot.contract.currentPeriodStart && <p>{text.periodStart}: {formatHotelDate(snapshot.contract.currentPeriodStart, language)}</p>}
        {snapshot.contract.currentPeriodEnd && <p>{text.periodEnd}: {formatHotelDate(snapshot.contract.currentPeriodEnd, language)}</p>}
        {snapshot.contract.cancelAtPeriodEnd && <p>{text.cancelAtEnd}</p>}
        {invoice && <p>{text.invoice}: {invoice in text ? text[invoice as keyof typeof text] : text.unknown}</p>}
      </div>}
      {offer ? <div className="pg-commercial-card"><h3>{snapshot.acceptedOffer ? text.acceptedOffer : text.offer}</h3><HotelOfferSummary offer={offer} language={language} />
        {offer.acceptedAt && <p className="pg-commercial-muted">{text.acceptedAt}: {formatHotelDate(offer.acceptedAt, language)}</p>}
        {!snapshot.acceptedOffer && <label className="pg-commercial-consent"><input type="checkbox" checked={consent} disabled={disabled || !acceptanceReady} onChange={event => setConsentIdentity(event.target.checked ? identity : null)} /><span>{text.accept} · {offer.revision}</span></label>}
        {(snapshot.capabilities.canAccept || snapshot.capabilities.canCheckout) && <div className="pg-commercial-actions"><button type="button" className="pg-commercial-button pg-commercial-button-primary" disabled={disabled || (snapshot.acceptedOffer ? !snapshot.capabilities.canCheckout || lastCheckout?.status === "COMPLETED" : !acceptanceReady || !consent)} onClick={continuePayment}>{busy ? text.working : snapshot.acceptedOffer ? text.resume : text.pay}</button></div>}
        {(snapshot.capabilities.canAccept || snapshot.capabilities.canCheckout) && <p className="pg-commercial-muted">{text.secure}</p>}
      </div> : <p className="pg-commercial-note">{text.noOffer}</p>}
      {lastCheckout && ["CREATING", "OPEN"].includes(lastCheckout.status) && paymentPending && <p className="pg-commercial-note">{text.checkoutOpen}</p>}
      {(lastCheckout?.status === "REQUIRES_RECONCILIATION" || (lastCheckout?.status === "COMPLETED" && paymentPending)) && <p className="pg-commercial-note">{text.checkoutUncertain}</p>}
      {lastCheckout?.status === "EXPIRED" && paymentPending && <p className="pg-commercial-muted">{text.checkoutExpired}</p>}
      {snapshot.capabilities.blockReason && <p className="pg-commercial-note">{snapshot.capabilities.blockReason === "OFFER_EXPIRED" && snapshot.acceptedOffer
        ? (language === "es" ? "La oferta aceptada ha vencido antes de completar el pago. Contacta al equipo de Pin&Go para revisar el contrato." : "The accepted offer expired before payment was completed. Contact Pin&Go to review the contract.")
        : hotelCommercialBlockReason(snapshot.capabilities.blockReason, language)}</p>}
      {snapshot.capabilities.canReconcile && <button type="button" className="pg-commercial-button" disabled={loading || busy} onClick={() => void manageBilling("reconcile")}>{text.reconcile}</button>}
      {snapshot.capabilities.canPortal && <div className="pg-commercial-card"><h3>{text.billingAccount}</h3><p className="pg-commercial-muted">{text.billingScope}</p><button type="button" className="pg-commercial-button" disabled={loading || busy} onClick={() => void manageBilling("portal")}>{text.billingAccount}</button></div>}
      <p className="pg-commercial-muted">{text.noActivation}</p>
    </>}
  </section>;
}

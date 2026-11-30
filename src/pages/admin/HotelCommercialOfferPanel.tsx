import { useEffect, useRef, useState } from "react";
import { HotelCommercialApiError, hotelCommercialApi, type CommercialLanguage, type HotelCommercial, type HotelCommercialApi, type HotelOffer, type HotelOfferInput } from "../../api/hotelCommercial";
import HotelOfferSummary from "../../components/hotels/HotelOfferSummary";
import { formatHotelDate, hotelAmountInput, hotelCommercialBlockReason, hotelCommercialError, hotelDateInput, isUncertainCommercialError, parseHotelAmount } from "../../components/hotels/hotelCommercialPresentation";

const copy = {
  es: { title: "Oferta comercial", intro: "Configura las condiciones acordadas para este hotel. El propietario revisará la versión publicada antes de pagar.", loading: "Cargando oferta…", refresh: "Actualizar oferta", discard: "Descartar cambios y actualizar", create: "Preparar oferta", revision: "Preparar nueva revisión", draft: "Borrador", current: "Oferta publicada", accepted: "Oferta aceptada", future: "La oferta aceptada permanece vigente. Una nueva propuesta no cambia la suscripción ni puede cobrarse como una contratación inicial.", currency: "Moneda", interval: "Frecuencia de cobro", month: "Mensual", year: "Anual", model: "Modelo de precio", fixed: "Cuota fija", roomsModel: "Base más habitaciones", fixedAmount: "Cuota fija por período (USD)", base: "Cuota base por período (USD)", roomUnit: "Precio por habitación y período (USD)", roomAllowance: "Habitaciones contratadas", roomHelp: "Esta cantidad comercial no cambia automáticamente al editar la estructura del hotel.", discount: "Descuento por período (USD)", discountHelp: "El descuento se aplica a cada período de la suscripción.", services: "Servicios incluidos", servicesHelp: "Un servicio por línea; máximo 30.", initial: "Cargos únicos", label: "Concepto", amount: "Importe (USD)", addCharge: "Añadir cargo único", remove: "Quitar cargo", terms: "Condiciones", taxMode: "Tratamiento de impuestos", UNCONFIRMED: "Pendiente de confirmar", NONE: "No añadir impuestos en Stripe", AUTOMATIC: "Calcular impuestos con Stripe", taxBehavior: "Presentación de impuestos", EXCLUSIVE: "Añadir impuestos al importe", INCLUSIVE: "Impuestos incluidos en el importe", taxHelp: "Confirma el tratamiento fiscal antes de publicar. La opción automática requiere configuración en Stripe.", validFrom: "Disponible para pago desde", expires: "Oferta válida hasta", dateHelp: "Opcional. Hora de este dispositivo. La disponibilidad permite iniciar el pago; no programa un débito futuro.", save: "Guardar borrador", saving: "Procesando…", review: "Revisar para publicar", reviewTitle: "Revisión de la oferta guardada", publish: "Publicar oferta revisada", publishedHelp: "Publicar permite al propietario consultar y aceptar esta versión desde su cuenta.", closeReview: "Volver al borrador", withdraw: "Retirar oferta publicada", confirmWithdraw: "Confirmar retirada", cancel: "Volver", withdrawHelp: "La oferta dejará de estar disponible para nuevas aceptaciones. Esta acción no cancela suscripciones.", retry: "Reintentar la misma operación", saved: "Borrador guardado. Revisa los importes y las condiciones antes de publicarlo.", published: "Oferta publicada para el propietario.", withdrawn: "Oferta retirada.", dirty: "Hay cambios comerciales sin guardar.", invalid: "Revisa los campos: usa importes de hasta dos decimales, cantidades enteras y fechas válidas.", external: "Guarda o descarta los cambios de la estructura antes de gestionar la oferta.", blocked: "La oferta no se puede publicar en su estado actual. Confirma impuestos, importe recurrente, habitaciones, fechas y condiciones.", history: "Versiones comerciales", version: "Versión", DRAFT: "Borrador", PUBLISHED: "Publicada", ACCEPTED: "Aceptada", WITHDRAWN: "Retirada", SUPERSEDED: "Sustituida", unknown: "Estado pendiente de actualizar", cancelDraft: "Cerrar preparación", noOffer: "Todavía no hay una oferta publicada para este hotel." },
  en: { title: "Commercial offer", intro: "Configure the agreed terms for this hotel. The owner will review the published version before paying.", loading: "Loading offer…", refresh: "Refresh offer", discard: "Discard changes and refresh", create: "Prepare offer", revision: "Prepare new revision", draft: "Draft", current: "Published offer", accepted: "Accepted offer", future: "The accepted offer remains in effect. A new proposal does not change the subscription and cannot be charged as an initial purchase.", currency: "Currency", interval: "Billing frequency", month: "Monthly", year: "Yearly", model: "Pricing model", fixed: "Fixed fee", roomsModel: "Base plus rooms", fixedAmount: "Fixed fee per period (USD)", base: "Base fee per period (USD)", roomUnit: "Price per room and period (USD)", roomAllowance: "Contracted rooms", roomHelp: "This commercial quantity does not change automatically when the hotel structure is edited.", discount: "Discount per period (USD)", discountHelp: "The discount applies to every subscription period.", services: "Included services", servicesHelp: "One service per line; up to 30.", initial: "One-time charges", label: "Description", amount: "Amount (USD)", addCharge: "Add one-time charge", remove: "Remove charge", terms: "Terms", taxMode: "Tax treatment", UNCONFIRMED: "Awaiting confirmation", NONE: "Add no tax in Stripe", AUTOMATIC: "Calculate tax with Stripe", taxBehavior: "Tax presentation", EXCLUSIVE: "Add tax to the amount", INCLUSIVE: "Tax included in the amount", taxHelp: "Confirm tax treatment before publishing. Automatic calculation requires Stripe configuration.", validFrom: "Available for payment from", expires: "Offer valid until", dateHelp: "Optional. Uses this device’s time zone. Availability allows payment to begin; it does not schedule a future debit.", save: "Save draft", saving: "Processing…", review: "Review for publication", reviewTitle: "Review saved offer", publish: "Publish reviewed offer", publishedHelp: "Publishing lets the owner review and accept this version from their account.", closeReview: "Back to draft", withdraw: "Withdraw published offer", confirmWithdraw: "Confirm withdrawal", cancel: "Back", withdrawHelp: "The offer will no longer be available for new acceptances. This action does not cancel subscriptions.", retry: "Retry the same operation", saved: "Draft saved. Review the amounts and terms before publishing.", published: "Offer published for the owner.", withdrawn: "Offer withdrawn.", dirty: "There are unsaved commercial changes.", invalid: "Check the fields: use amounts with up to two decimals, whole-number quantities and valid dates.", external: "Save or discard hotel structure changes before managing the offer.", blocked: "This offer cannot be published in its current state. Confirm tax, recurring amount, rooms, dates and terms.", history: "Commercial versions", version: "Version", DRAFT: "Draft", PUBLISHED: "Published", ACCEPTED: "Accepted", WITHDRAWN: "Withdrawn", SUPERSEDED: "Superseded", unknown: "Status awaiting refresh", cancelDraft: "Close preparation", noOffer: "There is no published offer for this hotel yet." },
};
type Form = {
  interval: HotelOfferInput["interval"]; pricingModel: HotelOfferInput["pricingModel"];
  fixedAmount: string; baseAmount: string; roomUnit: string; roomAllowance: string; discount: string;
  services: string; charges: Array<{ key: string; label: string; amount: string }>;
  termsText: string; validFrom: string; expiresAt: string; taxMode: HotelOfferInput["taxMode"]; taxBehavior: HotelOfferInput["taxBehavior"];
};
function formFrom(offer?: HotelOffer | null): Form {
  return { interval: offer?.interval ?? "MONTH", pricingModel: offer?.pricingModel ?? "FIXED", fixedAmount: offer ? hotelAmountInput(offer.fixedAmountMinor) : "",
    baseAmount: offer ? hotelAmountInput(offer.baseAmountMinor) : "", roomUnit: offer ? hotelAmountInput(offer.roomUnitAmountMinor) : "", roomAllowance: offer ? String(offer.roomAllowance) : "",
    discount: offer ? hotelAmountInput(offer.recurringDiscountMinor) : "", services: offer?.services.join("\n") ?? "",
    charges: offer?.oneTimeCharges.map(charge => ({ key: crypto.randomUUID(), label: charge.label, amount: hotelAmountInput(charge.amountMinor) })) ?? [],
    termsText: offer?.termsText ?? "", validFrom: hotelDateInput(offer?.validFrom ?? null), expiresAt: hotelDateInput(offer?.expiresAt ?? null),
    taxMode: offer?.taxMode ?? "UNCONFIRMED", taxBehavior: offer?.taxBehavior ?? "EXCLUSIVE" };
}
function inputFrom(form: Form): HotelOfferInput | null {
  const amount = (value: string) => parseHotelAmount(value || "0");
  const fixed = form.pricingModel === "FIXED" ? amount(form.fixedAmount) : 0;
  const base = form.pricingModel === "BASE_PLUS_ROOMS" ? amount(form.baseAmount) : 0;
  const unit = form.pricingModel === "BASE_PLUS_ROOMS" ? amount(form.roomUnit) : 0;
  const allowance = Number(form.roomAllowance || "0");
  const discount = amount(form.discount);
  const charges = form.charges.map(charge => ({ label: charge.label.trim(), amountMinor: amount(charge.amount) }));
  const services = form.services.split("\n").map(value => value.trim()).filter(Boolean);
  const validFrom = form.validFrom ? new Date(form.validFrom) : null, expiresAt = form.expiresAt ? new Date(form.expiresAt) : null;
  if ([fixed, base, unit, discount, ...charges.map(charge => charge.amountMinor)].some(value => value === null || value > 99999999) ||
    !Number.isInteger(allowance) || allowance < 0 || allowance > 500 || services.length > 30 || services.some(service => service.length > 160) ||
    charges.length > 20 || charges.some(charge => !charge.label || charge.label.length > 120) || form.termsText.length > 12000 ||
    (validFrom && !Number.isFinite(validFrom.getTime())) || (expiresAt && !Number.isFinite(expiresAt.getTime())) ||
    (validFrom && expiresAt && validFrom >= expiresAt)) return null;
  return { currency: "USD", interval: form.interval, pricingModel: form.pricingModel, fixedAmountMinor: fixed!, baseAmountMinor: base!, roomUnitAmountMinor: unit!,
    roomAllowance: allowance, recurringDiscountMinor: discount!, services, oneTimeCharges: charges.map(charge => ({ label: charge.label, amountMinor: charge.amountMinor! })),
    termsText: form.termsText.trim(), validFrom: validFrom?.toISOString() ?? null, expiresAt: expiresAt?.toISOString() ?? null, taxMode: form.taxMode, taxBehavior: form.taxBehavior };
}
type Pending = { kind: "create"; requestId: string; offer: HotelOfferInput } |
  { kind: "update"; requestId: string; offerId: string; version: number; offer: HotelOfferInput } |
  { kind: "publish" | "withdraw"; requestId: string; offerId: string; version: number };
export default function HotelCommercialOfferPanel({ hotelId, api = hotelCommercialApi, language = "es", disabled = false, onDirty, onBusy }: {
  hotelId: string; api?: HotelCommercialApi; language?: CommercialLanguage; disabled?: boolean;
  onDirty?: (value: boolean) => void; onBusy?: (value: boolean) => void;
}) {
  const text = copy[language];
  const [snapshot, setSnapshot] = useState<HotelCommercial | null>(null), [form, setForm] = useState<Form>(() => formFrom());
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [editing, setEditing] = useState(false);
  const [error, setError] = useState<unknown>(null), [invalid, setInvalid] = useState(false), [stale, setStale] = useState(false), [uncertain, setUncertain] = useState(false);
  const [reviewed, setReviewed] = useState<string | null>(null), [withdrawing, setWithdrawing] = useState(false), [notice, setNotice] = useState<"saved" | "published" | "withdrawn" | null>(null);
  const active = useRef<AbortController | null>(null), locked = useRef(false), pending = useRef<Pending | null>(null);
  const callbacks = useRef({ onDirty, onBusy }); callbacks.current = { onDirty, onBusy };
  useEffect(() => {
    const controller = new AbortController();
    api.readAdmin(hotelId, controller.signal).then(value => { if (!controller.signal.aborted) { setSnapshot(value); setForm(formFrom(value.draftOffer)); setEditing(Boolean(value.draftOffer)); } })
      .catch(reason => { if (!controller.signal.aborted) setError(reason); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); active.current?.abort(); };
  }, [api, hotelId]);
  function markDirty(value: boolean) { setDirty(value); callbacks.current.onDirty?.(value); }
  function update(patch: Partial<Form>) { setForm(value => ({ ...value, ...patch })); markDirty(true); setReviewed(null); setNotice(null); setInvalid(false); }
  async function refresh() {
    if (locked.current || disabled) return;
    locked.current = true; setBusy(true); callbacks.current.onBusy?.(true); setError(null); setInvalid(false);
    const controller = new AbortController(); active.current = controller;
    try {
      const value = await api.readAdmin(hotelId, controller.signal);
      if (controller.signal.aborted) return;
      setSnapshot(value); setStale(false); setReviewed(null); setWithdrawing(false);
      if (!pending.current) { setForm(formFrom(value.draftOffer)); setEditing(Boolean(value.draftOffer)); markDirty(false); setNotice(null); }
    } catch (reason) {
      if (!controller.signal.aborted) { setError(reason); if (reason instanceof HotelCommercialApiError && [401, 403, 404].includes(reason.status)) setSnapshot(null); }
    } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(false); callbacks.current.onBusy?.(false); } }
  }
  async function execute(operation: Pending) {
    if (locked.current || disabled) return;
    locked.current = true; pending.current = operation; setBusy(true); callbacks.current.onBusy?.(true); setError(null); setInvalid(false); setNotice(null);
    const controller = new AbortController(); active.current = controller;
    try {
      let value: HotelCommercial;
      if (operation.kind === "create") value = await api.createDraft(hotelId, { requestId: operation.requestId, offer: operation.offer }, controller.signal);
      else if (operation.kind === "update") value = await api.updateDraft(hotelId, operation.offerId, { requestId: operation.requestId, version: operation.version, offer: operation.offer }, controller.signal);
      else value = await api[operation.kind](hotelId, operation.offerId, { requestId: operation.requestId, version: operation.version }, controller.signal);
      if (controller.signal.aborted) return;
      pending.current = null; setUncertain(false); setStale(false); setSnapshot(value); setForm(formFrom(value.draftOffer)); setEditing(Boolean(value.draftOffer));
      markDirty(false); setReviewed(null); setWithdrawing(false); setNotice(operation.kind === "publish" ? "published" : operation.kind === "withdraw" ? "withdrawn" : "saved");
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason);
      if (isUncertainCommercialError(reason)) setUncertain(true);
      else { pending.current = null; setUncertain(false); setStale(reason instanceof HotelCommercialApiError && [409, 410].includes(reason.status)); }
      if (reason instanceof HotelCommercialApiError && [401, 403, 404].includes(reason.status)) setSnapshot(null);
    } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(false); callbacks.current.onBusy?.(false); } }
  }
  function save() {
    if (!snapshot || !dirty || disabled || busy || stale || uncertain) return;
    const offer = inputFrom(form); if (!offer) { setInvalid(true); return; }
    const requestId = crypto.randomUUID();
    void execute(snapshot.draftOffer ? { kind: "update", offerId: snapshot.draftOffer.id, version: snapshot.draftOffer.version, requestId, offer } : { kind: "create", requestId, offer });
  }
  const draft = snapshot?.draftOffer;
  const reviewKey = draft ? `${draft.id}:${draft.version}` : null;
  const readOnly = disabled || loading || busy || stale || uncertain;
  const shownOffer = snapshot?.acceptedOffer ?? snapshot?.currentOffer;
  function statusLabel(status: string) { return status in text ? text[status as keyof typeof text] : text.unknown; }
  return <section className="pg-hotel-panel pg-commercial" aria-label={text.title}>
    <div className="pg-commercial-header"><div><h2>{text.title}</h2><p className="pg-commercial-muted">{text.intro}</p></div>
      <button type="button" className="pg-commercial-button" disabled={disabled || loading || busy} onClick={() => void refresh()}>{dirty && !uncertain ? text.discard : text.refresh}</button></div>
    {loading && <p role="status">{text.loading}</p>}{error ? <p role="alert" className="pg-commercial-error">{hotelCommercialError(error, language, Boolean(pending.current))}</p> : null}
    {invalid && <p role="alert" className="pg-commercial-error">{text.invalid}</p>}{notice && <p role="status" className="pg-commercial-success">{text[notice]}</p>}
    {disabled && <p className="pg-commercial-note">{text.external}</p>}
    {uncertain && <button type="button" className="pg-commercial-button" disabled={disabled || busy} onClick={() => pending.current && void execute(pending.current)}>{text.retry}</button>}
    {snapshot && <>
      {shownOffer ? <div className="pg-commercial-card"><h3>{snapshot.acceptedOffer ? text.accepted : text.current}</h3><HotelOfferSummary offer={shownOffer} language={language} /></div> : <p className="pg-commercial-muted">{text.noOffer}</p>}
      {snapshot.acceptedOffer && <p className="pg-commercial-note">{text.future}</p>}
      {!editing && snapshot.capabilities.canCreateDraft && <button type="button" className="pg-commercial-button" disabled={readOnly} onClick={() => { setForm(formFrom(shownOffer)); setEditing(true); markDirty(true); setNotice(null); }}>{shownOffer ? text.revision : text.create}</button>}
      {editing && <form className="pg-commercial-form" aria-label={text.draft} onSubmit={event => { event.preventDefault(); save(); }}>
        <div className="pg-commercial-header"><h3>{text.draft}{draft ? ` · ${text.version} ${draft.revision}` : ""}</h3>{dirty && <span className="pg-commercial-muted">{text.dirty}</span>}</div>
        <div className="pg-commercial-grid">
          <label className="pg-commercial-field">{text.currency}<input readOnly value="USD" /></label>
          <label className="pg-commercial-field">{text.interval}<select value={form.interval} disabled={readOnly} onChange={event => update({ interval: event.target.value as Form["interval"] })}><option value="MONTH">{text.month}</option><option value="YEAR">{text.year}</option></select></label>
          <label className="pg-commercial-field">{text.model}<select value={form.pricingModel} disabled={readOnly} onChange={event => update({ pricingModel: event.target.value as Form["pricingModel"], fixedAmount: "", baseAmount: "", roomUnit: "" })}><option value="FIXED">{text.fixed}</option><option value="BASE_PLUS_ROOMS">{text.roomsModel}</option></select></label>
          {form.pricingModel === "FIXED" ? <label className="pg-commercial-field">{text.fixedAmount}<input inputMode="decimal" value={form.fixedAmount} disabled={readOnly} maxLength={12} onChange={event => update({ fixedAmount: event.target.value })} /></label> : <>
            <label className="pg-commercial-field">{text.base}<input inputMode="decimal" value={form.baseAmount} disabled={readOnly} maxLength={12} onChange={event => update({ baseAmount: event.target.value })} /></label>
            <label className="pg-commercial-field">{text.roomUnit}<input inputMode="decimal" value={form.roomUnit} disabled={readOnly} maxLength={12} onChange={event => update({ roomUnit: event.target.value })} /></label>
          </>}
          <label className="pg-commercial-field">{text.roomAllowance}<input type="number" min={0} max={500} step={1} value={form.roomAllowance} disabled={readOnly} onChange={event => update({ roomAllowance: event.target.value })} /><small>{text.roomHelp}</small></label>
          <label className="pg-commercial-field">{text.discount}<input inputMode="decimal" value={form.discount} disabled={readOnly} maxLength={12} onChange={event => update({ discount: event.target.value })} /><small>{text.discountHelp}</small></label>
          <label className="pg-commercial-field">{text.taxMode}<select value={form.taxMode} disabled={readOnly} onChange={event => update({ taxMode: event.target.value as Form["taxMode"] })}>{(["UNCONFIRMED", "NONE", "AUTOMATIC"] as const).map(value => <option key={value} value={value}>{text[value]}</option>)}</select><small>{text.taxHelp}</small></label>
          <label className="pg-commercial-field">{text.taxBehavior}<select value={form.taxBehavior} disabled={readOnly} onChange={event => update({ taxBehavior: event.target.value as Form["taxBehavior"] })}>{(["EXCLUSIVE", "INCLUSIVE"] as const).map(value => <option key={value} value={value}>{text[value]}</option>)}</select></label>
          <label className="pg-commercial-field">{text.validFrom}<input type="datetime-local" value={form.validFrom} disabled={readOnly} onChange={event => update({ validFrom: event.target.value })} /><small>{text.dateHelp}</small></label>
          <label className="pg-commercial-field">{text.expires}<input type="datetime-local" value={form.expiresAt} disabled={readOnly} onChange={event => update({ expiresAt: event.target.value })} /></label>
        </div>
        <label className="pg-commercial-field">{text.services}<textarea value={form.services} maxLength={4830} disabled={readOnly} onChange={event => update({ services: event.target.value })} /><small>{text.servicesHelp}</small></label>
        <div className="pg-commercial-charges"><h4>{text.initial}</h4>{form.charges.map((charge, index) => <div className="pg-commercial-charge" key={charge.key}>
          <label className="pg-commercial-field">{text.label} {index + 1}<input value={charge.label} maxLength={120} disabled={readOnly} onChange={event => update({ charges: form.charges.map(item => item.key === charge.key ? { ...item, label: event.target.value } : item) })} /></label>
          <label className="pg-commercial-field">{text.amount} {index + 1}<input inputMode="decimal" value={charge.amount} maxLength={12} disabled={readOnly} onChange={event => update({ charges: form.charges.map(item => item.key === charge.key ? { ...item, amount: event.target.value } : item) })} /></label>
          <button type="button" className="pg-commercial-button pg-commercial-button-danger" disabled={readOnly} onClick={() => update({ charges: form.charges.filter(item => item.key !== charge.key) })}>{text.remove} {index + 1}</button>
        </div>)}<button type="button" className="pg-commercial-button" disabled={readOnly || form.charges.length >= 20} onClick={() => update({ charges: [...form.charges, { key: crypto.randomUUID(), label: "", amount: "" }] })}>{text.addCharge}</button></div>
        <label className="pg-commercial-field">{text.terms}<textarea value={form.termsText} maxLength={12000} disabled={readOnly} onChange={event => update({ termsText: event.target.value })} /></label>
        <div className="pg-commercial-actions"><button type="submit" className="pg-commercial-button pg-commercial-button-primary" disabled={readOnly || !dirty || !(draft ? snapshot.capabilities.canEditDraft : snapshot.capabilities.canCreateDraft)}>{busy ? text.saving : text.save}</button>
          {draft && <button type="button" className="pg-commercial-button" disabled={readOnly || dirty} onClick={() => setReviewed(reviewKey)}>{text.review}</button>}
          {!draft && <button type="button" className="pg-commercial-button" disabled={readOnly} onClick={() => { setEditing(false); markDirty(false); setInvalid(false); }}>{text.cancelDraft}</button>}
        </div>
      </form>}
      {draft && reviewed === reviewKey && !dirty && <section className="pg-commercial-review" aria-label={text.reviewTitle}><h3>{text.reviewTitle}</h3><HotelOfferSummary offer={draft} language={language} />
        <p>{text.publishedHelp}</p>{!snapshot.capabilities.canPublish && <p className="pg-commercial-note">{snapshot.capabilities.blockReason ? hotelCommercialBlockReason(snapshot.capabilities.blockReason, language) : text.blocked}</p>}
        <div className="pg-commercial-actions"><button type="button" className="pg-commercial-button pg-commercial-button-primary" disabled={readOnly || !snapshot.capabilities.canPublish} onClick={() => void execute({ kind: "publish", offerId: draft.id, version: draft.version, requestId: crypto.randomUUID() })}>{text.publish}</button>
          <button type="button" className="pg-commercial-button" disabled={busy} onClick={() => setReviewed(null)}>{text.closeReview}</button></div>
      </section>}
      {snapshot.currentOffer && snapshot.capabilities.canWithdraw && !dirty && <div className="pg-commercial-actions">{!withdrawing ? <button type="button" className="pg-commercial-button pg-commercial-button-danger" disabled={readOnly} onClick={() => setWithdrawing(true)}>{text.withdraw}</button> : <div className="pg-commercial-review"><p>{text.withdrawHelp}</p><div className="pg-commercial-actions"><button type="button" className="pg-commercial-button pg-commercial-button-danger" disabled={readOnly} onClick={() => void execute({ kind: "withdraw", offerId: snapshot.currentOffer!.id, version: snapshot.currentOffer!.version, requestId: crypto.randomUUID() })}>{text.confirmWithdraw}</button><button type="button" className="pg-commercial-button" disabled={busy} onClick={() => setWithdrawing(false)}>{text.cancel}</button></div></div>}</div>}
      {snapshot.history && snapshot.history.length > 0 && <div><h3>{text.history}</h3><ol className="pg-commercial-history">{snapshot.history.map(offer => <li key={offer.id}>{text.version} {offer.revision} · {statusLabel(offer.status)} · {formatHotelDate(offer.updatedAt, language)}</li>)}</ol></div>}
    </>}
  </section>;
}

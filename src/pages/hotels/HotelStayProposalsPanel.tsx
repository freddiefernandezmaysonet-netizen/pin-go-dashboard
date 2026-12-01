import { useEffect, useRef, useState } from "react";
import {
  HotelStayProposalsApiError, assertStayScope, formatStayDate, formatStayMoney, hotelStayProposalsApi, isStayProposalAccessError,
  type HotelStayProposalsApi, type StayApproveCommand, type StayBookingView, type StayChange, type StayConfiguration,
  type StayCreateCommand, type StayEffectiveStatus, type StayMutationResult, type StayPlan, type StayPreview,
  type StayProposalItem, type StayProposalLanguage, type StayQuoteCommand, type StayQuoteLine, type StayScope,
  type StayWithdrawCommand, type StayWorkspace,
} from "../../api/hotelStayProposals";
import "./HotelStayProposalsPanel.css";

const copy = {
  es: {
    title: "Cambios de estadía", intro: "Prepara solicitudes y cotizaciones para añadir noches o cambiar de habitación.",
    boundary: "La aprobación del hotel confirma su propuesta. Las fechas y la habitación de la reserva se mantienen hasta completar el proceso de cambio.",
    refresh: "Actualizar solicitudes", loading: "Consultando reservas y solicitudes…", notReady: "Pin&Go está preparando el inventario de este hotel. Las solicitudes estarán disponibles cuando esa preparación esté completa.",
    noBookings: "Todavía no hay reservas operativas disponibles en este hotel.", noProposals: "Todavía no hay solicitudes de cambio.", newRequest: "Nueva solicitud", requests: "Solicitudes del hotel", requestForm: "Preparar solicitud de cambio",
    booking: "Reserva", chooseBooking: "Selecciona una reserva", logicalStay: "Estadía de la reserva", chooseStay: "Selecciona una estadía", stay: "Estadía", room: "Habitación", unassigned: "Sin habitación asignada",
    channel: "Canal de venta · requiere revisión de Pin&Go", cancelled: "Cancelada", operation: "Cambio solicitado", EXTEND_STAY: "Añadir noches", MOVE_ROOM: "Cambiar de habitación",
    departure: "Nueva fecha de salida", effective: "Cambio de habitación desde", destination: "Habitación propuesta", keepRoom: "Continuar en la habitación actual", chooseRoom: "Selecciona una habitación", rate: "Plan tarifario propuesto", keepRate: "Mantener el plan tarifario actual", chooseRate: "Selecciona un plan tarifario",
    note: "Nota para el hotel (opcional)", preview: "Revisar disponibilidad", checking: "Revisando…", before: "Estadía actual", after: "Cambio propuesto", previewTitle: "Revisión de la solicitud", previewNote: "Disponibilidad comprobada al consultar. La solicitud no reserva estas habitaciones.",
    save: "Guardar solicitud", discard: "Descartar solicitud", cancel: "Cancelar", version: "Versión", view: "Revisar", nextBookings: "Siguientes reservas", firstBookings: "Primeras reservas", nextProposals: "Siguientes solicitudes", firstProposals: "Primeras solicitudes",
    REQUESTED: "Pendiente de cotización", QUOTED: "Cotizada", APPROVED: "Aprobada por el hotel", WITHDRAWN: "Retirada", STALE: "La reserva cambió", EXPIRED: "Cotización vencida",
    quote: "Preparar cotización", requote: "Nueva cotización", quoteTitle: "Cotización manual del hotel", quoteHelp: "Introduce el ajuste adicional de esta solicitud. Los planes tarifarios identifican la categoría; el hotel define los importes.",
    description: "Concepto", lineKind: "Tipo de ajuste", CHARGE: "Cargo", CREDIT: "Crédito", amount: "Importe (USD)", addLine: "Añadir concepto", removeLine: "Quitar concepto", terms: "Condiciones de la cotización", validity: "Vigencia (minutos)", noChargeReason: "Motivo de la cotización sin cargo",
    PAYMENT_DUE: "Cargo adicional propuesto", NO_CHARGE: "Sin cargo adicional", CREDIT_DUE: "Crédito propuesto", deltaHelp: "Este importe corresponde sólo al cambio solicitado.", saveQuote: "Guardar cotización", expires: "Válida hasta", quoteReview: "Cotización del hotel", approve: "Aprobar por el hotel", approvalNote: "Revisa los importes y las condiciones antes de aprobar esta versión.",
    withdraw: "Retirar solicitud", withdrawReason: "Motivo del retiro", withdrawConfirm: "Confirmar retiro", withdrawnReason: "Solicitud retirada", requestSaved: "La solicitud quedó guardada para revisión del hotel.", quoteSaved: "La cotización quedó guardada.", approved: "La propuesta quedó aprobada por el hotel.", withdrawn: "La solicitud quedó retirada.",
    error: "No pudimos completar la consulta. Intenta nuevamente.", denied: "Este espacio no está disponible para tu cuenta. Actualiza la información o vuelve a iniciar sesión.", invalid: "Revisa las fechas, habitaciones e importes indicados.", unavailable: "La habitación o las noches solicitadas no están disponibles. Revisa otra opción.", conflict: "La reserva o la solicitud cambió. Actualiza la información antes de continuar.",
    uncertain: "No pudimos confirmar el guardado. Reintenta la misma operación para recuperar su resultado sin duplicarla.", retry: "Reintentar operación", saving: "Guardando…", assignmentRequired: "Esta estadía necesita una habitación asignada antes de solicitar el cambio.", staleHelp: "Prepara una nueva solicitud con la versión actual de la reserva.", expiredHelp: "Revisa una nueva cotización antes de aprobarla.", currencyHelp: "Las cotizaciones de esta etapa están disponibles para hoteles configurados en USD.",
  },
  en: {
    title: "Stay changes", intro: "Prepare requests and quotes to add nights or move to another room.",
    boundary: "Hotel approval confirms its proposal. The reservation keeps its dates and room until the change process is completed.",
    refresh: "Refresh requests", loading: "Loading reservations and requests…", notReady: "Pin&Go is preparing this hotel’s inventory. Requests will be available when that preparation is complete.",
    noBookings: "No operational reservations are available for this hotel yet.", noProposals: "There are no change requests yet.", newRequest: "New request", requests: "Hotel requests", requestForm: "Prepare a stay change request",
    booking: "Reservation", chooseBooking: "Select a reservation", logicalStay: "Stay within the reservation", chooseStay: "Select a stay", stay: "Stay", room: "Room", unassigned: "Room not assigned",
    channel: "Sales channel · requires Pin&Go review", cancelled: "Cancelled", operation: "Requested change", EXTEND_STAY: "Add nights", MOVE_ROOM: "Move to another room",
    departure: "New departure date", effective: "Room change from", destination: "Proposed room", keepRoom: "Continue in the current room", chooseRoom: "Select a room", rate: "Proposed rate plan", keepRate: "Keep the current rate plan", chooseRate: "Select a rate plan",
    note: "Note for the hotel (optional)", preview: "Check availability", checking: "Checking…", before: "Current stay", after: "Proposed change", previewTitle: "Request review", previewNote: "Availability was checked when requested. The request does not hold these rooms.",
    save: "Save request", discard: "Discard request", cancel: "Cancel", version: "Version", view: "Review", nextBookings: "Next reservations", firstBookings: "First reservations", nextProposals: "Next requests", firstProposals: "First requests",
    REQUESTED: "Awaiting quote", QUOTED: "Quoted", APPROVED: "Approved by hotel", WITHDRAWN: "Withdrawn", STALE: "Reservation changed", EXPIRED: "Quote expired",
    quote: "Prepare quote", requote: "New quote", quoteTitle: "Manual hotel quote", quoteHelp: "Enter the additional adjustment for this request. Rate plans identify the category; the hotel sets the amounts.",
    description: "Description", lineKind: "Adjustment type", CHARGE: "Charge", CREDIT: "Credit", amount: "Amount (USD)", addLine: "Add item", removeLine: "Remove item", terms: "Quote terms", validity: "Validity (minutes)", noChargeReason: "Reason for no additional charge",
    PAYMENT_DUE: "Proposed additional charge", NO_CHARGE: "No additional charge", CREDIT_DUE: "Proposed credit", deltaHelp: "This amount covers the requested change only.", saveQuote: "Save quote", expires: "Valid until", quoteReview: "Hotel quote", approve: "Approve for the hotel", approvalNote: "Review the amounts and terms before approving this version.",
    withdraw: "Withdraw request", withdrawReason: "Reason for withdrawal", withdrawConfirm: "Confirm withdrawal", withdrawnReason: "Request withdrawn", requestSaved: "The request has been saved for hotel review.", quoteSaved: "The quote has been saved.", approved: "The proposal has been approved by the hotel.", withdrawn: "The request has been withdrawn.",
    error: "The request could not be completed. Please try again.", denied: "This workspace is not available to your account. Refresh the information or sign in again.", invalid: "Check the selected dates, rooms and amounts.", unavailable: "The requested room or nights are unavailable. Review another option.", conflict: "The reservation or request has changed. Refresh the information before continuing.",
    uncertain: "The save could not be confirmed. Retry the same operation to recover its result without creating a duplicate.", retry: "Retry operation", saving: "Saving…", assignmentRequired: "This stay needs an assigned room before a change can be requested.", staleHelp: "Prepare a new request using the current reservation version.", expiredHelp: "Review a new quote before approving it.", currencyHelp: "Quotes in this stage are available for hotels configured in USD.",
  },
};
type Text = typeof copy[StayProposalLanguage];
type Props = StayScope & { api?: HotelStayProposalsApi; language?: StayProposalLanguage };
type Pending = { kind: "CREATE"; command: StayCreateCommand } | { kind: "QUOTE"; id: string; command: StayQuoteCommand } |
  { kind: "APPROVE"; id: string; command: StayApproveCommand } | { kind: "WITHDRAW"; id: string; command: StayWithdrawCommand };
const uid = () => crypto.randomUUID();
function errorText(error: unknown, text: Text) {
  if (isStayProposalAccessError(error)) return text.denied;
  if (error instanceof HotelStayProposalsApiError) {
    if (/UNAVAILABLE|EXHAUSTED|BLOCKED/.test(error.code)) return text.unavailable;
    if ([409, 410].includes(error.status)) return text.conflict;
    if ([400, 422].includes(error.status)) return text.invalid;
  }
  return text.error;
}
function checkWorkspace(value: StayWorkspace, scope: StayScope) {
  assertStayScope(value.scope, scope);
  if (value.configuration) assertStayScope(value.configuration.scope, scope);
  value.bookings.forEach(row => { assertStayScope(row.booking.scope, scope); assertStayScope(row.plan.scope, scope); });
  value.proposals.forEach(row => checkItem(row, scope));
}
function checkItem(item: StayProposalItem, scope: StayScope) {
  assertStayScope(item.proposal.scope, scope); assertStayScope(item.proposal.beforePlan.scope, scope); assertStayScope(item.proposal.afterPlan.scope, scope);
}
function roomLabel(id: string | null, config: StayConfiguration, text: Text) { return id === null ? text.unassigned : config.rooms.find(room => room.id === id)?.label ?? text.unassigned; }
function statusOf(item: StayProposalItem): StayEffectiveStatus {
  if (["QUOTED", "APPROVED"].includes(item.effectiveStatus) && item.proposal.quote && Date.parse(item.proposal.quote.expiresAt) <= Date.now()) return "EXPIRED";
  return item.effectiveStatus;
}
export default function HotelStayProposalsPanel(props: Props) { return <StayProposalWorkspace key={props.organizationId + ":" + props.hotelId} {...props} />; }

function StayProposalWorkspace({ organizationId, hotelId, api = hotelStayProposalsApi, language = "es" }: Props) {
  const text = copy[language], scope = { organizationId, hotelId };
  const [workspace, setWorkspace] = useState<StayWorkspace | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null);
  const [cursors, setCursors] = useState<{ bookingCursor: string | null; proposalCursor: string | null }>({ bookingCursor: null, proposalCursor: null }), [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<string | null>(null), [creating, setCreating] = useState(false), [editing, setEditing] = useState(false);
  const [phase, setPhase] = useState<"IDLE" | "SAVING" | "UNCERTAIN">("IDLE"), [stale, setStale] = useState(false), [message, setMessage] = useState<string | null>(null);
  const [, tick] = useState(0), hasQuote = Boolean(workspace?.proposals.some(row => row.proposal.quote));
  const pending = useRef<Pending | null>(null), operation = useRef<AbortController | null>(null), submitting = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    api.workspace({ organizationId, hotelId }, cursors, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      checkWorkspace(value, { organizationId, hotelId }); setWorkspace(value); setError(null);
    }).catch(reason => { if (!controller.signal.aborted) { setWorkspace(null); setSelected(null); setCreating(false); setError(reason); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, organizationId, hotelId, cursors, reload]);
  useEffect(() => () => { operation.current?.abort(); }, []);
  useEffect(() => { if (!hasQuote) return; const timer = window.setInterval(() => tick(value => value + 1), 30_000); return () => window.clearInterval(timer); }, [hasQuote]);
  function refresh(next = cursors) {
    if (submitting.current || phase === "UNCERTAIN") return;
    setWorkspace(null); setSelected(null); setCreating(false); setEditing(false); setStale(false); setMessage(null); setError(null); setLoading(true); setCursors(next); setReload(value => value + 1);
  }
  function deny(reason: unknown) { setWorkspace(null); setSelected(null); setCreating(false); setEditing(false); setError(reason); }
  async function mutate(action?: Pending) {
    if (submitting.current || loading || stale) return;
    const saved = pending.current ?? (action ? structuredClone(action) : null);
    if (!saved) return;
    pending.current = saved; submitting.current = true; setPhase("SAVING"); setError(null); setMessage(null);
    const controller = new AbortController(); operation.current = controller;
    try {
      const result: StayMutationResult = saved.kind === "CREATE" ? await api.create(scope, saved.command, controller.signal) :
        saved.kind === "QUOTE" ? await api.quote(scope, saved.id, saved.command, controller.signal) :
          saved.kind === "APPROVE" ? await api.approve(scope, saved.id, saved.command, controller.signal) : await api.withdraw(scope, saved.id, saved.command, controller.signal);
      if (controller.signal.aborted) return;
      assertStayScope(result.scope, scope); checkItem(result.item, scope);
      if (result.item.proposal.id !== (saved.kind === "CREATE" ? saved.command.proposalId : saved.id)) throw new HotelStayProposalsApiError(502, "HOTEL_STAY_PROPOSALS_RESPONSE_INVALID");
      setWorkspace(current => current ? { ...current, proposals: [result.item, ...current.proposals.filter(row => row.proposal.id !== result.item.proposal.id)] } : current);
      setSelected(result.item.proposal.id); setCreating(false); setEditing(false); setPhase("IDLE"); pending.current = null;
      setMessage(saved.kind === "CREATE" ? text.requestSaved : saved.kind === "QUOTE" ? text.quoteSaved : saved.kind === "APPROVE" ? text.approved : text.withdrawn);
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (isStayProposalAccessError(reason)) { pending.current = null; setPhase("IDLE"); deny(reason); }
      else if (!(reason instanceof HotelStayProposalsApiError) || reason.status >= 500) { setPhase("UNCERTAIN"); setError(null); }
      else { pending.current = null; setPhase("IDLE"); setError(reason); if ([409, 410].includes(reason.status)) setStale(true); }
    } finally { submitting.current = false; }
  }
  const locked = phase !== "IDLE", config = workspace?.configuration, current = workspace?.proposals.find(row => row.proposal.id === selected);
  return <section className="pg-owner-card pg-stay-proposals" aria-label={text.title}>
    <div className="pg-owner-heading"><div><h3>{text.title}</h3><p>{text.intro}</p></div><button type="button" className="pg-owner-button" disabled={loading || locked || ((editing || creating) && !stale)} onClick={() => refresh()}>{text.refresh}</button></div>
    {loading && <p role="status">{text.loading}</p>}{error ? <p className="pg-owner-error" role="alert">{errorText(error, text)}</p> : null}
    {message && <p className="pg-stay-success" role="status">{message}</p>}
    {phase === "UNCERTAIN" && <div className="pg-stay-notice" role="alert"><p>{text.uncertain}</p><button type="button" className="pg-owner-button" onClick={() => void mutate()}>{text.retry}</button></div>}
    {phase === "SAVING" && <p role="status">{text.saving}</p>}
    {workspace?.readiness === "NOT_PROMOTED" && <p className="pg-owner-note">{text.notReady}</p>}
    {workspace?.readiness === "READY" && config && <>
      <div className="pg-owner-actions"><button type="button" className="pg-owner-button pg-stay-primary" disabled={loading || locked || editing || creating || stale || !workspace.bookings.some(row => row.booking.source === "DIRECT" && row.booking.status === "CONFIRMED")} onClick={() => { setCreating(true); setSelected(null); setError(null); setMessage(null); }}>{text.newRequest}</button>
        <div className="pg-stay-pagination">{cursors.bookingCursor && <button type="button" className="pg-owner-button" disabled={locked || editing || creating} onClick={() => refresh({ ...cursors, bookingCursor: null })}>{text.firstBookings}</button>}
          {workspace.nextBookingCursor && <button type="button" className="pg-owner-button" disabled={locked || editing || creating} onClick={() => refresh({ ...cursors, bookingCursor: workspace.nextBookingCursor })}>{text.nextBookings}</button>}</div></div>
      {workspace.bookings.length === 0 && <p className="pg-owner-muted">{text.noBookings}</p>}
      {creating && <RequestForm scope={scope} api={api} bookings={workspace.bookings} configuration={config} language={language} disabled={locked || stale}
        onDenied={deny} onSave={command => void mutate({ kind: "CREATE", command })} onCancel={() => { setCreating(false); setError(null); }} />}
      <div className="pg-stay-list-heading"><h4>{text.requests}</h4><span className="pg-owner-muted">{workspace.proposals.length}</span></div>
      {workspace.proposals.length === 0 && <p className="pg-owner-muted">{text.noProposals}</p>}
      <ul className="pg-stay-list">{workspace.proposals.map(row => <li key={row.proposal.id}>
        <div><strong>{text[row.proposal.change.kind]}</strong><p className="pg-owner-muted">{text.booking}: {row.proposal.bookingId}</p></div>
        <span className={"pg-stay-status pg-stay-status-" + statusOf(row).toLowerCase()}>{text[statusOf(row)]}</span>
        <button type="button" className="pg-owner-button" aria-label={text.view + " " + row.proposal.id} aria-pressed={selected === row.proposal.id} disabled={locked || editing || creating || stale} onClick={() => { setSelected(row.proposal.id); setMessage(null); setError(null); }}>{text.view}</button>
      </li>)}</ul>
      <div className="pg-stay-pagination">{cursors.proposalCursor && <button type="button" className="pg-owner-button" disabled={locked || editing || creating} onClick={() => refresh({ ...cursors, proposalCursor: null })}>{text.firstProposals}</button>}
        {workspace.nextProposalCursor && <button type="button" className="pg-owner-button" disabled={locked || editing || creating} onClick={() => refresh({ ...cursors, proposalCursor: workspace.nextProposalCursor })}>{text.nextProposals}</button>}</div>
      {current && <ProposalDetail key={current.proposal.id + ":" + current.proposal.version} item={current} configuration={config} language={language} disabled={locked || stale}
        onEditing={setEditing} onAction={action => void mutate(action)} />}
      <p className="pg-stay-boundary">{text.boundary}</p>
    </>}
  </section>;
}

function PlanComparison({ before, after, logicalStayId, configuration, language }: { before: StayPlan; after: StayPlan; logicalStayId: string; configuration: StayConfiguration; language: StayProposalLanguage }) {
  const text = copy[language];
  return <div className="pg-stay-comparison">{([{ label: text.before, plan: before }, { label: text.after, plan: after }]).map(({ label, plan }) => <section key={label} aria-label={label}>
    <h4>{label}</h4><ul>{plan.logicalStays.find(stay => stay.id === logicalStayId)?.segments.map(segment => <li key={segment.id}>
      <strong>{text.room} {roomLabel(segment.roomId, configuration, text)}</strong>
      <span>{configuration.categories.find(category => category.id === segment.categoryId)?.title}</span>
      <span>{formatStayDate(segment.arrivalDate, language)} → {formatStayDate(segment.departureDate, language)}</span>
      <span className="pg-owner-muted">{configuration.ratePlans.find(rate => rate.id === segment.ratePlanId)?.title}</span>
    </li>)}</ul>
  </section>)}</div>;
}

function RequestForm({ scope, api, bookings, configuration, language, disabled, onDenied, onSave, onCancel }: {
  scope: StayScope; api: HotelStayProposalsApi; bookings: StayBookingView[]; configuration: StayConfiguration; language: StayProposalLanguage; disabled: boolean;
  onDenied: (error: unknown) => void; onSave: (command: StayCreateCommand) => void; onCancel: () => void;
}) {
  const text = copy[language];
  const [bookingId, setBookingId] = useState(""), [stayId, setStayId] = useState(""), [kind, setKind] = useState<"EXTEND_STAY" | "MOVE_ROOM">("EXTEND_STAY");
  const [date, setDate] = useState(""), [roomId, setRoomId] = useState(""), [ratePlanId, setRatePlanId] = useState(""), [note, setNote] = useState("");
  const [preview, setPreview] = useState<StayPreview | null>(null), [checking, setChecking] = useState(false), [error, setError] = useState<unknown>(null);
  const [ids] = useState(() => ({ commandId: uid(), proposalId: uid() })), checked = useRef<StayCreateCommand | null>(null), operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const selected = bookings.find(row => row.booking.id === bookingId), stay = selected?.plan.logicalStays.find(row => row.id === stayId), last = stay?.segments.at(-1);
  const destination = configuration.rooms.find(room => room.id === (roomId || last?.roomId)), rates = configuration.ratePlans.filter(rate => rate.categoryId === destination?.categoryId && (!last || rate.occupancy >= last.occupants));
  const assigned = stay && stay.segments.every(segment => segment.roomId !== null);
  const valid = selected?.booking.source === "DIRECT" && selected.booking.status === "CONFIRMED" && assigned && last && date &&
    (kind === "EXTEND_STAY" ? date > last.departureDate && (!roomId || Boolean(ratePlanId)) : Boolean(roomId && ratePlanId) && date >= stay.segments[0].arrivalDate && date < last.departureDate);
  const locked = disabled || checking;
  function edit(fn: () => void) { if (locked) return; fn(); setPreview(null); checked.current = null; setError(null); }
  function command(): StayCreateCommand | null {
    if (!valid || !selected || !stay) return null;
    const base = { bookingId, expectedBookingVersion: selected.booking.version, logicalStayId: stayId };
    const change: StayChange = kind === "EXTEND_STAY" ? { ...base, kind, departureDate: date, ...(roomId ? { roomId, ratePlanId } : {}) } : { ...base, kind, effectiveDate: date, roomId, ratePlanId };
    return { ...ids, change, note: note.trim() };
  }
  async function inspect() {
    const body = command(); if (!body || operation.current || disabled) return;
    setChecking(true); setError(null); setPreview(null); checked.current = null;
    const controller = new AbortController(); operation.current = controller;
    try {
      const result = await api.preview(scope, body, controller.signal);
      if (controller.signal.aborted) return;
      assertStayScope(result.scope, scope); assertStayScope(result.beforePlan.scope, scope); assertStayScope(result.afterPlan.scope, scope);
      if (result.beforePlan.bookingId !== body.change.bookingId || result.afterPlan.bookingId !== body.change.bookingId) throw new HotelStayProposalsApiError(403, "HOTEL_STAY_PROPOSALS_SCOPE_INVALID");
      checked.current = structuredClone(body); setPreview(result);
    } catch (reason) { if (!controller.signal.aborted) { setError(reason); if (isStayProposalAccessError(reason)) onDenied(reason); } }
    finally { operation.current = null; if (!controller.signal.aborted) setChecking(false); }
  }
  return <form className="pg-stay-editor" aria-label={text.requestForm} onSubmit={event => { event.preventDefault(); if (preview && checked.current && !locked) onSave(checked.current); }}>
    <h4>{text.requestForm}</h4><div className="pg-stay-fields"><label>{text.booking}<select aria-label={text.booking} disabled={locked} value={bookingId} onChange={event => edit(() => { setBookingId(event.target.value); setStayId(""); setDate(""); setRoomId(""); setRatePlanId(""); })}>
      <option value="">{text.chooseBooking}</option>{bookings.map(row => <option key={row.booking.id} value={row.booking.id} disabled={row.booking.source !== "DIRECT" || row.booking.status !== "CONFIRMED"}>{row.booking.id}{row.booking.source === "OTA" ? " · " + text.channel : row.booking.status === "CANCELLED" ? " · " + text.cancelled : ""}</option>)}</select></label>
      <label>{text.logicalStay}<select aria-label={text.logicalStay} disabled={locked || !selected} value={stayId} onChange={event => edit(() => { setStayId(event.target.value); setDate(""); setRoomId(""); setRatePlanId(""); })}>
        <option value="">{text.chooseStay}</option>{selected?.plan.logicalStays.map((row, index) => <option key={row.id} value={row.id}>{text.stay} {index + 1} · {roomLabel(row.segments.at(-1)?.roomId ?? null, configuration, text)}</option>)}</select></label>
      <label>{text.operation}<select aria-label={text.operation} disabled={locked || !stay} value={kind} onChange={event => edit(() => { setKind(event.target.value as typeof kind); setDate(""); setRoomId(""); setRatePlanId(""); })}><option value="EXTEND_STAY">{text.EXTEND_STAY}</option><option value="MOVE_ROOM">{text.MOVE_ROOM}</option></select></label>
      <label>{kind === "EXTEND_STAY" ? text.departure : text.effective}<input aria-label={kind === "EXTEND_STAY" ? text.departure : text.effective} type="date" required value={date} disabled={locked || !stay} min={kind === "EXTEND_STAY" ? last?.departureDate : stay?.segments[0].arrivalDate} max={kind === "MOVE_ROOM" ? last?.departureDate : undefined} onChange={event => edit(() => setDate(event.target.value))} /></label>
      <label>{text.destination}<select aria-label={text.destination} disabled={locked || !stay} value={roomId} onChange={event => edit(() => { setRoomId(event.target.value); setRatePlanId(""); })}><option value="">{kind === "EXTEND_STAY" ? text.keepRoom : text.chooseRoom}</option>
        {configuration.rooms.map(room => <option key={room.id} value={room.id}>{room.label} · {configuration.categories.find(category => category.id === room.categoryId)?.title}</option>)}</select></label>
      <label>{text.rate}<select aria-label={text.rate} disabled={locked || !stay || (kind === "EXTEND_STAY" && !roomId)} value={ratePlanId} onChange={event => edit(() => setRatePlanId(event.target.value))}><option value="">{kind === "EXTEND_STAY" && !roomId ? text.keepRate : text.chooseRate}</option>{rates.map(rate => <option key={rate.id} value={rate.id}>{rate.title}</option>)}</select></label>
    </div>
    {stay && !assigned && <p className="pg-owner-note">{text.assignmentRequired}</p>}
    <label>{text.note}<textarea aria-label={text.note} rows={2} maxLength={500} disabled={locked} value={note} onChange={event => edit(() => setNote(event.target.value))} /></label>
    {error ? <p className="pg-owner-error" role="alert">{errorText(error, text)}</p> : null}
    {preview && <div className="pg-stay-preview" role="region" aria-label={text.previewTitle}><PlanComparison before={preview.beforePlan} after={preview.afterPlan} logicalStayId={stayId} configuration={configuration} language={language} /><p className="pg-owner-muted">{text.previewNote}</p></div>}
    <div className="pg-stay-buttons"><button type="button" className="pg-owner-button" disabled={!valid || locked} onClick={() => void inspect()}>{checking ? text.checking : text.preview}</button>
      <button type="submit" className="pg-owner-button pg-stay-primary" disabled={!preview || locked}>{text.save}</button><button type="button" className="pg-owner-button" disabled={locked} onClick={onCancel}>{text.discard}</button></div>
  </form>;
}

function ProposalDetail({ item, configuration, language, disabled, onEditing, onAction }: {
  item: StayProposalItem; configuration: StayConfiguration; language: StayProposalLanguage; disabled: boolean;
  onEditing: (value: boolean) => void; onAction: (action: Pending) => void;
}) {
  const text = copy[language], proposal = item.proposal, quote = proposal.quote;
  const [mode, setMode] = useState<"QUOTE" | "WITHDRAW" | null>(null), [reason, setReason] = useState("");
  useEffect(() => { onEditing(mode !== null); return () => onEditing(false); }, [mode, onEditing]);
  const status = statusOf(item), canQuote = ["REQUESTED", "QUOTED", "EXPIRED"].includes(status) && ["REQUESTED", "QUOTED"].includes(proposal.status) && configuration.currency === "USD";
  return <article className="pg-stay-detail" aria-label={text.view + " " + proposal.id}>
    <div className="pg-owner-heading"><div><h4>{text[proposal.change.kind]}</h4><p className="pg-owner-muted">{text.booking}: {proposal.bookingId} · {text.version} {proposal.version}</p></div><span className={"pg-stay-status pg-stay-status-" + status.toLowerCase()}>{text[status]}</span></div>
    {proposal.note && <p className="pg-stay-text">{proposal.note}</p>}
    <PlanComparison before={proposal.beforePlan} after={proposal.afterPlan} logicalStayId={proposal.change.logicalStayId} configuration={configuration} language={language} />
    {status === "STALE" && <p className="pg-owner-note">{text.staleHelp}</p>}{status === "EXPIRED" && <p className="pg-owner-note">{text.expiredHelp}</p>}
    {quote && <section className="pg-stay-quote" aria-label={text.quoteReview}><h4>{text.quoteReview}</h4><ul className="pg-stay-quote-lines">{quote.lines.map(line => <li key={line.id}><span>{line.description}<small>{text[line.kind]}</small></span><strong>{line.kind === "CREDIT" ? "−" : "+"}{formatStayMoney(line.amountMinor, language)}</strong></li>)}</ul>
      <div className="pg-stay-total"><span>{text[quote.settlement]}</span><strong>{formatStayMoney(Math.abs(quote.amountDifferenceMinor), language)}</strong></div><p className="pg-owner-muted">{text.deltaHelp}</p>
      <p className="pg-stay-text">{quote.terms}</p>{quote.noChargeReason && <p className="pg-stay-text">{text.noChargeReason}: {quote.noChargeReason}</p>}
      <p className="pg-owner-muted">{text.expires}: {new Date(quote.expiresAt).toLocaleString(language === "es" ? "es-PR" : "en-US", { timeZone: configuration.timezone })} · {configuration.timezone}</p>
    </section>}
    {proposal.withdrawalReason && <p className="pg-stay-text">{text.withdrawnReason}: {proposal.withdrawalReason}</p>}
    {!mode && <><div className="pg-stay-buttons">{canQuote && <button type="button" className="pg-owner-button" disabled={disabled} onClick={() => setMode("QUOTE")}>{quote ? text.requote : text.quote}</button>}
      {status === "QUOTED" && quote && <button type="button" className="pg-owner-button pg-stay-primary" disabled={disabled} onClick={() => { if (statusOf(item) === "QUOTED") onAction({ kind: "APPROVE", id: proposal.id, command: { commandId: uid(), expectedVersion: proposal.version, quoteFingerprint: quote.fingerprint } }); }}>{text.approve}</button>}
      {proposal.status !== "WITHDRAWN" && <button type="button" className="pg-owner-button" disabled={disabled} onClick={() => setMode("WITHDRAW")}>{text.withdraw}</button>}</div>
      {status === "QUOTED" && <p className="pg-owner-muted">{text.approvalNote}</p>}{configuration.currency !== "USD" && <p className="pg-owner-muted">{text.currencyHelp}</p>}</>}
    {mode === "QUOTE" && <QuoteForm language={language} disabled={disabled} onCancel={() => setMode(null)} onSave={command => onAction({ kind: "QUOTE", id: proposal.id, command: { ...command, commandId: uid(), expectedVersion: proposal.version } })} />}
    {mode === "WITHDRAW" && <form className="pg-stay-editor" aria-label={text.withdraw} onSubmit={event => { event.preventDefault(); if (!disabled && reason.trim()) onAction({ kind: "WITHDRAW", id: proposal.id, command: { commandId: uid(), expectedVersion: proposal.version, reason: reason.trim() } }); }}>
      <label>{text.withdrawReason}<textarea aria-label={text.withdrawReason} rows={2} maxLength={500} required disabled={disabled} value={reason} onChange={event => setReason(event.target.value)} /></label><div className="pg-stay-buttons"><button type="submit" className="pg-owner-button" disabled={disabled || !reason.trim()}>{text.withdrawConfirm}</button><button type="button" className="pg-owner-button" disabled={disabled} onClick={() => setMode(null)}>{text.cancel}</button></div>
    </form>}
  </article>;
}

type QuoteFormLine = { id: string; description: string; kind: "CHARGE" | "CREDIT"; amount: string };
function minorAmount(value: string): number | null {
  if (!/^\d{1,14}(?:[.,]\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().replace(",", ".").split(".");
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
}
function QuoteForm({ language, disabled, onSave, onCancel }: { language: StayProposalLanguage; disabled: boolean; onSave: (value: Omit<StayQuoteCommand, "commandId" | "expectedVersion">) => void; onCancel: () => void }) {
  const text = copy[language];
  const [lines, setLines] = useState<QuoteFormLine[]>(() => [{ id: uid(), description: "", kind: "CHARGE", amount: "" }]), [terms, setTerms] = useState(""), [minutes, setMinutes] = useState("60"), [reason, setReason] = useState("");
  const converted: StayQuoteLine[] = lines.map(line => ({ id: line.id, description: line.description.trim(), kind: line.kind, amountMinor: minorAmount(line.amount) ?? 0 }));
  const total = converted.reduce((sum, line) => sum + (line.kind === "CREDIT" ? -1n : 1n) * BigInt(line.amountMinor), 0n), absolute = total < 0n ? -total : total;
  const valid = lines.every(line => Boolean(line.description.trim()) && minorAmount(line.amount) !== null) && terms.trim() && Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 1440 && absolute <= BigInt(Number.MAX_SAFE_INTEGER) && (total !== 0n || reason.trim());
  const settlement = total > 0n ? "PAYMENT_DUE" : total < 0n ? "CREDIT_DUE" : "NO_CHARGE";
  function edit(id: string, patch: Partial<QuoteFormLine>) { setLines(current => current.map(line => line.id === id ? { ...line, ...patch } : line)); }
  return <form className="pg-stay-editor" aria-label={text.quoteTitle} onSubmit={event => { event.preventDefault(); if (valid && !disabled) onSave({ lines: converted, validForMinutes: Number(minutes), terms: terms.trim(), ...(total === 0n ? { noChargeReason: reason.trim() } : {}) }); }}>
    <h4>{text.quoteTitle}</h4><p className="pg-owner-muted">{text.quoteHelp}</p>
    {lines.map((line, index) => <fieldset key={line.id} className="pg-stay-line"><legend>{text.description} {index + 1}</legend>
      <label>{text.description}<input aria-label={text.description + " " + (index + 1)} maxLength={160} required disabled={disabled} value={line.description} onChange={event => edit(line.id, { description: event.target.value })} /></label>
      <label>{text.lineKind}<select aria-label={text.lineKind + " " + (index + 1)} disabled={disabled} value={line.kind} onChange={event => edit(line.id, { kind: event.target.value as QuoteFormLine["kind"] })}><option value="CHARGE">{text.CHARGE}</option><option value="CREDIT">{text.CREDIT}</option></select></label>
      <label>{text.amount}<input aria-label={text.amount + " " + (index + 1)} type="text" inputMode="decimal" placeholder="0.00" required disabled={disabled} value={line.amount} onChange={event => edit(line.id, { amount: event.target.value })} /></label>
      <button type="button" className="pg-owner-button" aria-label={text.removeLine + " " + (index + 1)} disabled={disabled || lines.length === 1} onClick={() => setLines(current => current.filter(row => row.id !== line.id))}>{text.removeLine}</button>
    </fieldset>)}
    <button type="button" className="pg-owner-button pg-stay-add" disabled={disabled || lines.length >= 30} onClick={() => setLines(current => [...current, { id: uid(), description: "", kind: "CHARGE", amount: "" }])}>{text.addLine}</button>
    <div className="pg-stay-total"><span>{text[settlement]}</span><strong>{formatStayMoney(absolute, language)}</strong></div><p className="pg-owner-muted">{text.deltaHelp}</p>
    <label>{text.terms}<textarea aria-label={text.terms} rows={3} maxLength={2000} required disabled={disabled} value={terms} onChange={event => setTerms(event.target.value)} /></label>
    <label>{text.validity}<input aria-label={text.validity} type="number" min={1} max={1440} step={1} required disabled={disabled} value={minutes} onChange={event => setMinutes(event.target.value)} /></label>
    {total === 0n && <label>{text.noChargeReason}<textarea aria-label={text.noChargeReason} rows={2} maxLength={500} required disabled={disabled} value={reason} onChange={event => setReason(event.target.value)} /></label>}
    <div className="pg-stay-buttons"><button type="submit" className="pg-owner-button pg-stay-primary" disabled={disabled || !valid}>{text.saveQuote}</button><button type="button" className="pg-owner-button" disabled={disabled} onClick={onCancel}>{text.cancel}</button></div>
  </form>;
}

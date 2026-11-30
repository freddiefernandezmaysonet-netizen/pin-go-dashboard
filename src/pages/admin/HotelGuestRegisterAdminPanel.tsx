import { useEffect, useRef, useState } from "react";
import type { HotelSetupItem } from "../../api/adminHotelSetups";
import {
  HotelGuestRegisterApiError, hotelGuestRegisterApi, isRegisterAccessError,
  type HotelGuestRegisterApi, type RegisterAssociation, type RegisterLanguage, type RegisterList,
  type RegisterReservation, type RegisterScope, type RegisterSummary,
} from "../../api/hotelGuestRegister";
import "../hotels/HotelGuestRegisterPanel.css";

const copy = {
  es: { title: "Registro documental del hotel", intro: "Vincula una reserva concreta con este hotel para habilitar sus datos documentales.", loading: "Consultando vínculos…", refresh: "Actualizar vínculos", empty: "Todavía no hay reservas vinculadas al registro de este hotel.", reference: "Número o ID de reserva", search: "Buscar reserva", searching: "Buscando…", reservation: "Reserva", guest: "Huésped", property: "Alojamiento de la reserva", arrival: "Entrada prevista", departure: "Salida prevista", guests: "Personas", room: "Habitación del hotel", chooseRoom: "Selecciona una habitación guardada", jurisdiction: "Jurisdicción documental", chooseJurisdiction: "Selecciona la jurisdicción", pr: "Puerto Rico", bind: "Vincular y habilitar registro", binding: "Vinculando…", bound: "La reserva quedó vinculada al registro del hotel.", clear: "Limpiar selección", linked: "Esta reserva ya tiene una vinculación documental.", capacity: "La habitación debe admitir a todas las personas de la reserva.", structureRequired: "Completa y guarda la estructura del hotel antes de vincular reservas. Los registros existentes se conservan.", disabled: "Guarda o resuelve los cambios de las otras secciones antes de gestionar los vínculos.", error: "No pudimos consultar el registro. Intenta nuevamente.", denied: "Tu sesión no tiene acceso a esta información.", missing: "No encontramos esa reserva dentro de la cuenta del hotel.", invalid: "Revisa la reserva, la habitación y la jurisdicción seleccionadas.", conflict: "La reserva o la configuración cambió. Actualiza el hotel antes de volver a vincular.", uncertain: "No pudimos confirmar el vínculo. Reintenta la misma operación para recuperar su resultado sin duplicarlo.", retry: "Reintentar vinculación", reloadHotel: "Actualizar configuración del hotel", pause: "Pausar captura", resume: "Reanudar captura", working: "Procesando…", changed: "El estado de captura quedó actualizado.", toggleUncertain: "No pudimos confirmar el cambio. Actualiza los vínculos antes de realizar otra acción.", sourceIssue: "La reserva requiere revisión antes de guardar nuevos datos. El archivo guardado se conserva.", pauseHelp: "Pausar la captura conserva los registros que ya se guardaron.", PENDING: "Información pendiente", COMPLETE: "Datos completos", NEEDS_UPDATE: "Requiere actualización", DISABLED: "Captura pausada", first: "Primera página", next: "Siguiente página" },
  en: { title: "Hotel documentary register", intro: "Link a specific reservation to this hotel to enable its documentary details.", loading: "Loading links…", refresh: "Refresh links", empty: "No reservations have been linked to this hotel’s register yet.", reference: "Reservation number or ID", search: "Find reservation", searching: "Searching…", reservation: "Reservation", guest: "Guest", property: "Reservation accommodation", arrival: "Expected check-in", departure: "Expected checkout", guests: "Guests", room: "Hotel room", chooseRoom: "Select a saved room", jurisdiction: "Documentary jurisdiction", chooseJurisdiction: "Select the jurisdiction", pr: "Puerto Rico", bind: "Link and enable register", binding: "Linking…", bound: "The reservation has been linked to the hotel register.", clear: "Clear selection", linked: "This reservation already has a documentary link.", capacity: "The room must accommodate everyone in the reservation.", structureRequired: "Complete and save the hotel structure before linking reservations. Existing records are preserved.", disabled: "Save or resolve changes in the other sections before managing links.", error: "The register could not be loaded. Please try again.", denied: "Your session cannot access this information.", missing: "That reservation was not found within the hotel’s account.", invalid: "Review the reservation, room and selected jurisdiction.", conflict: "The reservation or configuration has changed. Refresh the hotel before linking again.", uncertain: "The link could not be confirmed. Retry the same operation to recover its result without creating a duplicate.", retry: "Retry link", reloadHotel: "Refresh hotel configuration", pause: "Pause capture", resume: "Resume capture", working: "Processing…", changed: "The capture status has been updated.", toggleUncertain: "The change could not be confirmed. Refresh the links before taking another action.", sourceIssue: "The reservation needs review before new details can be saved. Its saved archive is preserved.", pauseHelp: "Pausing capture preserves the records that have already been saved.", PENDING: "Information pending", COMPLETE: "Details complete", NEEDS_UPDATE: "Update needed", DISABLED: "Capture paused", first: "First page", next: "Next page" },
};
type Props = {
  item: HotelSetupItem; api?: HotelGuestRegisterApi; language?: RegisterLanguage; disabled: boolean;
  onDirty: (value: boolean) => void; onBusy: (value: boolean) => void; onReloadHotel: () => void;
};
function reservationDate(value: string, language: RegisterLanguage, timezone?: string | null) {
  try { return new Date(value).toLocaleDateString(language === "es" ? "es-PR" : "en-US", { timeZone: timezone || "UTC", year: "numeric", month: "short", day: "numeric" }); }
  catch { return new Date(value).toLocaleDateString(language === "es" ? "es-PR" : "en-US", { timeZone: "UTC" }); }
}
function assertScope(value: RegisterScope, scope: RegisterScope) {
  if (value.hotelId !== scope.hotelId || value.organizationId !== scope.organizationId) throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
}
function withoutDetails(value: RegisterSummary): RegisterSummary {
  return { id: value.id, reservationId: value.reservationId, reservationReference: value.reservationReference, guestName: value.guestName,
    roomKey: value.roomKey, roomLabel: value.roomLabel, hotelName: value.hotelName, timezone: value.timezone, jurisdictionCode: value.jurisdictionCode,
    isEnabled: value.isEnabled, configVersion: value.configVersion, documentVersion: value.documentVersion, currentStay: value.currentStay,
    sourceIssue: value.sourceIssue, needsUpdate: value.needsUpdate, state: value.state, createdAt: value.createdAt, updatedAt: value.updatedAt };
}
export default function HotelGuestRegisterAdminPanel(props: Props) {
  return <AdminRegisterWorkspace key={`${props.item.organization.id}:${props.item.id}`} {...props} />;
}
function AdminRegisterWorkspace({ item, api = hotelGuestRegisterApi, language = "es", disabled, onDirty, onBusy, onReloadHotel }: Props) {
  const text = copy[language], organizationId = item.organization.id, hotelId = item.id, scope = { organizationId, hotelId };
  const [list, setList] = useState<RegisterList | null>(null), [loading, setLoading] = useState(true), [cursor, setCursor] = useState<string | null>(null), [reload, setReload] = useState(0);
  const [reference, setReference] = useState(""), [roomKey, setRoomKey] = useState(""), [jurisdiction, setJurisdiction] = useState<"" | "US-PR">("");
  const [preview, setPreview] = useState<{ reservation: RegisterReservation; setupVersion: number } | null>(null);
  const [busy, setBusy] = useState<"search" | "bind" | "toggle" | null>(null), [uncertain, setUncertain] = useState(false), [stale, setStale] = useState(false), [needsRefresh, setNeedsRefresh] = useState(false), [denied, setDenied] = useState(false);
  const [error, setError] = useState<"error" | "denied" | "missing" | "invalid" | "conflict" | "uncertain" | "toggleUncertain" | null>(null), [notice, setNotice] = useState<"bound" | "changed" | null>(null);
  const active = useRef<AbortController | null>(null), locked = useRef(false), pending = useRef<RegisterAssociation | null>(null);
  const hasDraft = Boolean(reference || roomKey || jurisdiction || preview || pending.current);
  const reservation = preview?.setupVersion === item.version ? preview.reservation : null;
  const categories = new Map(item.categories.map(row => [row.key, row]));
  const structureReady = item.status === "PENDING_CONNECTIONS";
  const selectedRoom = item.rooms.find(row => row.key === roomKey), capacity = selectedRoom ? categories.get(selectedRoom.categoryKey)?.capacity ?? 0 : 0;
  useEffect(() => { onDirty(hasDraft); }, [hasDraft, onDirty]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    api.listAdmin({ organizationId, hotelId }, cursor, controller.signal).then(value => {
      if (controller.signal.aborted) return; assertScope(value, { organizationId, hotelId }); setList(value); setError(null); setNeedsRefresh(false); setDenied(false);
    }).catch(failure => { if (!controller.signal.aborted) {
      setList(null); setError(isRegisterAccessError(failure) ? "denied" : "error");
      if (isRegisterAccessError(failure)) { setPreview(null); setReference(""); setRoomKey(""); setJurisdiction(""); pending.current = null; setDenied(true); }
    } }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, organizationId, hotelId, cursor, reload]);
  function clear() { pending.current = null; setPreview(null); setReference(""); setRoomKey(""); setJurisdiction(""); setUncertain(false); setError(null); setNotice(null); }
  function refresh(nextCursor = cursor) {
    if (locked.current || uncertain || disabled) return; setLoading(true); setList(null); setError(null); setNeedsRefresh(true); setCursor(nextCursor); setReload(value => value + 1);
  }
  function failedAccess() { setList(null); setPreview(null); setReference(""); setRoomKey(""); setJurisdiction(""); pending.current = null; setDenied(true); }
  async function lookup() {
    if (locked.current || disabled || denied || uncertain || stale || !structureReady || !reference.trim()) return;
    locked.current = true; setBusy("search"); onBusy(true); setPreview(null); setError(null); setNotice(null);
    const controller = new AbortController(); active.current = controller;
    try {
      const value = await api.lookup(scope, reference.trim(), controller.signal);
      if (controller.signal.aborted) return; assertScope(value, scope); setPreview({ reservation: value.reservation, setupVersion: item.version });
    } catch (failure) { if (!controller.signal.aborted) {
      setError(failure instanceof HotelGuestRegisterApiError && failure.status === 404 ? "missing" : isRegisterAccessError(failure) ? "denied" : "error");
      if (failure instanceof HotelGuestRegisterApiError && [401, 403].includes(failure.status)) failedAccess();
    } } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(null); onBusy(false); } }
  }
  async function bind() {
    if (locked.current || disabled || denied || stale || (!structureReady && !pending.current)) return;
    if (!pending.current) {
      if (!reservation || reservation.existingStayId || !selectedRoom || capacity < reservation.occupantCount || jurisdiction !== "US-PR") { setError("invalid"); return; }
      pending.current = { requestId: crypto.randomUUID(), setupVersion: item.version, reservationId: reservation.id, roomKey: selectedRoom.key, jurisdictionCode: "US-PR" };
    }
    locked.current = true; setBusy("bind"); onBusy(true); setError(null); setNotice(null);
    const controller = new AbortController(); active.current = controller;
    try {
      const value = await api.associate(scope, pending.current, controller.signal);
      if (controller.signal.aborted) return; assertScope(value, scope);
      if (value.item.reservationId !== pending.current.reservationId || value.item.roomKey !== pending.current.roomKey) throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
      clear(); setNotice("bound"); setLoading(true); setReload(count => count + 1);
    } catch (failure) { if (!controller.signal.aborted) {
      if (isRegisterAccessError(failure)) { failedAccess(); setError("denied"); }
      else if (failure instanceof HotelGuestRegisterApiError && failure.status >= 400 && failure.status < 500) {
        pending.current = null; setUncertain(false); setStale(failure.status === 409); setError(failure.status === 409 ? "conflict" : "invalid");
      } else { setUncertain(true); setError("uncertain"); }
    } } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(null); onBusy(false); } }
  }
  async function toggle(row: RegisterSummary) {
    if (locked.current || disabled || denied || hasDraft || needsRefresh || stale) return;
    locked.current = true; setBusy("toggle"); onBusy(true); setError(null); setNotice(null);
    const controller = new AbortController(); active.current = controller;
    try {
      const value = await api.configure(scope, row.id, { configVersion: row.configVersion, isEnabled: !row.isEnabled }, controller.signal);
      if (controller.signal.aborted) return; assertScope(value, scope);
      if (value.item.id !== row.id) throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
      setList(current => current ? { ...current, items: current.items.map(entry => entry.id === row.id ? withoutDetails(value.item) : entry) } : null); setNotice("changed");
    } catch (failure) { if (!controller.signal.aborted) {
      if (isRegisterAccessError(failure)) { failedAccess(); setError("denied"); }
      else { setNeedsRefresh(true); setError("toggleUncertain"); }
    } } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(null); onBusy(false); } }
  }
  const blocked = disabled || Boolean(busy) || denied || uncertain || stale || !structureReady;
  const canBind = Boolean(structureReady && reservation && !reservation.existingStayId && selectedRoom && capacity >= reservation.occupantCount && jurisdiction === "US-PR");
  return <section className="pg-hotel-panel pg-register" aria-label={text.title}>
    <div className="pg-hotel-section-heading"><div><h3>{text.title}</h3><p className="pg-hotel-description">{text.intro}</p></div>
      <button type="button" className="pg-hotel-button" disabled={disabled || Boolean(busy) || loading || uncertain} onClick={() => refresh()}>{text.refresh}</button></div>
    {!structureReady && <p className="pg-hotel-muted">{text.structureRequired}</p>}
    {loading && <p role="status">{text.loading}</p>}{disabled && <p className="pg-hotel-muted">{text.disabled}</p>}
    {error && <p className="pg-hotel-message pg-hotel-error" role="alert">{text[error]}</p>}{notice && <p className="pg-hotel-message pg-hotel-success" role="status">{text[notice]}</p>}
    {!denied && <form className="pg-register-editor" aria-label={text.bind} onSubmit={event => { event.preventDefault(); void bind(); }}>
      <div className="pg-hotel-form-grid"><label className="pg-register-field">{text.reference}<input maxLength={128} value={reference} disabled={blocked} placeholder="PG-2026-000123" onChange={event => { setReference(event.target.value); setPreview(null); setError(null); setNotice(null); }}
        onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void lookup(); } }} /></label>
        <div className="pg-hotel-actions"><button type="button" className="pg-hotel-button" disabled={blocked || !reference.trim()} onClick={() => void lookup()}>{busy === "search" ? text.searching : text.search}</button></div></div>
      {reservation && <div className="pg-register-preview"><strong>{text.reservation}: {reservation.reference}</strong><p>{text.guest}: {reservation.guestName}</p><p>{text.property}: {reservation.propertyName}</p>
        <p>{text.arrival}: {reservationDate(reservation.checkIn, language, item.profile.timezone)} · {text.departure}: {reservationDate(reservation.checkOut, language, item.profile.timezone)}</p><p>{text.guests}: {reservation.occupantCount}</p>
        {reservation.existingStayId && <p>{text.linked}</p>}</div>}
      <div className="pg-hotel-form-grid"><label className="pg-register-field">{text.room}<select aria-label={text.room} value={selectedRoom?.key ?? ""} disabled={blocked} onChange={event => setRoomKey(event.target.value)}>
        <option value="">{text.chooseRoom}</option>{item.rooms.map(room => <option key={room.key} value={room.key} disabled={Boolean(reservation && (categories.get(room.categoryKey)?.capacity ?? 0) < reservation.occupantCount)}>{room.label} · {categories.get(room.categoryKey)?.name ?? ""} · {categories.get(room.categoryKey)?.capacity ?? 0} {text.guests.toLowerCase()}</option>)}
      </select></label><label className="pg-register-field">{text.jurisdiction}<select aria-label={text.jurisdiction} value={jurisdiction} disabled={blocked} onChange={event => setJurisdiction(event.target.value as "" | "US-PR")}><option value="">{text.chooseJurisdiction}</option><option value="US-PR">{text.pr}</option></select></label></div>
      <p className="pg-hotel-muted">{text.capacity}</p>
      <div className="pg-hotel-actions"><button type="submit" className="pg-hotel-button pg-hotel-primary" disabled={disabled || Boolean(busy) || denied || stale || (!uncertain && !canBind)}>{busy === "bind" ? text.binding : uncertain ? text.retry : text.bind}</button>
        {stale ? <button type="button" className="pg-hotel-button" disabled={disabled || Boolean(busy)} onClick={() => { clear(); onDirty(false); onReloadHotel(); }}>{text.reloadHotel}</button> : <button type="button" className="pg-hotel-button" disabled={Boolean(busy) || uncertain || disabled} onClick={clear}>{text.clear}</button>}</div>
    </form>}
    {!loading && list?.items.length === 0 && <p className="pg-hotel-muted">{text.empty}</p>}
    {list && <div className="pg-register-admin-list">{list.items.map(row => <article key={row.id} className="pg-register-admin-item"><strong>{row.reservationReference} · {text.room} {row.roomLabel}</strong><p>{row.guestName} · {text[row.state]}</p>{row.sourceIssue && <p className="pg-hotel-muted">{text.sourceIssue}</p>}
      <button type="button" className="pg-hotel-button" disabled={disabled || Boolean(busy) || denied || hasDraft || needsRefresh || stale} onClick={() => void toggle(row)}>{busy === "toggle" ? text.working : row.isEnabled ? text.pause : text.resume}</button></article>)}</div>}
    <p className="pg-hotel-muted">{text.pauseHelp}</p><div className="pg-hotel-actions">{cursor && <button type="button" className="pg-hotel-button" disabled={loading || Boolean(busy) || disabled || uncertain} onClick={() => refresh(null)}>{text.first}</button>}
      {list?.nextCursor && <button type="button" className="pg-hotel-button" disabled={loading || Boolean(busy) || disabled || uncertain} onClick={() => refresh(list.nextCursor)}>{text.next}</button>}</div>
  </section>;
}

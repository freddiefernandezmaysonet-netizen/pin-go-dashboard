import { useCallback, useEffect, useRef, useState } from "react";
import {
  HotelGuestRegisterApiError, formatRegisterDate, hotelGuestRegisterApi, isRegisterAccessError,
  type HotelGuestRegisterApi, type RegisterDetail, type RegisterGuest, type RegisterLanguage,
  type RegisterList, type RegisterRevision, type RegisterScope,
} from "../../api/hotelGuestRegister";
import "./HotelGuestRegisterPanel.css";

const copy = {
  es: { title: "Registro de huéspedes", intro: "Consulta los datos documentales de las estancias vinculadas a este hotel.", refresh: "Actualizar registros", loading: "Consultando registros…", empty: "Todavía no hay estancias vinculadas. Pin&Go prepara la vinculación de las reservas de este hotel.", first: "Primera página", next: "Siguiente página", reservation: "Reserva", guest: "Huésped", room: "Habitación", state: "Datos del registro", view: "Consultar", PENDING: "Información pendiente", COMPLETE: "Datos completos", NEEDS_UPDATE: "Requiere actualización", DISABLED: "Captura pausada", error: "No pudimos cargar el registro. Intenta nuevamente.", denied: "El registro no está disponible para tu cuenta. Actualiza la información o vuelve a iniciar sesión.", revision: "Versión del registro", latest: "Versión actual", version: "Versión", noRecord: "Todavía no se han guardado los datos de las personas alojadas.", historical: "Estás consultando una versión anterior. Las correcciones se realizan sobre la versión actual.", changed: "La reserva cambió. Revisa las fechas y las personas alojadas antes de guardar una nueva versión.", arrivalScheduled: "Llegada prevista", arrivalConfirmed: "Llegada confirmada", departureScheduled: "Salida prevista", departureConfirmed: "Salida confirmada", timezone: "Zona horaria", fullName: "Nombre completo", address: "Dirección residencial", recorded: "Guardado el", correction: "Motivo", byGuest: "Registro del huésped", byStaff: "Registro del hotel", download: "Descargar esta versión (CSV)", exporting: "Preparando descarga…", edit: "Completar o corregir datos", editTitle: "Actualizar datos del registro", count: "Personas en la reserva", person: "Persona", add: "Añadir persona", remove: "Quitar persona", countHelp: "Incluye los datos de cada persona alojada. La cantidad debe coincidir con la reserva.", addressHelp: "Dirección de residencia habitual, con ciudad y país; incluye región y código postal cuando correspondan.", confirmArrival: "Confirmar o corregir la llegada realizada", confirmDeparture: "Confirmar o corregir la salida realizada", actualHelp: "Confirma solo hechos ya ocurridos. Estas fechas documentales no cambian la reserva ni los accesos.", confirmArrivalFirst: "Para confirmar la salida, primero debe constar una llegada confirmada.", reason: "Motivo del registro o de la corrección", save: "Guardar nueva versión", saving: "Guardando…", cancel: "Cancelar edición", saved: "La nueva versión del registro quedó guardada.", invalid: "Completa los nombres, direcciones y motivo; revisa la cantidad de personas y las fechas confirmadas.", conflict: "El registro cambió o requiere revisión. Actualízalo antes de guardar otra corrección.", uncertain: "No pudimos confirmar el guardado. Reintenta la misma operación para consultar su resultado sin duplicarla.", retry: "Reintentar guardado", reload: "Actualizar registro", sourceIssue: "La reserva actual tiene una cantidad de personas o zona horaria que requiere revisión. Puedes consultar y exportar las versiones guardadas; corrige la reserva antes de registrar nuevos datos.", datesLocked: "Esta estancia admite correcciones de datos, pero no nuevas confirmaciones de fechas.", archiveOnly: "Los datos completos indican que la plantilla está llena. La identidad y las condiciones de la reserva se gestionan por separado." },
  en: { title: "Guest register", intro: "Review the documentary details of stays linked to this hotel.", refresh: "Refresh registers", loading: "Loading registers…", empty: "No stays have been linked yet. Pin&Go prepares the reservation links for this hotel.", first: "First page", next: "Next page", reservation: "Reservation", guest: "Guest", room: "Room", state: "Register details", view: "View", PENDING: "Information pending", COMPLETE: "Details complete", NEEDS_UPDATE: "Update needed", DISABLED: "Capture paused", error: "The register could not be loaded. Please try again.", denied: "This register is not available to your account. Refresh the information or sign in again.", revision: "Register version", latest: "Current version", version: "Version", noRecord: "Details for the staying guests have not been saved yet.", historical: "You are viewing an earlier version. Corrections are made to the current version.", changed: "The reservation has changed. Review the dates and staying guests before saving a new version.", arrivalScheduled: "Expected arrival", arrivalConfirmed: "Confirmed arrival", departureScheduled: "Expected departure", departureConfirmed: "Confirmed departure", timezone: "Timezone", fullName: "Full name", address: "Residential address", recorded: "Saved on", correction: "Reason", byGuest: "Guest entry", byStaff: "Hotel entry", download: "Download this version (CSV)", exporting: "Preparing download…", edit: "Complete or correct details", editTitle: "Update register details", count: "Guests in the reservation", person: "Guest", add: "Add guest", remove: "Remove guest", countHelp: "Include every staying guest. The number of entries must match the reservation.", addressHelp: "Usual residential address, including city and country; include region and postal code where applicable.", confirmArrival: "Confirm or correct the actual arrival", confirmDeparture: "Confirm or correct the actual departure", actualHelp: "Confirm only events that have already happened. These documentary dates do not change the reservation or access credentials.", confirmArrivalFirst: "An arrival must be confirmed before the departure can be confirmed.", reason: "Reason for the entry or correction", save: "Save new version", saving: "Saving…", cancel: "Cancel editing", saved: "The new register version has been saved.", invalid: "Complete the names, addresses and reason; check the guest count and confirmed dates.", conflict: "The register has changed or needs review. Refresh it before saving another correction.", uncertain: "The save could not be confirmed. Retry the same operation to recover its result without creating a duplicate.", retry: "Retry save", reload: "Refresh register", sourceIssue: "The current reservation’s guest count or timezone needs review. Saved versions remain available to view and export; correct the reservation before saving new details.", datesLocked: "This stay allows corrections to guest details, but no new date confirmations.", archiveOnly: "Details complete means the template has been filled in. Identity and reservation terms are managed separately." },
};
type Text = typeof copy[RegisterLanguage];
type Download = (file: { blob: Blob; filename: string }) => void;
function saveDownload({ blob, filename }: { blob: Blob; filename: string }) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
function checkContext(value: RegisterScope, scope: RegisterScope) {
  if (value.hotelId !== scope.hotelId || value.organizationId !== scope.organizationId) throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
}
function errorText(error: unknown, text: Text) {
  return isRegisterAccessError(error) ? text.denied : error instanceof HotelGuestRegisterApiError && error.status === 409 ? text.conflict : text.error;
}
type Props = RegisterScope & { api?: HotelGuestRegisterApi; language?: RegisterLanguage; onDownload?: Download };
export default function HotelGuestRegisterPanel(props: Props) {
  return <RegisterWorkspace key={`${props.organizationId}:${props.hotelId}`} {...props} />;
}
function RegisterWorkspace({ organizationId, hotelId, api = hotelGuestRegisterApi, language = "es", onDownload = saveDownload }: Props) {
  const text = copy[language], scope = { organizationId, hotelId };
  const [list, setList] = useState<RegisterList | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null);
  const [cursor, setCursor] = useState<string | null>(null), [reload, setReload] = useState(0), [selected, setSelected] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.listOwner({ organizationId, hotelId }, cursor, controller.signal).then(value => {
      if (controller.signal.aborted) return; checkContext(value, { organizationId, hotelId }); setList(value); setError(null);
    }).catch(reason => { if (!controller.signal.aborted) { setList(null); setSelected(null); setError(reason); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, organizationId, hotelId, cursor, reload]);
  function refresh(nextCursor = cursor) { if (busy) return; setSelected(null); setList(null); setError(null); setLoading(true); setCursor(nextCursor); setReload(value => value + 1); }
  const denied = useCallback((reason: unknown) => { setList(null); setSelected(null); setError(reason); setBusy(false); }, []);
  return <section className="pg-owner-card pg-register" aria-label={text.title}>
    <div className="pg-owner-heading"><div><h3>{text.title}</h3><p>{text.intro}</p></div>
      <button type="button" className="pg-owner-button" disabled={loading || busy} onClick={() => refresh()}>{text.refresh}</button></div>
    {loading && <p role="status">{text.loading}</p>}{error ? <p className="pg-owner-error" role="alert">{errorText(error, text)}</p> : null}
    {!loading && list?.items.length === 0 && <p className="pg-owner-muted">{text.empty}</p>}
    {list && list.items.length > 0 && <ul className="pg-register-list" aria-label={text.title}>{list.items.map(row => <li className="pg-register-list-entry" key={row.id}>
      <div><strong>{row.reservationReference}</strong><p>{row.guestName}</p></div>
      <div><span className="pg-owner-muted">{text.room}</span><strong>{row.roomLabel}</strong></div>
      <div><span className="pg-owner-muted">{text.state}</span><span>{text[row.state]}</span></div>
      <button type="button" className="pg-owner-button" aria-label={`${text.view} ${row.reservationReference}`} aria-pressed={selected === row.id} disabled={busy} onClick={() => setSelected(row.id)}>{text.view}</button>
    </li>)}</ul>}
    <div className="pg-owner-actions">{cursor && <button type="button" className="pg-owner-button" disabled={loading || busy} onClick={() => refresh(null)}>{text.first}</button>}
      {list?.nextCursor && <button type="button" className="pg-owner-button" disabled={loading || busy} onClick={() => refresh(list.nextCursor)}>{text.next}</button>}</div>
    {selected && <RegisterRecord key={selected} scope={scope} stayId={selected} api={api} language={language} onDownload={onDownload} onDenied={denied} onBusy={setBusy}
      onSaved={() => { setLoading(true); setReload(value => value + 1); }} />}
    <p className="pg-owner-muted">{text.archiveOnly}</p>
  </section>;
}
function RegisterRecord({ scope, stayId, api, language, onDownload, onDenied, onBusy, onSaved }: {
  scope: RegisterScope; stayId: string; api: HotelGuestRegisterApi; language: RegisterLanguage; onDownload: Download;
  onDenied: (error: unknown) => void; onBusy: (value: boolean) => void; onSaved: () => void;
}) {
  const text = copy[language], { organizationId, hotelId } = scope;
  const [item, setItem] = useState<RegisterDetail | null>(null), [version, setVersion] = useState<number | undefined>(), [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null), [editing, setEditing] = useState(false), [busy, setBusy] = useState(false), [saved, setSaved] = useState(false);
  const operation = useRef<AbortController | null>(null), locked = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    api.read({ organizationId, hotelId }, stayId, version, controller.signal).then(value => {
      if (controller.signal.aborted) return; checkContext(value, { organizationId, hotelId });
      if (value.item.id !== stayId || (version !== undefined && value.item.selectedVersion !== version)) throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
      setItem(value.item); setError(null);
    }).catch(reason => { if (!controller.signal.aborted) { setItem(null); setEditing(false); setError(reason); if (isRegisterAccessError(reason)) onDenied(reason); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, organizationId, hotelId, stayId, version, reload, onDenied]);
  useEffect(() => { onBusy(busy || editing); }, [busy, editing, onBusy]);
  useEffect(() => () => { operation.current?.abort(); onBusy(false); }, [onBusy]);
  function select(value?: number) { if (locked.current || busy) return; setItem(null); setEditing(false); setSaved(false); setError(null); setLoading(true); setVersion(value); setReload(count => count + 1); }
  async function download() {
    if (!item?.selectedVersion || locked.current || busy || loading || editing) return;
    locked.current = true; setBusy(true); setError(null);
    const controller = new AbortController(); operation.current = controller;
    try {
      const file = await api.download(scope, stayId, item.selectedVersion, controller.signal);
      if (!controller.signal.aborted) onDownload(file);
    } catch (reason) { if (!controller.signal.aborted) { setError(reason); if (isRegisterAccessError(reason)) { setItem(null); onDenied(reason); } } }
    finally { locked.current = false; if (!controller.signal.aborted) setBusy(false); }
  }
  const record = item?.snapshot, stay = record?.stay ?? item?.currentStay, historical = item && item.selectedVersion !== null && item.selectedVersion !== item.documentVersion;
  return <section className="pg-register-detail" aria-label={text.revision}>
    {loading && <p role="status">{text.loading}</p>}{error ? <p className="pg-owner-error" role="alert">{errorText(error, text)}</p> : null}
    {saved && <p role="status">{text.saved}</p>}
    {item && <><div className="pg-owner-heading"><h3>{item.reservationReference} · {text.room} {item.roomLabel}</h3>
      <label className="pg-register-field">{text.revision}<select aria-label={text.revision} disabled={busy || editing} value={version === undefined ? "latest" : String(version)} onChange={event => select(event.target.value === "latest" ? undefined : Number(event.target.value))}>
        <option value="latest">{text.latest}{item.documentVersion ? ` · ${item.documentVersion}` : ""}</option>
        {[...item.history].sort((a, b) => b.version - a.version).map(row => <option key={row.version} value={row.version}>{text.version} {row.version}</option>)}
      </select></label></div>
      {item.sourceIssue && <p className="pg-owner-note" role="status">{text.sourceIssue}</p>}
      {historical && <p className="pg-owner-note">{text.historical}</p>}{item.needsUpdate && !item.sourceIssue && !historical && <p className="pg-owner-note">{text.changed}</p>}
      {stay && <dl className="pg-owner-facts"><div><dt>{stay.arrival.basis === "CONFIRMED" ? text.arrivalConfirmed : text.arrivalScheduled}</dt><dd>{formatRegisterDate(stay.arrival.localDate, language)}</dd></div>
        <div><dt>{stay.departure.basis === "CONFIRMED" ? text.departureConfirmed : text.departureScheduled}</dt><dd>{formatRegisterDate(stay.departure.localDate, language)}</dd></div><div><dt>{text.timezone}</dt><dd>{stay.timezone}</dd></div></dl>}
      {record ? <><div className="pg-owner-rooms" role="region" aria-label={text.guest} tabIndex={0}><table><thead><tr><th scope="col">{text.fullName}</th><th scope="col">{text.address}</th></tr></thead>
        <tbody>{record.guests.map((guest, index) => <tr key={index}><td>{guest.fullName}</td><td className="pg-register-address">{guest.residentialAddress}</td></tr>)}</tbody></table></div>
        <p className="pg-owner-muted">{text.recorded}: {new Date(record.recordedAt).toLocaleString(language === "es" ? "es-PR" : "en-US", { timeZone: record.stay.timezone })} · {record.actor.kind === "GUEST" ? text.byGuest : text.byStaff}</p>
        {record.correctionReason && <p className="pg-owner-muted">{text.correction}: {record.correctionReason}</p>}</> : <p className="pg-owner-muted">{text.noRecord}</p>}
      <div className="pg-owner-actions"><button type="button" className="pg-owner-button" disabled={!record || busy || editing} onClick={() => void download()}>{busy && !editing ? text.exporting : text.download}</button>
        {!historical && item.canRevise && item.currentStay && !editing && <button type="button" className="pg-owner-button" disabled={busy} onClick={() => { setEditing(true); setSaved(false); }}>{text.edit}</button>}</div>
      {editing && item.currentStay && item.canRevise && <RegisterEditor key={`${item.id}:${item.documentVersion}`} item={item} scope={scope} api={api} language={language}
        onBusy={setBusy} onDenied={onDenied} onCancel={() => setEditing(false)} onReload={() => { setBusy(false); select(); }}
        onSaved={value => { setItem(value); setVersion(value.selectedVersion ?? undefined); setEditing(false); setSaved(true); onSaved(); }} />}
    </>}
  </section>;
}
function todayAt(timezone: string) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return `${parts.find(p => p.type === "year")?.value}-${parts.find(p => p.type === "month")?.value}-${parts.find(p => p.type === "day")?.value}`;
}
function RegisterEditor({ item, scope, api, language, onBusy, onDenied, onCancel, onReload, onSaved }: {
  item: RegisterDetail; scope: RegisterScope; api: HotelGuestRegisterApi; language: RegisterLanguage;
  onBusy: (value: boolean) => void; onDenied: (error: unknown) => void; onCancel: () => void; onReload: () => void; onSaved: (item: RegisterDetail) => void;
}) {
  const text = copy[language];
  const [guests, setGuests] = useState<RegisterGuest[]>(() => item.snapshot ? item.snapshot.guests.map(row => ({ ...row })) : Array.from({ length: item.currentStay.occupantCount }, (_, index) => ({ fullName: index ? "" : item.guestName, residentialAddress: "" })));
  const [reason, setReason] = useState(""), [arrival, setArrival] = useState(item.currentStay.arrival.localDate), [departure, setDeparture] = useState(item.currentStay.departure.localDate);
  const [confirmArrival, setConfirmArrival] = useState(false), [confirmDeparture, setConfirmDeparture] = useState(false);
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [stale, setStale] = useState(false), [error, setError] = useState<"invalid" | "conflict" | "uncertain" | null>(null);
  const pending = useRef<RegisterRevision | null>(null), active = useRef<AbortController | null>(null), locked = useRef(false);
  useEffect(() => () => active.current?.abort(), []);
  const today = todayAt(item.timezone), disabled = busy || uncertain || stale;
  const arrivalConfirmed = confirmArrival || item.currentStay.arrival.basis === "CONFIRMED";
  const valid = guests.length === item.currentStay.occupantCount && guests.every(row => row.fullName.trim() && row.residentialAddress.trim()) && reason.trim() &&
    (!confirmArrival || (arrival && arrival <= today)) && (!confirmDeparture || (departure && departure <= today && arrivalConfirmed && departure >= (confirmArrival ? arrival : item.currentStay.arrival.localDate)));
  async function save() {
    if (locked.current || stale) return;
    if (!pending.current) {
      if (!valid) { setError("invalid"); return; }
      pending.current = { requestId: crypto.randomUUID(), expectedVersion: item.documentVersion, guests: guests.map(row => ({ ...row })), correctionReason: reason.trim(),
        ...(item.canConfirmDates && confirmArrival ? { arrival: { localDate: arrival, basis: "CONFIRMED" } } : {}), ...(item.canConfirmDates && confirmDeparture ? { departure: { localDate: departure, basis: "CONFIRMED" } } : {}) };
    }
    locked.current = true; setBusy(true); onBusy(true); setError(null);
    const controller = new AbortController(); active.current = controller;
    let unresolved = false;
    try {
      const value = await api.revise(scope, item.id, pending.current, controller.signal);
      if (controller.signal.aborted) return; checkContext(value, scope);
      if (value.item.id !== item.id) throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
      pending.current = null; setUncertain(false); onSaved(value.item);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (isRegisterAccessError(failure)) { pending.current = null; onDenied(failure); }
      else if (failure instanceof HotelGuestRegisterApiError && failure.status >= 400 && failure.status < 500) {
        pending.current = null; setUncertain(false); setStale(failure.status === 409); setError(failure.status === 409 ? "conflict" : "invalid");
      } else { unresolved = true; setUncertain(true); setError("uncertain"); }
    } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(false); onBusy(unresolved); } }
  }
  return <form className="pg-register-editor" aria-label={text.editTitle} onSubmit={event => { event.preventDefault(); void save(); }}>
    <h3>{text.editTitle}</h3><p><strong>{text.count}: {item.currentStay.occupantCount}</strong></p><p className="pg-owner-muted">{text.countHelp}</p>
    {guests.map((guest, index) => <fieldset className="pg-register-person" key={index} disabled={disabled}><legend>{text.person} {index + 1}</legend>
      <label className="pg-register-field">{text.fullName} {index + 1}<input aria-label={`${text.fullName} ${index + 1}`} required maxLength={200} value={guest.fullName} onChange={event => setGuests(rows => rows.map((row, i) => i === index ? { ...row, fullName: event.target.value } : row))} /></label>
      <label className="pg-register-field">{text.address} {index + 1}<textarea aria-label={`${text.address} ${index + 1}`} required rows={3} maxLength={1000} value={guest.residentialAddress} onChange={event => setGuests(rows => rows.map((row, i) => i === index ? { ...row, residentialAddress: event.target.value } : row))} /></label>
      <p className="pg-owner-muted">{text.addressHelp}</p><button type="button" className="pg-owner-button" disabled={disabled || guests.length <= 1} onClick={() => setGuests(rows => rows.filter((_, i) => i !== index))}>{text.remove} {index + 1}</button>
    </fieldset>)}
    <button type="button" className="pg-owner-button" disabled={disabled || guests.length >= 50} onClick={() => setGuests(rows => [...rows, { fullName: "", residentialAddress: "" }])}>{text.add}</button>
    {item.canConfirmDates ? <div className="pg-register-person"><p className="pg-owner-muted">{text.actualHelp}</p>
      <label className="pg-register-check"><input type="checkbox" disabled={disabled} checked={confirmArrival} onChange={event => { setConfirmArrival(event.target.checked); if (!event.target.checked && item.currentStay.arrival.basis !== "CONFIRMED") setConfirmDeparture(false); }} />{text.confirmArrival}</label>
      {confirmArrival && <label className="pg-register-field">{text.arrivalConfirmed}<input type="date" required max={today} disabled={disabled} value={arrival} onChange={event => setArrival(event.target.value)} /></label>}
      <label className="pg-register-check"><input type="checkbox" disabled={disabled || !arrivalConfirmed} checked={confirmDeparture} onChange={event => setConfirmDeparture(event.target.checked)} />{text.confirmDeparture}</label>
      {!arrivalConfirmed && <p className="pg-owner-muted">{text.confirmArrivalFirst}</p>}
      {confirmDeparture && <label className="pg-register-field">{text.departureConfirmed}<input type="date" required min={confirmArrival ? arrival : item.currentStay.arrival.localDate} max={today} disabled={disabled} value={departure} onChange={event => setDeparture(event.target.value)} /></label>}
    </div> : <p className="pg-owner-muted">{text.datesLocked}</p>}
    <label className="pg-register-field">{text.reason}<textarea aria-label={text.reason} required rows={2} maxLength={500} value={reason} disabled={disabled} onChange={event => setReason(event.target.value)} /></label>
    {error && <p className="pg-owner-error" role="alert">{text[error]}</p>}
    <div className="pg-owner-actions"><button type="submit" className="pg-owner-button" disabled={busy || stale || (!uncertain && !valid)}>{busy ? text.saving : uncertain ? text.retry : text.save}</button>
      {stale ? <button type="button" className="pg-owner-button" onClick={onReload}>{text.reload}</button> : <button type="button" className="pg-owner-button" disabled={busy || uncertain} onClick={onCancel}>{text.cancel}</button>}</div>
  </form>;
}

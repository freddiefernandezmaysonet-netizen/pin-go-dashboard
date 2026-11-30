import { useCallback, useEffect, useRef, useState } from "react";
import {
  createAdminHotelSetupsApi, HotelSetupApiError,
  type AdminHotelSetupsApi, type CreateHotelSetup, type HotelSetupCategory,
  type HotelSetupItem, type HotelSetupOrganization, type HotelSetupProfile,
  type HotelSetupRoom, type HotelSetupStructure, type HotelSetupSummary,
} from "../../api/adminHotelSetups";
import "./AdminHotelSetupsPage.css";
import HotelOwnerAccessPanel from "./HotelOwnerAccessPanel";
import HotelCommercialOfferPanel from "./HotelCommercialOfferPanel";
import { hotelCommercialApi, type HotelCommercialApi } from "../../api/hotelCommercial";
import HotelGuestRegisterAdminPanel from "./HotelGuestRegisterAdminPanel";
import type { HotelGuestRegisterApi } from "../../api/hotelGuestRegister";

const copy = {
  es: {
    title: "Implementación de hoteles", intro: "Prepara cada hotel, sus categorías y sus habitaciones desde Pin&Go.",
    internal: "Pin&Go · Administración", language: "Idioma / Language", newHotel: "Preparar hotel", list: "Hoteles en preparación",
    refresh: "Actualizar lista", next: "Siguiente página", first: "Primera página", loading: "Cargando…", empty: "Todavía no hay hoteles en preparación.",
    choose: "Selecciona un hotel para continuar", chooseHelp: "También puedes iniciar la configuración de un nuevo alojamiento.",
    preparing: "En preparación", pending: "Pendiente de conexiones", categories: "Categorías", rooms: "Habitaciones físicas",
    edit: "Configuración del hotel", create: "Nuevo hotel", organization: "Cuenta del cliente", newOrganization: "Crear una cuenta en preparación",
    existingOrganization: "Usar una cuenta existente", organizationName: "Nombre de la cuenta", organizationSearch: "Buscar cuenta por nombre",
    search: "Buscar", noOrganizations: "No encontramos cuentas con ese nombre.", selectedOrganization: "Cuenta seleccionada",
    ownerNotice: "La cuenta se prepara para el cliente. Podrás crear su invitación al completar la estructura; la operación se activará después de las conexiones y las pruebas.",
    profile: "Datos del establecimiento", name: "Nombre del hotel", address1: "Dirección", city: "Ciudad", region: "Estado o región",
    country: "País", postalCode: "Código postal", timezone: "Zona horaria", checkInTime: "Hora de entrada", checkOutTime: "Hora de salida",
    ownerName: "Nombre del propietario", ownerEmail: "Correo del propietario", contactHelp: "Contacto para coordinar la implementación.",
    optional: "Opcional", categoryHelp: "Agrupa habitaciones con la misma capacidad. Después asigna cada habitación a su categoría.",
    addCategory: "Añadir categoría", categoryName: "Nombre de la categoría", capacity: "Capacidad máxima", removeCategory: "Eliminar categoría",
    categoryInUse: "Reasigna o elimina sus habitaciones antes de quitar esta categoría.", noCategories: "Añade una categoría para empezar a organizar las habitaciones.",
    roomHelp: "Cada número identifica una habitación real dentro de este hotel.", addRoom: "Añadir habitación", label: "Número o nombre",
    floor: "Piso", category: "Categoría", removeRoom: "Eliminar habitación", noRooms: "Aún no hay habitaciones definidas.",
    bulk: "Añadir varias habitaciones", prefix: "Prefijo", start: "Primer número", count: "Cantidad", bulkAdd: "Añadir al borrador",
    bulkHelp: "Revisa la numeración antes de guardar. Puedes editar cada habitación después.", bulkInvalid: "Revisa la cantidad, la numeración y la categoría. El límite es de 500 habitaciones por hotel.",
    duplicate: "Ya existe una habitación con esa numeración. Ajusta el rango antes de añadirlo.",
    save: "Guardar preparación", saving: "Guardando…", saved: "Preparación guardada.", submit: "Completar estructura", submitting: "Revisando estructura…",
    submitted: "Estructura completa. El hotel queda pendiente de conexiones.", submitHelp: "Al completar la estructura, el siguiente paso será conectar y validar la operación del hotel.",
    draftNotice: "Esta preparación conserva los datos del hotel. La operación con reservas, accesos y canales se habilitará después de validar sus conexiones.",
    pendingNotice: "La estructura está completa. Quedan pendientes las conexiones, las pruebas y la aprobación para activar el hotel.",
    resetNotice: "Guardar cambios devuelve el hotel a preparación para revisar nuevamente su estructura.",
    structureReview: "Datos pendientes para completar la estructura", unsaved: "Hay cambios sin guardar.", discard: "Descartar cambios y continuar", keep: "Seguir editando",
    discardPrompt: "Tienes cambios sin guardar. ¿Quieres descartarlos para cambiar de hotel?", reload: "Descartar cambios y recargar", reloadClean: "Recargar hotel",
    error: "No se pudo completar la solicitud. Intenta nuevamente.", forbidden: "Tu sesión no tiene acceso. Inicia sesión como administrador de plataforma.",
    missing: "No encontramos este hotel. Actualiza la lista.", conflict: "La preparación cambió desde que la abriste. Tus cambios se conservan; recarga el hotel antes de volver a guardar.",
    invalid: "Revisa los campos indicados antes de guardar nuevamente.", incomplete: "Completa los datos pendientes y guarda la preparación antes de continuar.",
    ambiguous: "No pudimos confirmar si el hotel se guardó. Reintenta la misma solicitud para recuperar el resultado sin crear otra cuenta.",
    retry: "Reintentar el mismo guardado", requestConflict: "Esta solicitud ya se utilizó con otros datos. Actualiza la lista y revisa el hotel guardado.",
    moreResults: "Se muestran hasta 20 cuentas. Escribe un nombre más específico si no encuentras la que buscas.",
    history: "Historial de preparación", createdEvent: "Preparación creada", updatedEvent: "Preparación actualizada", submittedEvent: "Estructura completada",
    invitationCreatedEvent: "Invitación del propietario creada", invitationRevokedEvent: "Invitación del propietario revocada",
    historyLimit: "Se muestran los últimos 50 cambios.", categoryRoomsRequired: "Añade al menos una habitación a esta categoría.",
    payloadTooLarge: "El borrador supera el tamaño permitido. Reduce la cantidad de datos y vuelve a guardarlo.",
    room: "Habitación", invalidValue: "Introduce un valor válido.", duplicateValue: "Este nombre o número está repetido.", requiredValue: "Completa este dato.",
    categoryMissing: "Selecciona una categoría de este hotel.", timezoneInvalid: "Usa una zona horaria válida, por ejemplo America/Puerto_Rico.",
  },
  en: {
    title: "Hotel setup", intro: "Prepare each hotel, its categories and its rooms from Pin&Go.",
    internal: "Pin&Go · Administration", language: "Idioma / Language", newHotel: "Prepare hotel", list: "Hotels in preparation",
    refresh: "Refresh list", next: "Next page", first: "First page", loading: "Loading…", empty: "There are no hotels in preparation yet.",
    choose: "Select a hotel to continue", chooseHelp: "You can also start setting up a new accommodation.",
    preparing: "In preparation", pending: "Pending connections", categories: "Categories", rooms: "Physical rooms",
    edit: "Hotel configuration", create: "New hotel", organization: "Customer account", newOrganization: "Create an account in preparation",
    existingOrganization: "Use an existing account", organizationName: "Account name", organizationSearch: "Search accounts by name",
    search: "Search", noOrganizations: "No accounts match that name.", selectedOrganization: "Selected account",
    ownerNotice: "The account is prepared for the customer. You can create the owner invitation after completing the structure; operations will be activated after connections and testing.",
    profile: "Establishment details", name: "Hotel name", address1: "Address", city: "City", region: "State or region",
    country: "Country", postalCode: "Postal code", timezone: "Timezone", checkInTime: "Check-in time", checkOutTime: "Checkout time",
    ownerName: "Owner name", ownerEmail: "Owner email", contactHelp: "Contact for coordinating the implementation.",
    optional: "Optional", categoryHelp: "Group rooms with the same capacity. Then assign each physical room to a category.",
    addCategory: "Add category", categoryName: "Category name", capacity: "Maximum occupancy", removeCategory: "Remove category",
    categoryInUse: "Reassign or remove its rooms before removing this category.", noCategories: "Add a category to start organizing the rooms.",
    roomHelp: "Each number identifies one physical room within this hotel.", addRoom: "Add room", label: "Number or name",
    floor: "Floor", category: "Category", removeRoom: "Remove room", noRooms: "No rooms have been defined yet.",
    bulk: "Add multiple rooms", prefix: "Prefix", start: "First number", count: "Quantity", bulkAdd: "Add to draft",
    bulkHelp: "Review the numbering before saving. You can edit each room afterwards.", bulkInvalid: "Review the quantity, numbering and category. Each hotel supports up to 500 rooms.",
    duplicate: "A room with this number already exists. Adjust the range before adding it.",
    save: "Save preparation", saving: "Saving…", saved: "Preparation saved.", submit: "Complete structure", submitting: "Checking structure…",
    submitted: "Structure complete. The hotel is pending connections.", submitHelp: "After completing the structure, the next step is connecting and validating hotel operations.",
    draftNotice: "This preparation retains the hotel details. Reservations, access and channels will be enabled after its connections have been validated.",
    pendingNotice: "The structure is complete. Connections, testing and approval are still required before activating the hotel.",
    resetNotice: "Saving changes returns the hotel to preparation so its structure can be reviewed again.",
    structureReview: "Details needed to complete the structure", unsaved: "There are unsaved changes.", discard: "Discard changes and continue", keep: "Keep editing",
    discardPrompt: "You have unsaved changes. Discard them to switch hotels?", reload: "Discard changes and reload", reloadClean: "Reload hotel",
    error: "The request could not be completed. Please try again.", forbidden: "Your session cannot access this page. Sign in as a platform administrator.",
    missing: "This hotel could not be found. Refresh the list.", conflict: "The preparation changed since you opened it. Your edits are retained; reload the hotel before saving again.",
    invalid: "Review the indicated fields before saving again.", incomplete: "Complete the missing details and save the preparation before continuing.",
    ambiguous: "We could not confirm whether the hotel was saved. Retry the same request to recover the result without creating another account.",
    retry: "Retry the same save", requestConflict: "This request was already used with different details. Refresh the list and review the saved hotel.",
    moreResults: "Up to 20 accounts are shown. Use a more specific name if you cannot find the account.",
    history: "Preparation history", createdEvent: "Preparation created", updatedEvent: "Preparation updated", submittedEvent: "Structure completed",
    invitationCreatedEvent: "Owner invitation created", invitationRevokedEvent: "Owner invitation revoked",
    historyLimit: "Showing the latest 50 changes.", categoryRoomsRequired: "Add at least one room to this category.",
    payloadTooLarge: "The draft exceeds the permitted size. Reduce its size and save again.",
    room: "Room", invalidValue: "Enter a valid value.", duplicateValue: "This name or number is duplicated.", requiredValue: "Complete this detail.",
    categoryMissing: "Select a category belonging to this hotel.", timezoneInvalid: "Use a valid timezone, for example America/Puerto_Rico.",
  },
};
type Language = keyof typeof copy;
type Text = typeof copy[Language];
const defaultApi = createAdminHotelSetupsApi(import.meta.env.DEV
  ? String(import.meta.env.VITE_API_BASE || "http://localhost:3000") : "/backend");
const emptyStructure = (): HotelSetupStructure => ({ profile: { name: "" }, categories: [], rooms: [] });
const normalizeLabel = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

function errorText(error: unknown, text: Text) {
  if (!(error instanceof HotelSetupApiError)) return text.error;
  if ([401, 403].includes(error.status)) return text.forbidden;
  if (error.status === 404) return text.missing;
  if (error.code === "HOTEL_SETUP_VERSION_CONFLICT") return text.conflict;
  if (error.code === "HOTEL_SETUP_REQUEST_CONFLICT") return text.requestConflict;
  if (error.code === "HOTEL_SETUP_STRUCTURE_INCOMPLETE") return text.incomplete;
  if (error.status === 413) return text.payloadTooLarge;
  if (error.status === 400) return text.invalid;
  return text.error;
}
function statusText(item: { status: HotelSetupItem["status"] }, text: Text) {
  return item.status === "PENDING_CONNECTIONS" ? text.pending : text.preparing;
}
function issueLabel(field: string, text: Text) {
  const name = field.replace(/^profile\./, "");
  if (name in text && ["name", "address1", "city", "region", "country", "postalCode", "timezone", "checkInTime", "checkOutTime", "ownerName", "ownerEmail"].includes(name)) {
    return text[name as keyof Text];
  }
  const category = field.match(/^categories\[(\d+)\](?:\.(name|capacity))?/);
  if (category) return `${text.category} ${Number(category[1]) + 1}${category[2] ? ` · ${category[2] === "capacity" ? text.capacity : text.categoryName}` : ""}`;
  const room = field.match(/^rooms\[(\d+)\](?:\.(label|floor|categoryKey))?/);
  if (room) return `${text.room} ${Number(room[1]) + 1}${room[2] ? ` · ${room[2] === "categoryKey" ? text.category : text[room[2] as "label" | "floor"]}` : ""}`;
  if (field.startsWith("organization")) return text.organization;
  return field.startsWith("categories") ? text.categories : field.startsWith("rooms") ? text.rooms : text.profile;
}
function issueAdvice(field: string, code: string, text: Text) {
  if (field === "profile.timezone" && code === "INVALID_VALUE") return text.timezoneInvalid;
  if (code === "DUPLICATE") return text.duplicateValue;
  if (code === "REQUIRED") return text.requiredValue;
  if (code === "ROOMS_REQUIRED") return text.categoryRoomsRequired;
  if (code === "CATEGORY_NOT_FOUND") return text.categoryMissing;
  return text.invalidValue;
}

export default function AdminHotelSetupsPage() {
  const [language, setLanguage] = useState<Language>(() =>
    new URLSearchParams(window.location.search).get("lang") === "en" ? "en" : "es");
  return <div className="pg-hotel">
    <header className="pg-hotel-heading"><div><div className="pg-hotel-eyebrow">{copy[language].internal}</div>
      <h1>{copy[language].title}</h1><p>{copy[language].intro}</p></div>
      <div className="pg-hotel-field"><label htmlFor="hotel-setup-language">{copy[language].language}</label>
      <select id="hotel-setup-language" value={language} onChange={event => setLanguage(event.target.value as Language)}>
        <option value="es">Español</option><option value="en">English</option>
      </select></div>
    </header>
    <HotelSetupsWorkspace api={defaultApi} language={language} />
  </div>;
}

export function HotelSetupsWorkspace({ api, commercialApi = hotelCommercialApi, registerApi, language = "es" }: { api: AdminHotelSetupsApi; commercialApi?: HotelCommercialApi; registerApi?: HotelGuestRegisterApi; language?: Language }) {
  const text = copy[language];
  const [data, setData] = useState<{ items: HotelSetupSummary[]; nextCursor: string | null } | null>(null);
  const [cursor, setCursor] = useState<string | null>(null), [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null);
  const [selected, setSelected] = useState<string | null>(null), [pendingSelection, setPendingSelection] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"saved" | "submitted" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api.list(cursor, controller.signal).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, cursor, reload]);
  const saved = useCallback((item: HotelSetupItem, message?: "saved" | "submitted" | null) => {
    setDirty(false); setBusy(false); setSelected(item.id); setError(null); setLoading(true); setReload(value => value + 1);
    setNotice(message === undefined ? (item.status === "PENDING_CONNECTIONS" ? "submitted" : "saved") : message);
  }, []);
  const markDirty = useCallback((value: boolean) => {
    setDirty(value);
    if (value) setNotice(null);
  }, []);
  function choose(id: string) {
    if (busy || id === selected) return;
    if (dirty) { setPendingSelection(id); return; }
    setSelected(id); setPendingSelection(null); setNotice(null);
  }
  function page(next: string | null) { setCursor(next); setError(null); setData(null); setLoading(true); }
  return <div className="pg-hotel">
    <div className="pg-hotel-actions"><button className="pg-hotel-button pg-hotel-primary" disabled={busy} onClick={() => choose(`new:${crypto.randomUUID()}`)}>{text.newHotel}</button>
      <button className="pg-hotel-button" disabled={loading} onClick={() => { setError(null); setLoading(true); setReload(value => value + 1); }}>{text.refresh}</button>
    </div>
    {pendingSelection && <div role="alert" className="pg-hotel-message"><p>{text.discardPrompt}</p><div className="pg-hotel-actions">
      <button className="pg-hotel-button" onClick={() => { setSelected(pendingSelection); setPendingSelection(null); setDirty(false); setNotice(null); }}>{text.discard}</button>
      <button className="pg-hotel-button" onClick={() => setPendingSelection(null)}>{text.keep}</button>
    </div></div>}
    {error ? <p role="alert" className="pg-hotel-message pg-hotel-error">{errorText(error, text)}</p> : null}
    {notice && <p role="status" className="pg-hotel-message pg-hotel-success">{text[notice]}</p>}
    <div className="pg-hotel-workspace"><aside className="pg-hotel-panel" aria-label={text.list}>
      <h2>{text.list}</h2>{loading && <p role="status">{text.loading}</p>}
      {!loading && data?.items.length === 0 && <p className="pg-hotel-muted">{text.empty}</p>}
      <div className="pg-hotel-list">{data?.items.map(item => <button key={item.id} className="pg-hotel-list-item" disabled={busy} aria-pressed={selected === item.id} onClick={() => choose(item.id)}>
        <span className={`pg-hotel-badge${item.status === "PENDING_CONNECTIONS" ? " pg-hotel-badge-ready" : ""}`}>{statusText(item, text)}</span>
        <strong>{item.name}</strong><span className="pg-hotel-muted">{item.organization.name}</span>
        <span className="pg-hotel-muted">{text.categories}: {item.categoryCount} · {text.rooms}: {item.roomCount}</span>
      </button>)}</div>
      <div className="pg-hotel-actions">{cursor && <button className="pg-hotel-button" disabled={loading} onClick={() => page(null)}>{text.first}</button>}
        {data?.nextCursor && <button className="pg-hotel-button" disabled={loading} onClick={() => page(data.nextCursor)}>{text.next}</button>}</div>
    </aside>
      {selected ? <HotelSetupEditor key={selected} id={selected.startsWith("new:") ? null : selected} api={api} commercialApi={commercialApi} registerApi={registerApi} language={language}
        onDirty={markDirty} onBusy={setBusy} onSaved={saved} /> : <section className="pg-hotel-panel pg-hotel-empty"><h2>{text.choose}</h2><p>{text.chooseHelp}</p></section>}
    </div>
  </div>;
}

function HotelSetupEditor({ id, api, commercialApi, registerApi, language, onDirty, onBusy, onSaved }: {
  id: string | null; api: AdminHotelSetupsApi; commercialApi: HotelCommercialApi; registerApi?: HotelGuestRegisterApi; language: Language;
  onDirty: (value: boolean) => void; onBusy: (value: boolean) => void; onSaved: (item: HotelSetupItem, message?: "saved" | "submitted" | null) => void;
}) {
  const text = copy[language];
  const [item, setItem] = useState<HotelSetupItem | null>(null), [structure, setStructure] = useState<HotelSetupStructure>(emptyStructure);
  const [loading, setLoading] = useState(Boolean(id)), [reload, setReload] = useState(0);
  const [dirty, setDirty] = useState(false), [operation, setOperation] = useState<"save" | "submit" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [stale, setStale] = useState(false), [ambiguousCreate, setAmbiguousCreate] = useState(false);
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [commercialDirty, setCommercialDirty] = useState(false), [commercialBusy, setCommercialBusy] = useState(false);
  const [registerDirty, setRegisterDirty] = useState(false), [registerBusy, setRegisterBusy] = useState(false);
  const [organizationMode, setOrganizationMode] = useState<"new" | "existing">("new");
  const [organizationName, setOrganizationName] = useState(""), [selectedOrganization, setSelectedOrganization] = useState<HotelSetupOrganization | null>(null);
  const pendingCreate = useRef<CreateHotelSetup | null>(null), mutation = useRef<AbortController | null>(null), locked = useRef(false);
  useEffect(() => () => mutation.current?.abort(), []);
  useEffect(() => { onDirty(dirty || commercialDirty || registerDirty); }, [dirty, commercialDirty, registerDirty, onDirty]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api.read(id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setItem(result); setStructure({ profile: result.profile, categories: result.categories, rooms: result.rooms });
      setStale(false); setDirty(false);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, id, reload]);
  const denied = error instanceof HotelSetupApiError && [401, 403].includes(error.status);
  const disabled = Boolean(operation || ownerBusy || commercialBusy || commercialDirty || registerBusy || registerDirty || ambiguousCreate || denied);
  function changed() { setDirty(true); }
  function update(value: HotelSetupStructure) { setStructure(value); changed(); }
  function profile(field: keyof HotelSetupProfile, value: string) {
    update({ ...structure, profile: { ...structure.profile, [field]: value } });
  }
  async function execute(kind: "save" | "submit") {
    if (locked.current || ownerBusy || commercialBusy || commercialDirty || registerBusy || registerDirty || loading || stale || denied) return;
    if (kind === "save" && item && !dirty) return;
    if (kind === "submit" && (!item || dirty || item.validationIssues.length)) return;
    locked.current = true; onBusy(true); setOperation(kind); setError(null);
    const controller = new AbortController(); mutation.current = controller;
    try {
      let result: HotelSetupItem;
      if (kind === "submit" && item) result = await api.submit(item.id, item.version, controller.signal);
      else if (item) result = await api.update(item.id, { version: item.version, ...structure }, controller.signal);
      else {
        if (!pendingCreate.current) pendingCreate.current = {
          clientRequestId: crypto.randomUUID(),
          organization: organizationMode === "new" ? { name: organizationName.trim() } : { id: selectedOrganization!.id },
          ...structure,
        };
        result = await api.create(pendingCreate.current, controller.signal);
      }
      if (controller.signal.aborted) return;
      pendingCreate.current = null; setAmbiguousCreate(false); setItem(result);
      setStructure({ profile: result.profile, categories: result.categories, rooms: result.rooms });
      setDirty(false);
      onBusy(false); onSaved(result);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason);
      if (reason instanceof HotelSetupApiError && ["HOTEL_SETUP_VERSION_CONFLICT", "HOTEL_SETUP_REQUEST_CONFLICT"].includes(reason.code)) setStale(true);
      if (!item && pendingCreate.current) {
        const knownFailure = reason instanceof HotelSetupApiError && reason.status >= 400 && reason.status < 500;
        if (knownFailure) {
          if (reason.code !== "HOTEL_SETUP_REQUEST_CONFLICT") pendingCreate.current = null;
        } else setAmbiguousCreate(true);
      }
    } finally {
      locked.current = false;
      if (!controller.signal.aborted) { setOperation(null); onBusy(false); }
    }
  }
  const canSave = structure.profile.name.trim().length >= 2 && (item ||
    (organizationMode === "new" ? organizationName.trim().length >= 2 : selectedOrganization));
  if (loading) return <section className="pg-hotel-panel"><p role="status">{text.loading}</p></section>;
  if (id && !item) return <section className="pg-hotel-panel"><p role="alert" className="pg-hotel-message pg-hotel-error">{errorText(error, text)}</p>
    <button className="pg-hotel-button" onClick={() => { setLoading(true); setError(null); setReload(value => value + 1); }}>{text.reloadClean}</button></section>;
  return <div className="pg-hotel-editor"><form className="pg-hotel-panel" aria-label={item ? text.edit : text.create} onSubmit={event => { event.preventDefault(); if (canSave) void execute("save"); }}>
    <div className="pg-hotel-section-heading"><div><h2>{item ? item.profile.name : text.create}</h2>
      {item && <p className="pg-hotel-description">{item.organization.name}</p>}</div>
      <span className={`pg-hotel-badge${item?.status === "PENDING_CONNECTIONS" ? " pg-hotel-badge-ready" : ""}`}>{item ? statusText(item, text) : text.preparing}</span>
    </div>
    <p className="pg-hotel-note">{item?.status === "PENDING_CONNECTIONS" ? text.pendingNotice : text.draftNotice}</p>
    {error ? <div role="alert" className="pg-hotel-message pg-hotel-error"><p>{ambiguousCreate ? text.ambiguous : errorText(error, text)}</p>
      {error instanceof HotelSetupApiError && error.issues.length > 0 && <ul className="pg-hotel-validation">{error.issues.map((issue, index) =>
        <li key={`${issue.field}-${index}`}><strong>{issueLabel(issue.field, text)}:</strong> {issueAdvice(issue.field, issue.code, text)}</li>)}</ul>}
    </div> : null}
    {!item && <section className="pg-hotel-section" aria-label={text.organization}>
      <fieldset className="pg-hotel-choice" disabled={disabled}><legend>{text.organization}</legend>
        <label><input type="radio" name="organization-mode" checked={organizationMode === "new"} onChange={() => { setOrganizationMode("new"); changed(); }} />{text.newOrganization}</label>
        <label><input type="radio" name="organization-mode" checked={organizationMode === "existing"} onChange={() => { setOrganizationMode("existing"); changed(); }} />{text.existingOrganization}</label>
      </fieldset>
      {organizationMode === "new" ? <label className="pg-hotel-field">{text.organizationName}<input value={organizationName} minLength={2} maxLength={120} required disabled={disabled}
        onChange={event => { setOrganizationName(event.target.value); changed(); }} /></label> :
        <OrganizationSearch api={api} language={language} disabled={disabled} selected={selectedOrganization}
          onSelect={value => { setSelectedOrganization(value); changed(); }} />}
      <p className="pg-hotel-muted">{text.ownerNotice}</p>
    </section>}
    <section className="pg-hotel-section" aria-label={text.profile}><h3>{text.profile}</h3>
      <div className="pg-hotel-form-grid">
        <label className="pg-hotel-field pg-hotel-full">{text.name}<input value={structure.profile.name} required minLength={2} maxLength={120} disabled={disabled} onChange={event => profile("name", event.target.value)} /></label>
        <label className="pg-hotel-field pg-hotel-full">{text.address1}<input value={structure.profile.address1 ?? ""} maxLength={255} disabled={disabled} onChange={event => profile("address1", event.target.value)} /></label>
        {(["city", "region", "country", "postalCode"] as const).map(field => <label key={field} className="pg-hotel-field">{text[field]}{["region", "postalCode"].includes(field) ? ` · ${text.optional}` : ""}
          <input value={structure.profile[field] ?? ""} maxLength={field === "postalCode" ? 32 : 100} disabled={disabled} onChange={event => profile(field, event.target.value)} /></label>)}
        <label className="pg-hotel-field pg-hotel-full">{text.timezone}<input value={structure.profile.timezone ?? ""} maxLength={100} placeholder="America/Puerto_Rico" disabled={disabled} onChange={event => profile("timezone", event.target.value)} /></label>
        {(["checkInTime", "checkOutTime"] as const).map(field => <label key={field} className="pg-hotel-field">{text[field]}<input type="time" value={structure.profile[field] ?? ""} disabled={disabled} onChange={event => profile(field, event.target.value)} /></label>)}
        <label className="pg-hotel-field">{text.ownerName}<input value={structure.profile.ownerName ?? ""} minLength={2} maxLength={120} disabled={disabled} onChange={event => profile("ownerName", event.target.value)} /></label>
        <label className="pg-hotel-field">{text.ownerEmail}<input type="email" value={structure.profile.ownerEmail ?? ""} maxLength={320} disabled={disabled} onChange={event => profile("ownerEmail", event.target.value)} /></label>
      </div><p className="pg-hotel-muted">{text.contactHelp}</p>
    </section>
    <RoomStructureEditor structure={structure} language={language} disabled={disabled} onChange={update} />
    <footer className="pg-hotel-footer">
      {dirty && <p className="pg-hotel-muted">{text.unsaved}</p>}
      {item?.status === "PENDING_CONNECTIONS" && dirty && <p className="pg-hotel-note">{text.resetNotice}</p>}
      {!dirty && item && item.validationIssues.length > 0 && <div className="pg-hotel-message"><strong>{text.structureReview}</strong>
        <ul className="pg-hotel-validation">{[...new Set(item.validationIssues.map(issue => {
          const categoryIndex = Number(issue.field.match(/^categories\[(\d+)\]/)?.[1]);
          return issue.code === "ROOMS_REQUIRED" && Number.isInteger(categoryIndex)
            ? `${structure.categories[categoryIndex]?.name || text.category}: ${text.categoryRoomsRequired}`
            : issueLabel(issue.field, text);
        }))].map(label => <li key={label}>{label}</li>)}</ul>
      </div>}
      <div className="pg-hotel-actions"><button className="pg-hotel-button pg-hotel-primary" type="submit" disabled={Boolean(operation || ownerBusy || commercialBusy || commercialDirty || registerBusy || registerDirty || stale || denied || !canSave || (item && !dirty))}>
        {operation === "save" ? text.saving : ambiguousCreate ? text.retry : text.save}</button>
        {item?.status === "PREPARING" && <button className="pg-hotel-button" type="button" disabled={Boolean(operation || ownerBusy || commercialBusy || commercialDirty || registerBusy || registerDirty || dirty || stale || denied || item.validationIssues.length)} onClick={() => void execute("submit")}>
          {operation === "submit" ? text.submitting : text.submit}</button>}
        {item && <button className="pg-hotel-button" type="button" disabled={Boolean(operation || ownerBusy || commercialBusy || commercialDirty || registerBusy || registerDirty)} onClick={() => { setLoading(true); setError(null); setReload(value => value + 1); }}>{dirty ? text.reload : text.reloadClean}</button>}
      </div>
      {item?.status === "PREPARING" && <p className="pg-hotel-muted">{text.submitHelp}</p>}
    </footer>
    {commercialDirty && <p className="pg-hotel-note">{language === "es" ? "Guarda o descarta los cambios comerciales antes de editar la estructura o el acceso del propietario." : "Save or discard commercial changes before editing the structure or owner access."}</p>}
    {item && <HotelOwnerAccessPanel item={item} api={api} language={language} disabled={dirty || commercialDirty || commercialBusy || Boolean(operation) || stale || denied}
      onBusy={value => { setOwnerBusy(value); onBusy(value); }} onChanged={result => {
        setItem(result); setStructure({ profile: result.profile, categories: result.categories, rooms: result.rooms });
        setStale(false); setDirty(false); onSaved(result, null);
      }} />}
    {item && item.activity?.length > 0 && <section className="pg-hotel-section" aria-label={text.history}><h3>{text.history}</h3>
      {item.activity.length === 50 && <p className="pg-hotel-muted">{text.historyLimit}</p>}
      <ol className="pg-hotel-history">{item.activity.map(entry => <li key={entry.version}>
        <strong>{entry.action === "CREATED" ? text.createdEvent : entry.action === "STRUCTURE_SUBMITTED" ? text.submittedEvent :
          entry.action === "OWNER_INVITATION_CREATED" ? text.invitationCreatedEvent : entry.action === "OWNER_INVITATION_REVOKED" ? text.invitationRevokedEvent : text.updatedEvent}</strong>
        <p className="pg-hotel-muted">{entry.actorName}</p><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(language === "es" ? "es-PR" : "en-US", { timeZone: item.profile.timezone || "UTC" })}</time>
      </li>)}</ol>
    </section>}
  </form>
    {item && <HotelCommercialOfferPanel key={item.id} hotelId={item.id} api={commercialApi} language={language} disabled={dirty || Boolean(operation) || ownerBusy || registerBusy || registerDirty || stale || denied}
      onDirty={setCommercialDirty} onBusy={value => { setCommercialBusy(value); onBusy(value); }} />}
    {item && <HotelGuestRegisterAdminPanel item={item} api={registerApi} language={language}
      disabled={dirty || Boolean(operation) || ownerBusy || commercialBusy || commercialDirty || stale || denied}
      onDirty={setRegisterDirty} onBusy={value => { setRegisterBusy(value); onBusy(value); }}
      onReloadHotel={() => { setRegisterDirty(false); setLoading(true); setError(null); setReload(value => value + 1); }} />}
  </div>;
}

function OrganizationSearch({ api, language, disabled, selected, onSelect }: {
  api: AdminHotelSetupsApi; language: Language; disabled: boolean; selected: HotelSetupOrganization | null; onSelect: (value: HotelSetupOrganization) => void;
}) {
  const text = copy[language];
  const [query, setQuery] = useState(""), [items, setItems] = useState<HotelSetupOrganization[] | null>(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState<unknown>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function search() {
    if (disabled || query.trim().length < 2) return;
    active.current?.abort(); const controller = new AbortController(); active.current = controller;
    setLoading(true); setError(null); setItems(null);
    try { const result = await api.organizations(query, controller.signal); if (!controller.signal.aborted) setItems(result); }
    catch (reason) { if (!controller.signal.aborted) setError(reason); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  return <div className="pg-hotel-list"><label className="pg-hotel-field">{text.organizationSearch}<input value={query} minLength={2} maxLength={100} disabled={disabled}
    onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void search(); } }} /></label>
    <button type="button" className="pg-hotel-button" disabled={disabled || loading || query.trim().length < 2} onClick={() => void search()}>{loading ? text.loading : text.search}</button>
    {error ? <p role="alert" className="pg-hotel-message pg-hotel-error">{errorText(error, text)}</p> : null}
    {items?.length === 0 && <p className="pg-hotel-muted">{text.noOrganizations}</p>}
    <div className="pg-hotel-org-results">{items?.map(value => <label key={value.id} className="pg-hotel-org-result"><input type="radio" name="selected-organization" disabled={disabled}
      checked={selected?.id === value.id} onChange={() => onSelect(value)} /><span><strong>{value.name}</strong>{value.slug && <span className="pg-hotel-muted"> · {value.slug}</span>}</span></label>)}</div>
    {selected && <p className="pg-hotel-message">{text.selectedOrganization}: <strong>{selected.name}</strong></p>}
    {items?.length === 20 && <p className="pg-hotel-muted">{text.moreResults}</p>}
  </div>;
}

function RoomStructureEditor({ structure, language, disabled, onChange }: {
  structure: HotelSetupStructure; language: Language; disabled: boolean; onChange: (value: HotelSetupStructure) => void;
}) {
  const text = copy[language];
  const [prefix, setPrefix] = useState(""), [start, setStart] = useState("101"), [count, setCount] = useState("1");
  const [bulkCategory, setBulkCategory] = useState(""), [bulkError, setBulkError] = useState<"bulkInvalid" | "duplicate" | null>(null);
  const chosenCategory = structure.categories.some(category => category.key === bulkCategory) ? bulkCategory : structure.categories[0]?.key ?? "";
  function changeCategory(key: string, values: Partial<HotelSetupCategory>) {
    onChange({ ...structure, categories: structure.categories.map(category => category.key === key ? { ...category, ...values } : category) });
  }
  function changeRoom(key: string, values: Partial<HotelSetupRoom>) {
    onChange({ ...structure, rooms: structure.rooms.map(room => room.key === key ? { ...room, ...values } : room) });
  }
  function addMany() {
    const first = Number(start), quantity = Number(count);
    if (disabled || !chosenCategory || !/^\d{1,8}$/.test(start) || !Number.isInteger(quantity) || quantity < 1 || quantity > 500 || structure.rooms.length + quantity > 500 || first + quantity > 100000000) {
      setBulkError("bulkInvalid"); return;
    }
    const labels = Array.from({ length: quantity }, (_, index) => `${prefix}${String(first + index).padStart(start.length, "0")}`);
    if (labels.some(label => label.length > 40)) { setBulkError("bulkInvalid"); return; }
    const existing = new Set(structure.rooms.map(room => normalizeLabel(room.label)));
    if (labels.some(label => existing.has(normalizeLabel(label)))) { setBulkError("duplicate"); return; }
    setBulkError(null);
    onChange({ ...structure, rooms: [...structure.rooms, ...labels.map(label => ({ key: crypto.randomUUID(), label, categoryKey: chosenCategory, floor: "" }))] });
  }
  return <>
    <section className="pg-hotel-section" aria-label={text.categories}><div className="pg-hotel-section-heading"><div><h3>{text.categories} · {structure.categories.length}</h3><p className="pg-hotel-description">{text.categoryHelp}</p></div>
      <button type="button" className="pg-hotel-button" disabled={disabled || structure.categories.length >= 100} onClick={() => onChange({ ...structure, categories: [...structure.categories, { key: crypto.randomUUID(), name: "", capacity: 2 }] })}>{text.addCategory}</button></div>
      {structure.categories.length === 0 && <p className="pg-hotel-muted">{text.noCategories}</p>}
      {structure.categories.map((category, index) => {
        const used = structure.rooms.some(room => room.categoryKey === category.key);
        return <div className="pg-hotel-category" key={category.key}><div className="pg-hotel-form-grid">
          <label className="pg-hotel-field">{text.categoryName} {index + 1}<input value={category.name} maxLength={120} minLength={1} required disabled={disabled} onChange={event => changeCategory(category.key, { name: event.target.value })} /></label>
          <label className="pg-hotel-field">{text.capacity} {index + 1}<input type="number" min={1} max={50} step={1} required value={category.capacity} disabled={disabled} onChange={event => changeCategory(category.key, { capacity: event.target.value === "" ? 0 : Number(event.target.value) })} /></label>
        </div><div className="pg-hotel-actions"><button type="button" className="pg-hotel-button pg-hotel-danger" disabled={disabled || used} onClick={() => onChange({ ...structure, categories: structure.categories.filter(value => value.key !== category.key) })}>{text.removeCategory} {index + 1}</button>
          {used && <span className="pg-hotel-muted">{text.categoryInUse}</span>}</div></div>;
      })}
    </section>
    <section className="pg-hotel-section" aria-label={text.rooms}><div className="pg-hotel-section-heading"><div><h3>{text.rooms} · {structure.rooms.length}</h3><p className="pg-hotel-description">{text.roomHelp}</p></div>
      <button type="button" className="pg-hotel-button" disabled={disabled || !structure.categories.length || structure.rooms.length >= 500} onClick={() => onChange({ ...structure, rooms: [...structure.rooms, { key: crypto.randomUUID(), label: "", categoryKey: chosenCategory, floor: "" }] })}>{text.addRoom}</button></div>
      {structure.categories.length > 0 && <div className="pg-hotel-bulk"><h3>{text.bulk}</h3>
        <label className="pg-hotel-field">{text.category}<select aria-label={text.category} value={chosenCategory} disabled={disabled} onChange={event => setBulkCategory(event.target.value)}>{structure.categories.map((category, index) => <option key={category.key} value={category.key}>{category.name || `${text.category} ${index + 1}`}</option>)}</select></label>
        <div className="pg-hotel-bulk-grid"><label className="pg-hotel-field">{text.prefix}<input value={prefix} maxLength={30} disabled={disabled} onChange={event => setPrefix(event.target.value)} /></label>
          <label className="pg-hotel-field">{text.start}<input value={start} inputMode="numeric" maxLength={8} disabled={disabled} onChange={event => setStart(event.target.value)} /></label>
          <label className="pg-hotel-field">{text.count}<input type="number" min={1} max={500} value={count} disabled={disabled} onChange={event => setCount(event.target.value)} /></label>
          <button type="button" className="pg-hotel-button" disabled={disabled} onClick={addMany}>{text.bulkAdd}</button></div>
        <p className="pg-hotel-muted">{text.bulkHelp}</p>{bulkError && <p role="alert" className="pg-hotel-message pg-hotel-error">{text[bulkError]}</p>}
      </div>}
      {!structure.rooms.length && <p className="pg-hotel-muted">{text.noRooms}</p>}
      {structure.rooms.map((room, index) => <div className="pg-hotel-category" key={room.key}><div className="pg-hotel-room-row">
        <label className="pg-hotel-field">{text.label} {index + 1}<input value={room.label} required maxLength={40} disabled={disabled} onChange={event => changeRoom(room.key, { label: event.target.value })} /></label>
        <label className="pg-hotel-field">{text.floor} {index + 1} · {text.optional}<input value={room.floor ?? ""} maxLength={40} disabled={disabled} onChange={event => changeRoom(room.key, { floor: event.target.value })} /></label>
        <button type="button" className="pg-hotel-button pg-hotel-danger" disabled={disabled} onClick={() => onChange({ ...structure, rooms: structure.rooms.filter(value => value.key !== room.key) })}>{text.removeRoom} {index + 1}</button>
      </div><label className="pg-hotel-field">{text.category} {index + 1}<select aria-label={`${text.category} ${index + 1}`} value={room.categoryKey} disabled={disabled} onChange={event => changeRoom(room.key, { categoryKey: event.target.value })}>{structure.categories.map((category, categoryIndex) => <option key={category.key} value={category.key}>{category.name || `${text.category} ${categoryIndex + 1}`}</option>)}</select></label></div>)}
    </section>
  </>;
}

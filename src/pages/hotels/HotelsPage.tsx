import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { createHotelsApi, HotelsApiError, type HotelsApi, type HotelSummary, type OwnerHotel } from "../../api/hotels";
import "./HotelsPage.css";
import { useAuth } from "../../auth/AuthProvider";
import HotelBillingPanel from "./HotelBillingPanel";
import type { HotelCommercialApi } from "../../api/hotelCommercial";
import HotelGuestRegisterPanel from "./HotelGuestRegisterPanel";
import type { HotelGuestRegisterApi } from "../../api/hotelGuestRegister";

const copy = {
  es: { title: "Tus hoteles", intro: "Revisa la configuración que Pin&Go está preparando para tu alojamiento.", language: "Idioma / Language",
    preparing: "En preparación", pending: "Pendiente de conexiones", pendingNote: "La estructura está completa. Pin&Go coordinará las conexiones y las pruebas antes de activar la operación.",
    preparationNote: "Pin&Go está preparando los datos y las habitaciones del hotel. Tu cuenta te permite revisar esta configuración.",
    inactive: "Las reservas, los accesos de huéspedes y los canales de venta todavía no están activados para este hotel.",
    refresh: "Actualizar", loading: "Cargando…", empty: "Todavía no hay hoteles disponibles en tu cuenta.", back: "Volver a tus hoteles",
    view: "Ver configuración", category: "Categoría", categories: "Categorías", room: "Habitación", rooms: "Habitaciones", capacity: "Capacidad", floor: "Piso",
    profile: "Datos del hotel", address: "Dirección", city: "Ciudad", country: "País", timezone: "Zona horaria", checkIn: "Entrada", checkOut: "Salida",
    notDefined: "Pendiente de definir", structure: "Habitaciones preparadas", noRooms: "Pin&Go todavía está definiendo las habitaciones.",
    review: "Si algún dato necesita corregirse, comunícalo al equipo de Pin&Go durante la implementación.", next: "Siguiente página", first: "Primera página",
    error: "No pudimos cargar la información. Intenta nuevamente.", forbidden: "Tu cuenta no tiene acceso a este espacio. Inicia sesión como propietario de la organización.",
    missing: "Este hotel no está disponible en tu cuenta.", account: "Cuenta", updated: "Última actualización" },
  en: { title: "Your hotels", intro: "Review the configuration Pin&Go is preparing for your accommodation.", language: "Idioma / Language",
    preparing: "In preparation", pending: "Pending connections", pendingNote: "The structure is complete. Pin&Go will coordinate connections and testing before activating operations.",
    preparationNote: "Pin&Go is preparing the hotel details and rooms. Your account lets you review this configuration.",
    inactive: "Reservations, guest access and sales channels have not been activated for this hotel yet.",
    refresh: "Refresh", loading: "Loading…", empty: "There are no hotels available in your account yet.", back: "Back to your hotels",
    view: "View configuration", category: "Category", categories: "Categories", room: "Room", rooms: "Rooms", capacity: "Occupancy", floor: "Floor",
    profile: "Hotel details", address: "Address", city: "City", country: "Country", timezone: "Timezone", checkIn: "Check-in", checkOut: "Checkout",
    notDefined: "To be defined", structure: "Prepared rooms", noRooms: "Pin&Go is still defining the rooms.",
    review: "If any details need correction, let the Pin&Go team know during implementation.", next: "Next page", first: "First page",
    error: "The information could not be loaded. Please try again.", forbidden: "Your account cannot access this workspace. Sign in as the organization owner.",
    missing: "This hotel is not available in your account.", account: "Account", updated: "Last updated" },
};
type Language = keyof typeof copy;
const api = createHotelsApi(import.meta.env.DEV ? String(import.meta.env.VITE_API_BASE || "http://localhost:3000") : "/backend");
function errorMessage(error: unknown, text: typeof copy[Language]) {
  return error instanceof HotelsApiError && [401, 403].includes(error.status) ? text.forbidden :
    error instanceof HotelsApiError && error.status === 404 ? text.missing : text.error;
}
export default function HotelsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [language, setLanguage] = useState<Language>(() => new URLSearchParams(window.location.search).get("lang") === "en" ? "en" : "es");
  const text = copy[language];
  return <main className="pg-owner-hotels"><header className="pg-owner-heading"><div><h1>{text.title}</h1><p>{text.intro}</p></div>
    <label className="pg-owner-language">{text.language}<select aria-label={text.language} value={language} onChange={event => setLanguage(event.target.value as Language)}>
      <option value="es">Español</option><option value="en">English</option></select></label></header>
    {id ? <HotelDetail key={`${user?.orgId}:${id}`} id={id} organizationId={user?.orgId ?? ""} api={api} language={language} returnState={new URLSearchParams(window.location.search).get("checkout")} /> : <HotelList key={user?.orgId} api={api} language={language} />}
  </main>;
}
export function HotelList({ api, language = "es" }: { api: HotelsApi; language?: Language }) {
  const text = copy[language];
  const [data, setData] = useState<{ items: HotelSummary[]; nextCursor: string | null } | null>(null), [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState<unknown>(null), [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.list(cursor, controller.signal).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, cursor, reload]);
  function page(value: string | null) { setCursor(value); setLoading(true); setError(null); setData(null); }
  return <><div className="pg-owner-actions"><button className="pg-owner-button" disabled={loading} onClick={() => { setError(null); setLoading(true); setReload(value => value + 1); }}>{text.refresh}</button>
    <div>{cursor && <button className="pg-owner-button" disabled={loading} onClick={() => page(null)}>{text.first}</button>}{data?.nextCursor && <button className="pg-owner-button" disabled={loading} onClick={() => page(data.nextCursor)}>{text.next}</button>}</div></div>
    {loading && <p role="status">{text.loading}</p>}{error ? <p role="alert" className="pg-owner-error">{errorMessage(error, text)}</p> : null}
    {!loading && data?.items.length === 0 && <p className="pg-owner-card">{text.empty}</p>}
    <div className="pg-owner-grid">{data?.items.map(item => <Link className="pg-owner-card" key={item.id} to={`/hotels/${encodeURIComponent(item.id)}`}>
      <span className="pg-owner-badge">{item.status === "PENDING_CONNECTIONS" ? text.pending : text.preparing}</span><h2>{item.name}</h2>
      <p className="pg-owner-muted">{item.categoryCount} {item.categoryCount === 1 ? text.category.toLowerCase() : text.categories.toLowerCase()} · {item.roomCount} {item.roomCount === 1 ? text.room.toLowerCase() : text.rooms.toLowerCase()}</p>
      <strong>{text.view} →</strong></Link>)}</div></>;
}
export function HotelDetail({ id, organizationId, api, billingApi, registerApi, language = "es", returnState }: { id: string; organizationId: string; api: HotelsApi; billingApi?: HotelCommercialApi; registerApi?: HotelGuestRegisterApi; language?: Language; returnState?: string | null }) {
  const text = copy[language];
  const [item, setItem] = useState<OwnerHotel | null>(null), [error, setError] = useState<unknown>(null), [loading, setLoading] = useState(true), [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.read(id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result.id !== id || result.organization.id !== organizationId || !organizationId) throw new HotelsApiError(403);
      setItem(result); setError(null);
    })
      .catch(reason => { if (!controller.signal.aborted) { setItem(null); setError(reason); } }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, id, organizationId, reload]);
  const categories = new Map(item?.categories.map(category => [category.key, category]));
  return <><div className="pg-owner-actions"><Link to="/hotels">← {text.back}</Link><button className="pg-owner-button" disabled={loading} onClick={() => { setError(null); setLoading(true); setReload(value => value + 1); }}>{text.refresh}</button></div>
    {loading && <p role="status">{text.loading}</p>}{error ? <p role="alert" className="pg-owner-error">{errorMessage(error, text)}</p> : null}
    {item && item.id === id && item.organization.id === organizationId && <><section className="pg-owner-card"><div className="pg-owner-heading"><div><h2>{item.profile.name}</h2><p className="pg-owner-muted">{text.account}: {item.organization.name}</p></div>
      <span className="pg-owner-badge">{item.status === "PENDING_CONNECTIONS" ? text.pending : text.preparing}</span></div>
      <div className="pg-owner-note"><p>{item.status === "PENDING_CONNECTIONS" ? text.pendingNote : text.preparationNote}</p><p>{text.inactive}</p></div>
      <h3>{text.profile}</h3><dl className="pg-owner-facts">
        {([[text.address, item.profile.address1], [text.city, [item.profile.city, item.profile.region, item.profile.postalCode].filter(Boolean).join(" · ")],
          [text.country, item.profile.country], [text.timezone, item.profile.timezone], [text.checkIn, item.profile.checkInTime], [text.checkOut, item.profile.checkOutTime]] as const)
          .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || text.notDefined}</dd></div>)}
      </dl><p className="pg-owner-muted">{text.review}</p></section>
      <HotelBillingPanel key={`${item.organization.id}:${item.id}`} hotelId={item.id} organizationId={item.organization.id} api={billingApi} language={language} returnState={returnState === "return" || returnState === "cancel" ? returnState : null} />
      <HotelGuestRegisterPanel hotelId={item.id} organizationId={item.organization.id} api={registerApi} language={language} />
      <section className="pg-owner-card"><h3>{text.structure} · {item.rooms.length}</h3>{item.rooms.length === 0 ? <p className="pg-owner-muted">{text.noRooms}</p> :
        <div className="pg-owner-rooms" role="region" aria-label={text.structure} tabIndex={0}><table><thead><tr><th scope="col">{text.room}</th><th scope="col">{text.category}</th><th scope="col">{text.capacity}</th><th scope="col">{text.floor}</th></tr></thead>
          <tbody>{item.rooms.map(room => <tr key={room.key}><td>{room.label}</td><td>{categories.get(room.categoryKey)?.name ?? text.notDefined}</td><td>{categories.get(room.categoryKey)?.capacity ?? "—"}</td><td>{room.floor || "—"}</td></tr>)}</tbody></table></div>}
      </section></>}
  </>;
}

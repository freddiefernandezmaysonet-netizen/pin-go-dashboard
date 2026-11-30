import { useEffect, useRef, useState } from "react";
import { HotelSetupApiError, type AdminHotelSetupsApi, type HotelOwnerAccess, type HotelSetupItem } from "../../api/adminHotelSetups";

const copy = {
  es: { title: "Acceso del propietario", loading: "Consultando acceso…", refresh: "Actualizar acceso", create: "Crear enlace de propietario", replace: "Crear enlace nuevo", revoke: "Revocar enlace", working: "Procesando…",
    scope: "La invitación concede el rol de administrador de toda la cuenta", scopeDetail: "Incluye los alojamientos y las propiedades que pertenezcan a esa cuenta. Confirma que este es el propietario autorizado antes de crear el enlace.",
    NOT_READY: "Completa y guarda la estructura del hotel antes de preparar el acceso del propietario.", INVITABLE: "El propietario puede recibir una invitación para crear sus propias credenciales.",
    PENDING: "Hay una invitación pendiente. Crear un enlace nuevo sustituye el anterior.", EXPIRED: "La invitación ha vencido. Puedes crear un enlace nuevo.", REVOKED: "La invitación fue revocada. Puedes crear un enlace nuevo.",
    HAS_ACCESS: "El propietario ya tiene acceso a esta cuenta. Debe iniciar sesión con sus credenciales actuales.", ACCOUNT_CONFLICT: "Este correo no se puede invitar como propietario de esta cuenta.",
    OTHER_ORGANIZATION: "El correo pertenece a otra cuenta.", INACTIVE: "La cuenta de usuario está inactiva.", ROLE_MISMATCH: "El usuario existente no tiene el rol de propietario. Este flujo no cambia su rol.",
    email: "Correo del propietario", expires: "Vence", link: "Enlace de invitación del propietario", copy: "Copiar enlace", copied: "Enlace copiado.", copyFailed: "No se pudo copiar. Selecciona el enlace y cópialo manualmente.",
    tokenHelp: "Guarda este enlace para compartirlo con el propietario. Solo se muestra en esta sesión; no se envía ningún correo automáticamente.",
    changed: "Guarda los cambios del hotel antes de gestionar el acceso.", failed: "No pudimos confirmar el resultado. Actualiza el acceso antes de realizar otra acción.", error: "No pudimos consultar el acceso. Intenta nuevamente.",
    forbidden: "Tu sesión no tiene permiso para gestionar el acceso.", issued: "Enlace de invitación creado.", revoked: "Enlace revocado.", },
  en: { title: "Owner access", loading: "Checking access…", refresh: "Refresh access", create: "Create owner link", replace: "Create replacement link", revoke: "Revoke link", working: "Processing…",
    scope: "The invitation grants administrator access to the entire account", scopeDetail: "This includes the accommodations and properties belonging to that account. Confirm this is the authorized owner before creating the link.",
    NOT_READY: "Complete and save the hotel structure before preparing owner access.", INVITABLE: "The owner can receive an invitation to create their own credentials.",
    PENDING: "An invitation is pending. Creating a replacement link invalidates the previous one.", EXPIRED: "The invitation has expired. You can create a replacement link.", REVOKED: "The invitation was revoked. You can create a replacement link.",
    HAS_ACCESS: "The owner already has access to this account. They should sign in using their existing credentials.", ACCOUNT_CONFLICT: "This email cannot be invited as an owner of this account.",
    OTHER_ORGANIZATION: "The email belongs to another account.", INACTIVE: "The user account is inactive.", ROLE_MISMATCH: "The existing user does not have an owner role. This flow does not change their role.",
    email: "Owner email", expires: "Expires", link: "Owner invitation link", copy: "Copy link", copied: "Link copied.", copyFailed: "The link could not be copied. Select it and copy it manually.",
    tokenHelp: "Keep this link to share with the owner. It is only shown in this session; no email is sent automatically.",
    changed: "Save hotel changes before managing access.", failed: "The result could not be confirmed. Refresh access before taking another action.", error: "Access information could not be loaded. Please try again.",
    forbidden: "Your session cannot manage owner access.", issued: "Invitation link created.", revoked: "Invitation revoked.", },
};
export default function HotelOwnerAccessPanel({ item, api, language, disabled, onBusy, onChanged }: {
  item: HotelSetupItem; api: AdminHotelSetupsApi; language: "es" | "en"; disabled: boolean;
  onBusy: (value: boolean) => void; onChanged: (item: HotelSetupItem) => void;
}) {
  const text = copy[language];
  const [snapshot, setSnapshot] = useState<{ access: HotelOwnerAccess; version: number; email: string | null } | null>(null), [loading, setLoading] = useState(true);
  const access = snapshot?.version === item.version && snapshot.email === (item.profile.ownerEmail ?? null) ? snapshot.access : null;
  const [busy, setBusy] = useState(false), [needsRefresh, setNeedsRefresh] = useState(false), [error, setError] = useState<"error" | "failed" | "forbidden" | null>(null);
  const [notice, setNotice] = useState<"issued" | "revoked" | "copied" | "copyFailed" | null>(null);
  const [link, setLink] = useState<{ value: string; version: number } | null>(null);
  const active = useRef<AbortController | null>(null), locked = useRef(false);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    api.ownerAccess(item.id, controller.signal).then(result => { if (!controller.signal.aborted) {
      setSnapshot({ access: result, version: item.version, email: item.profile.ownerEmail ?? null }); setError(null);
    } })
      .catch(reason => { if (!controller.signal.aborted) { setSnapshot(null); setError(reason instanceof HotelSetupApiError && [401, 403].includes(reason.status) ? "forbidden" : "error"); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [api, item.id, item.version, item.profile.ownerEmail]);
  async function act(kind: "refresh" | "invite" | "revoke") {
    if (locked.current || disabled || ((needsRefresh || error || !access) && kind !== "refresh")) return;
    locked.current = true; setBusy(true); onBusy(true); setError(null); setNotice(null); setLink(null);
    const controller = new AbortController(); active.current = controller;
    try {
      if (kind === "refresh") {
        const [latest, owner] = await Promise.all([api.read(item.id, controller.signal), api.ownerAccess(item.id, controller.signal)]);
        if (controller.signal.aborted) return;
        setSnapshot({ access: owner, version: latest.version, email: latest.profile.ownerEmail ?? null }); setNeedsRefresh(false); onChanged(latest);
      } else {
        const result = kind === "invite" ? await api.inviteOwner(item.id, item.version, controller.signal)
          : await api.revokeOwnerInvitation(item.id, access!.invitation!.id, item.version, controller.signal);
        if (controller.signal.aborted) return;
        setSnapshot({ access: result.access, version: result.item.version, email: result.item.profile.ownerEmail ?? null }); setNeedsRefresh(false);
        if ("token" in result && typeof result.token === "string") {
          const origin = import.meta.env.DEV ? window.location.origin : "https://app.pin-ngo.com";
          setLink({ value: `${origin}/organization-invitation?lang=${language}#token=${encodeURIComponent(result.token)}`, version: result.item.version });
        }
        setNotice(kind === "invite" ? "issued" : "revoked"); onChanged(result.item);
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setNeedsRefresh(true);
        setError(reason instanceof HotelSetupApiError && [401, 403].includes(reason.status) ? "forbidden" : "failed");
      }
    } finally { locked.current = false; if (!controller.signal.aborted) { setBusy(false); onBusy(false); } }
  }
  async function copyLink() {
    if (!link || link.version !== item.version) return;
    try { await navigator.clipboard.writeText(link.value); setNotice("copied"); }
    catch { setNotice("copyFailed"); }
  }
  const canInvite = item.status === "PENDING_CONNECTIONS" && access && ["INVITABLE", "PENDING", "EXPIRED", "REVOKED"].includes(access.state);
  const unavailable = disabled || loading || busy || needsRefresh || Boolean(error) || !access;
  return <section className="pg-hotel-section" aria-label={text.title}><h3>{text.title}</h3>
    {loading && <p role="status">{text.loading}</p>}{error && <p role="alert" className="pg-hotel-message pg-hotel-error">{text[error]}</p>}
    {notice && <p role="status" className="pg-hotel-message">{text[notice]}</p>}
    {access && <><p>{text[access.state]}</p>{access.reason && <p className="pg-hotel-muted">{text[access.reason]}</p>}
      <p><strong>{text.email}:</strong> {access.email || "—"}</p>
      {access.invitation && <p className="pg-hotel-muted">{text.expires}: {new Date(access.invitation.expiresAt).toLocaleString(language === "es" ? "es-PR" : "en-US")}</p>}
      {canInvite && <p className="pg-hotel-note">{text.scope} <strong>{item.organization.name}</strong>. {text.scopeDetail}</p>}
    </>}
    {disabled && <p className="pg-hotel-muted">{text.changed}</p>}
    {link && link.version === item.version && <div className="pg-hotel-category"><label className="pg-hotel-field">{text.link}<input readOnly type="text" value={link.value} onFocus={event => event.currentTarget.select()} /></label>
      <p className="pg-hotel-muted">{text.tokenHelp}</p><button type="button" className="pg-hotel-button" onClick={() => void copyLink()}>{text.copy}</button></div>}
    <div className="pg-hotel-actions"><button type="button" className="pg-hotel-button" disabled={disabled || busy || loading} onClick={() => void act("refresh")}>{text.refresh}</button>
      {canInvite && <button type="button" className="pg-hotel-button pg-hotel-primary" disabled={unavailable} onClick={() => void act("invite")}>{busy ? text.working : access.state === "INVITABLE" ? text.create : text.replace}</button>}
      {access?.state === "PENDING" && access.invitation && <button type="button" className="pg-hotel-button pg-hotel-danger" disabled={unavailable} onClick={() => void act("revoke")}>{text.revoke}</button>}
    </div>
  </section>;
}

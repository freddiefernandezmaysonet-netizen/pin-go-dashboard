import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  OrganizationInvitationRequestError, acceptOrganizationInvitation, inspectOrganizationInvitation,
  type OrganizationInvitationInspection,
} from "../../api/organizationInvitations";
import { useBrand } from "../../branding/BrandProvider";

const copy = {
  en: { language: "Idioma / Language", loading: "Verifying your invitation...", unavailable: "Invitation unavailable", back: "Return to sign in",
    invalid: "This invitation is invalid or has expired. Contact Pin&Go for a new invitation.", error: "Unable to process this invitation. Please try again.",
    registered: "An account already exists for this email. Please sign in instead.", weak: "Your password does not meet the security requirements.",
    retry: "Your request could not be completed safely. Please try again.", retryButton: "Try again", nameInvalid: "Enter your full name.", mismatch: "Passwords do not match.", passwordMissing: "Enter a secure password.",
    created: "Owner account created", createdHelp: "Your organization access is ready. Sign in with the invited email and the password you just created.",
    hotelCreatedHelp: "Your account is ready to review your hotel setup. Sign in with the invited email and the password you just created. Hotel operations remain in preparation.",
    continue: "Continue to sign in", title: "Create your owner account", invited: "You have been invited to manage", hotel: "Hotel in preparation",
    hotelHelp: "Pin&Go is preparing the hotel. This invitation gives you administrator access to the organization; reservations and guest access will be activated after validation.",
    email: "Account email", expires: "Invitation expires", fullName: "Full name", password: "Password", confirm: "Confirm password",
    policy: "Use at least 12 characters, including uppercase, lowercase, number and symbol. Do not include your name, email or company name.",
    creating: "Creating account...", create: "Create owner account" },
  es: { language: "Idioma / Language", loading: "Verificando tu invitación…", unavailable: "Invitación no disponible", back: "Volver a iniciar sesión",
    invalid: "Esta invitación no es válida o ha vencido. Contacta a Pin&Go para obtener una nueva.", error: "No pudimos procesar la invitación. Intenta nuevamente.",
    registered: "Ya existe una cuenta con este correo. Inicia sesión con tus credenciales.", weak: "Tu contraseña no cumple los requisitos de seguridad.",
    retry: "No pudimos completar la solicitud de forma segura. Intenta nuevamente.", retryButton: "Intentar nuevamente", nameInvalid: "Introduce tu nombre completo.", mismatch: "Las contraseñas no coinciden.", passwordMissing: "Introduce una contraseña segura.",
    created: "Cuenta de propietario creada", createdHelp: "Tu acceso a la organización está listo. Inicia sesión con el correo de la invitación y la contraseña que acabas de crear.",
    hotelCreatedHelp: "Tu cuenta está lista para revisar la configuración del hotel. Inicia sesión con el correo de la invitación y la contraseña que acabas de crear. La operación del hotel continúa en preparación.",
    continue: "Continuar a iniciar sesión", title: "Crea tu cuenta de propietario", invited: "Te han invitado a administrar", hotel: "Hotel en preparación",
    hotelHelp: "Pin&Go está preparando el hotel. Esta invitación te da acceso como administrador de la organización; las reservas y los accesos de huéspedes se activarán después de validarlos.",
    email: "Correo de la cuenta", expires: "La invitación vence", fullName: "Nombre completo", password: "Contraseña", confirm: "Confirmar contraseña",
    policy: "Usa al menos 12 caracteres, incluyendo mayúsculas, minúsculas, un número y un símbolo. No incluyas tu nombre, correo ni el nombre de la empresa.",
    creating: "Creando cuenta…", create: "Crear cuenta de propietario" },
};
type Language = keyof typeof copy;
type ErrorKey = "invalid" | "error" | "registered" | "weak" | "retry" | "nameInvalid" | "mismatch" | "passwordMissing";
type InvitationPageStatus = "loading" | "ready" | "invalid" | "accepted";
function tokenFromLocationHash(): string { return new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token")?.trim() ?? ""; }
function validInvitationToken(token: string): boolean { return /^[A-Za-z0-9_-]{43}$/.test(token); }
function invitationError(error: unknown): ErrorKey {
  if (!(error instanceof OrganizationInvitationRequestError)) return "error";
  if (error.code === "ORGANIZATION_INVITATION_EMAIL_REGISTERED") return "registered";
  if (error.code === "ORGANIZATION_INVITATION_PASSWORD_WEAK") return "weak";
  if (error.code === "ORGANIZATION_INVITATION_RETRY_REQUIRED") return "retry";
  if (["INVALID_OR_EXPIRED_ORGANIZATION_INVITATION", "ORGANIZATION_INVITATION_INPUT_INVALID"].includes(error.code)) return "invalid";
  return "error";
}
export default function OrganizationInvitationPage() {
  const { brand, isCustomBrand } = useBrand();
  const [token] = useState(tokenFromLocationHash);
  const [language, setLanguage] = useState<Language>(() => new URLSearchParams(window.location.search).get("lang") === "es" ? "es" : "en");
  const text = copy[language];
  const [status, setStatus] = useState<InvitationPageStatus>(() => validInvitationToken(token) ? "loading" : "invalid");
  const [invitation, setInvitation] = useState<OrganizationInvitationInspection | null>(null);
  const [fullName, setFullName] = useState(""), [password, setPassword] = useState(""), [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<ErrorKey | null>(() => validInvitationToken(token) ? null : "invalid"), [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false), [retry, setRetry] = useState(0);
  const busy = useRef(false), active = useRef<AbortController | null>(null);
  const logoUrl = brand.kind === "CUSTOM_BRAND" ? brand.logoUrl : "/pin-go-logo.png";
  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  }, [token]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!validInvitationToken(token)) return;
    const controller = new AbortController();
    inspectOrganizationInvitation(token, controller.signal).then(result => {
      if (!controller.signal.aborted) { setInvitation(result); setStatus("ready"); }
    }).catch(reason => { if (!controller.signal.aborted) { setError(invitationError(reason)); setStatus("invalid"); } });
    return () => controller.abort();
  }, [token, retry]);
  async function handleSubmit(event: FormEvent) {
    event.preventDefault(); if (busy.current) return;
    setError(null); setDetails([]);
    const normalizedFullName = fullName.trim();
    if (normalizedFullName.length < 2 || normalizedFullName.length > 120) { setError("nameInvalid"); return; }
    if (password !== confirmPassword) { setError("mismatch"); return; }
    if (!password) { setError("passwordMissing"); return; }
    busy.current = true; setSubmitting(true);
    const controller = new AbortController(); active.current = controller;
    try {
      await acceptOrganizationInvitation({ token, fullName: normalizedFullName, password }, controller.signal);
      if (!controller.signal.aborted) { setPassword(""); setConfirmPassword(""); setStatus("accepted"); }
    } catch (reason) {
      if (!controller.signal.aborted) { setError(invitationError(reason)); setDetails(reason instanceof OrganizationInvitationRequestError ? reason.details : []); }
    } finally { busy.current = false; if (!controller.signal.aborted) setSubmitting(false); }
  }
  return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "linear-gradient(180deg, #f8fafc 0%, #eef2ff 100%)" }}>
    <main style={{ width: "100%", maxWidth: 520, boxSizing: "border-box", padding: 28, border: "1px solid #e5e7eb", borderRadius: 22, background: "#fff", boxShadow: "0 24px 60px rgba(15,23,42,.10)" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}><img src={logoUrl} alt={`${brand.displayName} logo`} onError={event => { event.currentTarget.style.display = "none"; }} style={{ width: 48, height: 48, objectFit: "contain", borderRadius: 10 }} />
          <div><strong style={{ fontSize: 22 }}>{brand.displayName}</strong>{isCustomBrand && brand.poweredByPinGo && <p style={{ fontSize: 11, color: "#64748b" }}>Powered by Pin&Go</p>}</div></div>
        <label style={fieldStyle}><span style={labelStyle}>{text.language}</span><select aria-label={text.language} value={language} onChange={event => setLanguage(event.target.value as Language)} style={inputStyle}>
          <option value="en">English</option><option value="es">Español</option></select></label>
      </header>
      {status === "loading" && <p role="status" style={{ marginTop: 30 }}>{text.loading}</p>}
      {status === "invalid" && <section style={{ marginTop: 30 }}><h1 style={{ fontSize: 24 }}>{text.unavailable}</h1><p role="alert" style={errorBoxStyle}>{text[error ?? "invalid"]}</p>
        {(error === "retry" || error === "error") && <button type="button" style={primaryLinkStyle} onClick={() => { setError(null); setStatus("loading"); setRetry(value => value + 1); }}>{text.retryButton}</button>}
        <Link to="/login" style={secondaryLinkStyle}>{text.back}</Link></section>}
      {status === "accepted" && <section style={{ marginTop: 30 }}><h1 style={{ fontSize: 24 }}>{text.created}</h1><p role="status" style={{ color: "#64748b", lineHeight: 1.6 }}>{invitation?.hotel ? text.hotelCreatedHelp : text.createdHelp}</p>
        <Link to="/login" style={primaryLinkStyle}>{text.continue}</Link></section>}
      {status === "ready" && invitation && <section style={{ marginTop: 30 }}><h1 style={{ fontSize: 26 }}>{text.title}</h1>
        <p style={{ color: "#64748b", lineHeight: 1.6 }}>{text.invited} <strong>{invitation.organizationName}</strong>.</p>
        {invitation.hotel && <div style={passwordHelpStyle}><strong>{text.hotel}: {invitation.hotel.name}</strong><p>{text.hotelHelp}</p></div>}
        <div style={invitationSummaryStyle}><div><div style={summaryLabelStyle}>{text.email}</div><div style={summaryValueStyle}>{invitation.ownerEmailHint}</div></div>
          <div><div style={summaryLabelStyle}>{text.expires}</div><div style={summaryValueStyle}>{new Date(invitation.expiresAt).toLocaleString(language === "es" ? "es-PR" : "en-US")}</div></div></div>
        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
          <label style={fieldStyle}><span style={labelStyle}>{text.fullName}</span><input type="text" value={fullName} onChange={event => setFullName(event.target.value)} autoComplete="name" minLength={2} maxLength={120} required disabled={submitting} style={inputStyle} /></label>
          <label style={fieldStyle}><span style={labelStyle}>{text.password}</span><input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" required disabled={submitting} style={inputStyle} /></label>
          <label style={fieldStyle}><span style={labelStyle}>{text.confirm}</span><input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" required disabled={submitting} style={inputStyle} /></label>
          <p style={passwordHelpStyle}>{text.policy}</p>
          {error && <div role="alert" style={errorBoxStyle}><p>{text[error]}</p>{details.map(detail => <p key={detail}>{detail}</p>)}{error === "registered" && <Link to="/login">{text.continue}</Link>}</div>}
          <button type="submit" disabled={submitting} style={{ minHeight: 46, marginTop: 4, border: 0, borderRadius: 12, background: "var(--brand-primary-color,#2563eb)", color: "var(--brand-on-primary-color,#fff)", fontWeight: 800, cursor: submitting ? "default" : "pointer", opacity: submitting ? .7 : 1 }}>{submitting ? text.creating : text.create}</button>
        </form>
      </section>}
    </main>
  </div>;
}

const fieldStyle: React.CSSProperties = {
  display: "grid",
  gap: 6,
};

const labelStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 700,
  color: "#374151",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 46,
  boxSizing: "border-box",
  border: "1px solid #d1d5db",
  borderRadius: 12,
  padding: "0 14px",
  fontSize: 14,
};

const invitationSummaryStyle: React.CSSProperties = {
  display: "grid",
  gap: 12,
  margin: "20px 0",
  padding: 16,
  border: "1px solid #e5e7eb",
  borderRadius: 14,
  background: "#f8fafc",
};

const summaryLabelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 800,
  color: "#6b7280",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
};

const summaryValueStyle: React.CSSProperties = {
  marginTop: 3,
  fontSize: 14,
  fontWeight: 700,
  color: "#111827",
};

const passwordHelpStyle: React.CSSProperties = {
  padding: 12,
  border: "1px solid #dbeafe",
  borderRadius: 12,
  background: "#eff6ff",
  color: "#475569",
  fontSize: 12,
  lineHeight: 1.6,
};

const errorBoxStyle: React.CSSProperties = {
  marginTop: 14,
  padding: 12,
  border: "1px solid #fecaca",
  borderRadius: 12,
  background: "#fef2f2",
  color: "#b91c1c",
  fontSize: 13,
  lineHeight: 1.5,
};

const primaryLinkStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 44,
  marginTop: 22,
  padding: "0 18px",
  borderRadius: 12,
  background: "var(--brand-primary-color, #2563eb)",
  color: "var(--brand-on-primary-color, #ffffff)",
  textDecoration: "none",
  fontWeight: 800,
};

const secondaryLinkStyle: React.CSSProperties = {
  display: "inline-block",
  marginTop: 18,
  color: "#374151",
  fontWeight: 700,
};

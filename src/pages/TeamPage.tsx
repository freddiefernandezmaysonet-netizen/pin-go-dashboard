import { useEffect, useMemo, useRef, useState } from "react";

type TeamRole = "ADMIN" | "MEMBER" | "ORG_ADMIN" | "PLATFORM_ADMIN";

type TeamUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: TeamRole;
  isActive: boolean;
  deactivationProtected?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type TeamUsersResponse = {
  ok: true;
  users: TeamUser[];
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    ...init,
  });

  const data = await res.json().catch(() => null);

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Request failed");
  }

  return data as T;
}

type VrboContactNotice = {
  ok: true;
  status: "OWNER_REQUIRED" | "READY";
  canEdit: boolean;
  selectedIds: string[];
  eligible: VrboAdminChoice[];
  initialOwnerChoices?: VrboAdminChoice[];
};

type VrboAdminChoice = { id: string; email: string; fullName: string | null };

const VRBO_CONTACT_NOTICE_PATH = "/api/team/vrbo-contact-notice";

function readVrboContactNotice(value: unknown): VrboContactNotice {
  if (!value || typeof value !== "object") throw new Error("Invalid Vrbo settings");
  const data = value as Partial<VrboContactNotice>;
  if (data.ok !== true || (data.status !== "OWNER_REQUIRED" && data.status !== "READY") ||
      typeof data.canEdit !== "boolean" || !Array.isArray(data.selectedIds) || data.selectedIds.length > 1 ||
      !Array.isArray(data.eligible)) throw new Error("Invalid Vrbo settings");
  if (data.eligible.some(user => !user || typeof user.id !== "string" || !user.id ||
    typeof user.email !== "string" || (user.fullName !== null && typeof user.fullName !== "string"))) {
    throw new Error("Invalid Vrbo recipients");
  }
  if ((!data.canEdit && (data.eligible.length || data.selectedIds.length)) ||
      (data.canEdit && data.status !== "READY") ||
      data.selectedIds.some(id => typeof id !== "string" || !data.eligible?.some(user => user.id === id))) {
    throw new Error("Invalid Vrbo recipient selection");
  }
  if (data.initialOwnerChoices !== undefined && (data.status !== "OWNER_REQUIRED"
      || !Array.isArray(data.initialOwnerChoices) || data.initialOwnerChoices.some(user =>
        !user || typeof user.id !== "string" || !user.id || typeof user.email !== "string"
        || (user.fullName !== null && typeof user.fullName !== "string")))) {
    throw new Error("Invalid initial Vrbo designation");
  }
  return data as VrboContactNotice;
}

const VRBO_POLICY = "/api/team/vrbo-contact-notice-policy";
type VrboRecipientPolicy = {
  available: true;
  status: "READY" | "NO_ELIGIBLE_RECIPIENT";
  canEdit: boolean;
  defaultSelection: boolean;
  unavailableSelection: boolean;
  adminOneId?: string;
  selectedIds: string[];
  eligible: VrboAdminChoice[];
};

function readVrboPolicy(raw: unknown): VrboRecipientPolicy {
  const data = raw as Partial<VrboRecipientPolicy>;
  if (!data || data.available !== true || !["READY", "NO_ELIGIBLE_RECIPIENT"].includes(data.status ?? "") ||
      typeof data.canEdit !== "boolean" || typeof data.defaultSelection !== "boolean" ||
      typeof data.unavailableSelection !== "boolean" || !Array.isArray(data.eligible) ||
      !Array.isArray(data.selectedIds) || data.selectedIds.length > 2 ||
      new Set(data.selectedIds).size !== data.selectedIds.length ||
      data.eligible.some(u => !u || typeof u.id !== "string" || typeof u.email !== "string" ||
        (u.fullName !== null && typeof u.fullName !== "string")) ||
      data.selectedIds.some(id => !data.eligible?.some(u => u.id === id)) ||
      (data.canEdit ? typeof data.adminOneId !== "string" : !!(data.selectedIds.length || data.eligible.length))) {
    throw new Error("Invalid Vrbo recipient policy");
  }
  return data as VrboRecipientPolicy;
}

function VrboContactNoticeCard({ users }: { users: TeamUser[] }) {
  const es = typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("es");
  const tr = (en: string, spanish: string) => es ? spanish : en;
  const [notice, setNotice] = useState<VrboRecipientPolicy | null>();
  const [ids, setIds] = useState<string[]>([]);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    let live = true;
    setNotice(undefined);
    setError(false);
    setSaved(false);
    fetch(API_BASE + VRBO_POLICY, { credentials: "include", cache: "no-store" }).then(async res => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Vrbo policy unavailable");
      const data = await res.json();
      if (data?.ok === true && data?.available === false) return null;
      return readVrboPolicy(data);
    }).then(data => {
      if (!live) return;
      setNotice(data);
      setIds(data?.selectedIds ?? []);
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [reload, users]);
  if (notice === null) return <LegacyVrboContactNoticeCard users={users} />;
  const first = notice?.adminOneId;
  const valid = ids.length === 1 || (ids.length === 2 && !!first && ids.includes(first));
  function toggle(id: string) {
    setSaved(false);
    setIds(current => current.includes(id) ? current.filter(x => x !== id)
      : [...current.filter(x => id === first || x === first), id]);
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!notice?.canEdit || !valid || pending.current) return;
    pending.current = true;
    setBusy(true);
    setSaved(false);
    try {
      const result = readVrboPolicy(await api<unknown>(VRBO_POLICY, {
        method: "PUT", body: JSON.stringify({ recipientIds: ids }),
      }));
      if (!result.canEdit || result.selectedIds.length !== ids.length || ids.some(id => !result.selectedIds.includes(id))) {
        throw new Error("Saved Vrbo recipients not confirmed");
      }
      setNotice(result);
      setIds(result.selectedIds);
      setSaved(true);
    } catch {
      setNotice(undefined);
      setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <section aria-labelledby="vrbo-contact-notice-heading" style={{
    border: "1px solid #e5e7eb", borderRadius: 16, padding: 16, background: "#fff",
  }}>
    <h2 id="vrbo-contact-notice-heading" style={{ fontSize: 18, marginTop: 0 }}>
      {tr("Vrbo reservation alerts", "Avisos de reservas de Vrbo")}
    </h2>
    <p>{tr("If guest contact information is missing, Admin 1 is the default recipient. Saving preferences does not turn on email delivery.",
      "Si faltan datos del huésped, Admin 1 es el destinatario por defecto. Guardar las preferencias no activa el envío de correos.")}</p>
    {error ? <div role="alert">
      <p>{tr("The settings could not be confirmed.", "No se pudo confirmar la configuración.")}</p>
      <button type="button" onClick={() => setReload(n => n + 1)}>{tr("Reload settings", "Recargar configuración")}</button>
    </div> : !notice && <p role="status">{tr("Loading alert settings…", "Cargando la configuración de avisos…")}</p>}
    {notice?.status === "NO_ELIGIBLE_RECIPIENT" && <p role="status">{tr(
      "No eligible recipient. The alert remains available in the dashboard.",
      "No hay destinatarios aptos. El aviso sigue disponible en el panel.")}</p>}
    {notice?.unavailableSelection && <p role="status">{tr(
      "A previously selected recipient is no longer eligible. Admin 1 can review this selection.",
      "Un destinatario seleccionado ya no está disponible. Admin 1 puede revisar la selección.")}</p>}
    {notice && !notice.canEdit && <p>{tr("Only Admin 1 can change recipients.", "Solo Admin 1 puede cambiar los destinatarios.")}</p>}
    {notice?.canEdit && <form onSubmit={save}>
      <fieldset disabled={busy}>
        <legend>{tr("Who should receive the email?", "¿Quién debe recibir el correo?")}</legend>
        {notice.eligible.map(user => <label key={user.id} style={{ display: "block", margin: "8px 0" }}>
          <input type="checkbox" checked={ids.includes(user.id)} onChange={() => toggle(user.id)} />
          {" "}{user.fullName || user.email}{user.id === first ? " (Admin 1)" : ""}
        </label>)}
        <p>{tr("Choose Admin 1, one other administrator, or both.", "Elige a Admin 1, a otro administrador o a ambos.")}</p>
      </fieldset>
      <button type="submit" disabled={!valid || busy}>{tr("Save recipients", "Guardar destinatarios")}</button>
      {saved && <p role="status">{tr("Recipients saved. No email was sent.", "Destinatarios guardados. No se envió ningún correo.")}</p>}
    </form>}
  </section>;
}

function LegacyVrboContactNoticeCard({ users }: { users: TeamUser[] }) {
  const es = typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("es");
  const tr = (en: string, spanish: string) => es ? spanish : en;
  const [notice, setNotice] = useState<VrboContactNotice>();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"LOAD" | "SAVE" | null>(null);
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  const [initialId, setInitialId] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [designated, setDesignated] = useState(false);
  const submitting = useRef(false);
  const initial = notice?.initialOwnerChoices?.find(user => user.id === initialId);

  useEffect(() => {
    let active = true;
    setError(null);
    setNotice(undefined);
    setSaved(false);
    setInitialId("");
    setConfirm(false);
    setDesignated(false);
    api<unknown>(VRBO_CONTACT_NOTICE_PATH).then(readVrboContactNotice).then(result => {
      if (!active) return;
      setNotice(result);
      setSelected(result.selectedIds[0] ?? "");
    }).catch(() => { if (active) setError("LOAD"); });
    return () => { active = false; };
  }, [reload, users]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!notice?.canEdit || busy || (selected && !notice.eligible.some(user => user.id === selected))) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = readVrboContactNotice(await api<unknown>(VRBO_CONTACT_NOTICE_PATH, {
        method: "PUT", body: JSON.stringify({ recipientIds: selected ? [selected] : [] }),
      }));
      setNotice(result);
      setSelected(result.selectedIds[0] ?? "");
      setSaved(true);
    } catch {
      setNotice(undefined);
      setError("SAVE");
    } finally {
      setBusy(false);
    }
  }

  async function designate() {
    if (!initial || !confirm || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    setConfirm(false);
    try {
      const raw = await api<unknown>(VRBO_CONTACT_NOTICE_PATH + "-owner", {
        method: "PUT", body: JSON.stringify({ ownerId: initial.id }),
      });
      const result = readVrboContactNotice(raw);
      if ((raw as { designatedOwnerId?: string }).designatedOwnerId !== initial.id || result.status !== "READY") {
        throw new Error("Designation not confirmed");
      }
      setNotice(result);
      setSelected(result.selectedIds[0] ?? "");
      setInitialId("");
      setDesignated(true);
    } catch {
      setNotice(undefined);
      setError("SAVE");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="vrbo-contact-notice-heading" style={{
      border: "1px solid #e5e7eb", borderRadius: 16, padding: 16, background: "#fff",
    }}>
      <h2 id="vrbo-contact-notice-heading" style={{ fontSize: 18, marginTop: 0 }}>
        {tr("Vrbo reservation alerts", "Avisos de reservas de Vrbo")}
      </h2>
      <p>{tr("Choose who would receive an email if a Vrbo reservation is missing guest contact details and email delivery is enabled. Saving recipients does not activate email delivery.",
        "Configura quién recibiría un correo si faltan datos del huésped en una reserva de Vrbo y el envío está habilitado. Guardar destinatarios no activa el envío.")}</p>
      {error && <div role="alert">
        <p>{error === "LOAD"
          ? tr("Vrbo alert settings are unavailable.", "La configuración de avisos de Vrbo no está disponible.")
          : tr("The save could not be confirmed. Reload the settings before trying again.",
            "No se pudo confirmar el guardado. Recarga la configuración antes de volver a intentar.")}</p>
        <button type="button" onClick={() => setReload(n => n + 1)}>{tr("Reload settings", "Recargar configuración")}</button>
      </div>}
      {!notice && !error && <p role="status">{tr("Loading alert settings…", "Cargando la configuración de avisos…")}</p>}
      {notice?.status === "OWNER_REQUIRED" && <p role="status">{tr(
        "A designated administrator is required before email recipients can be configured.",
        "Falta designar un administrador titular para configurar los destinatarios.")}</p>}
      {!!notice?.initialOwnerChoices?.length && <div>
        <label htmlFor="vrbo-initial-owner">{tr("Designated administrator", "Administrador titular")}</label>
        {" "}<select id="vrbo-initial-owner" value={initialId} disabled={busy || confirm}
          onChange={event => setInitialId(event.target.value)}>
          <option value="">{tr("Choose one", "Selecciona uno")}</option>
          {notice.initialOwnerChoices.map(user => <option key={user.id} value={user.id}>
            {user.fullName ? `${user.fullName} (${user.email})` : user.email}
          </option>)}
        </select>
        {!confirm && <button type="button" disabled={busy || !initial} onClick={() => setConfirm(true)}>
          {tr("Review designation", "Revisar designación")}</button>}
        {confirm && initial && <div role="group" aria-label={tr("Confirm the administrator", "Confirmar al administrador")}>
          <p>{tr("Designate", "Designar a")} <strong>{initial.fullName ?? initial.email}</strong></p>
          <button type="button" disabled={busy} onClick={() => { void designate(); }}>
            {tr("Confirm designation", "Confirmar designación")}</button>
          {" "}<button type="button" disabled={busy} onClick={() => setConfirm(false)}>{tr("Cancel", "Cancelar")}</button>
        </div>}
      </div>}
      {designated && <p role="status">{tr("Administrator designated. No email was sent.",
        "Titular designado. No se envió ningún correo.")}</p>}
      {notice?.status === "READY" && !notice.canEdit && <p role="status">{tr(
        "Email recipients are configured. Only the designated administrator can change them.",
        "Los destinatarios están configurados. Solo el administrador titular puede cambiarlos.")}</p>}
      {notice?.canEdit && (
        <form onSubmit={save}>
          <fieldset disabled={busy} style={{ border: 0, padding: 0, marginBottom: 12 }}>
            <label htmlFor="vrbo-additional-recipient">{tr("Additional administrator (optional)", "Administrador adicional (opcional)")}</label>
            <select id="vrbo-additional-recipient" value={selected} onChange={event => {
              setSaved(false);
              setSelected(event.target.value);
            }} style={{ display: "block", marginTop: 8, maxWidth: "100%" }}>
              <option value="">{tr("None (designated administrator only)", "Ninguno (solo el titular)")}</option>
              {notice.eligible.map(user => (
                <option key={user.id} value={user.id}>
                  {user.fullName ? `${user.fullName} (${user.email})` : user.email}
                </option>
              ))}
            </select>
          </fieldset>
          <button type="submit" disabled={busy} style={{ padding: "8px 12px" }}>
            {busy ? tr("Saving…", "Guardando…") : tr("Save recipients", "Guardar destinatarios")}
          </button>
          {saved && <p role="status">{tr("Recipients saved.", "Destinatarios guardados.")}</p>}
        </form>
      )}
    </section>
  );
}

function fmt(d?: string | null) {
  if (!d) return "—";

  const dt = new Date(d);

  if (isNaN(dt.getTime())) return d;

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
}

function roleStyles(role: TeamRole) {
  if (role === "ADMIN" || role === "ORG_ADMIN") {
    return {
      background: "#eff6ff",
      color: "#1d4ed8",
      border: "1px solid #bfdbfe",
    };
  }

  if (role === "PLATFORM_ADMIN") {
    return {
      background: "#f3e8ff",
      color: "#7e22ce",
      border: "1px solid #d8b4fe",
    };
  }

  return {
    background: "#f3f4f6",
    color: "#4b5563",
    border: "1px solid #e5e7eb",
  };
}

function activeStyles(active: boolean) {
  if (active) {
    return {
      background: "#ecfdf5",
      color: "#065f46",
      border: "1px solid #a7f3d0",
    };
  }

  return {
    background: "#fef2f2",
    color: "#991b1b",
    border: "1px solid #fecaca",
  };
}

export default function TeamPage() {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [err, setErr] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"ADMIN" | "MEMBER">("MEMBER");

  async function loadUsers() {
    setLoading(true);
    setErr(null);

    try {
      const data = await api<TeamUsersResponse>("/api/team/users");
      setUsers(data.users);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  const activeUsers = useMemo(
    () => users.filter((u) => u.isActive).length,
    [users]
  );

  async function createUser(e: React.FormEvent) {
    e.preventDefault();

    setSaving(true);
    setErr(null);
    setSuccess(null);

    try {
      const data = await api<{
        ok: true;
        temporaryPassword: string;
      }>("/api/team/users", {
        method: "POST",
        body: JSON.stringify({
          email,
          fullName,
          role,
        }),
      });

      setEmail("");
      setFullName("");
      setRole("MEMBER");

      setSuccess(
        `User created successfully. Temporary password: ${data.temporaryPassword}`
      );

      await loadUsers();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  async function updateRole(
    userId: string,
    role: "ADMIN" | "MEMBER"
  ) {
    setSaving(true);
    setErr(null);
    setSuccess(null);

    try {
      await api(`/api/team/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });

      setSuccess("User role updated.");
      await loadUsers();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  const spanishTeam = typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("es");
  const protectedLabel = spanishTeam ? "Cuenta original protegida en Equipo" : "Original account protected in Team";
  async function toggleUser(user: TeamUser) {
    if (user.isActive && user.deactivationProtected) return;
    setSaving(true);
    setErr(null);
    setSuccess(null);

    try {
      await api(`/api/team/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          isActive: !user.isActive,
        }),
      });

      setSuccess(
        user.isActive
          ? "User deactivated successfully."
          : "User activated successfully."
      );

      await loadUsers();
    } catch (e: any) {
      const message = String(e?.message ?? e);
      setErr(message === "TEAM_ADMIN_ONE_CANNOT_DEACTIVATE" ? protectedLabel : message);
    } finally {
      setSaving(false);
    }
  }

  async function resetPassword(user: TeamUser) {
    const confirmed = window.confirm(
      `Reset password for ${user.email}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setErr(null);
    setSuccess(null);

    try {
      const data = await api<{
        ok: true;
        temporaryPassword: string;
      }>(`/api/team/users/${user.id}/reset-password`, {
        method: "POST",
      });

      setSuccess(
        `Temporary password generated: ${data.temporaryPassword}`
      );

      await loadUsers();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <VrboContactNoticeCard users={users} />
      <div
        style={{
          border: "1px solid #e5e7eb",
          borderRadius: 16,
          padding: 16,
          background: "#fff",
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 13,
              color: "#6b7280",
              fontWeight: 600,
            }}
          >
            Total Users
          </div>

          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: "#111827",
              marginTop: 4,
            }}
          >
            {users.length}
          </div>
        </div>

        <div>
          <div
            style={{
              fontSize: 13,
              color: "#6b7280",
              fontWeight: 600,
            }}
          >
            Active Users
          </div>

          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: "#111827",
              marginTop: 4,
            }}
          >
            {activeUsers}
          </div>
        </div>

        <div style={{ marginLeft: "auto", color: "#666", fontSize: 13 }}>
          {loading ? "Loading…" : `${users.length} users`}
        </div>
      </div>

      <form
        onSubmit={createUser}
        style={{
          border: "1px solid #e5e7eb",
          borderRadius: 16,
          padding: 16,
          background: "#fff",
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          alignItems: "end",
        }}
      >
        <div style={{ display: "grid", gap: 6 }}>
          <div
            style={{
              fontSize: 12,
              color: "#666",
              fontWeight: 600,
            }}
          >
            Full Name
          </div>

          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="John Doe"
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              background: "#fff",
              minWidth: 200,
            }}
          />
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <div
            style={{
              fontSize: 12,
              color: "#666",
              fontWeight: 600,
            }}
          >
            Email
          </div>

          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@example.com"
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              background: "#fff",
              minWidth: 240,
            }}
          />
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <div
            style={{
              fontSize: 12,
              color: "#666",
              fontWeight: 600,
            }}
          >
            Role
          </div>

          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "ADMIN" | "MEMBER")
            }
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              background: "#fff",
              minWidth: 140,
            }}
          >
            <option value="MEMBER">MEMBER</option>
            <option value="ADMIN">ADMIN</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid #2563eb",
            background: "#2563eb",
            color: "#fff",
            fontWeight: 700,
            cursor: saving ? "not-allowed" : "pointer",
          }}
        >
          {saving ? "Creating…" : "Create User"}
        </button>
      </form>

      {err ? (
        <div
          style={{
            border: "1px solid #fecaca",
            background: "#fef2f2",
            padding: 12,
            borderRadius: 12,
            color: "#991b1b",
          }}
        >
          <b>Error:</b> {err}
        </div>
      ) : null}

      {success ? (
        <div
          style={{
            border: "1px solid #a7f3d0",
            background: "#ecfdf5",
            padding: 12,
            borderRadius: 12,
            color: "#065f46",
          }}
        >
          <b>Success:</b> {success}
        </div>
      ) : null}

      <div
        style={{
          border: "1px solid #e5e7eb",
          borderRadius: 16,
          overflow: "hidden",
          background: "#fff",
          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead style={{ background: "#f9fafb" }}>
              <tr>
                {[
                  "User",
                  "Role",
                  "Status",
                  "Last Login",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: "left",
                      fontSize: 12,
                      color: "#666",
                      padding: 12,
                      borderBottom: "1px solid #e5e7eb",
                      whiteSpace: "nowrap",
                      fontWeight: 700,
                      letterSpacing: 0.2,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ padding: 16, color: "#666" }}>
                    Loading…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 16, color: "#666" }}>
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((user) => {
                  const roleStyle = roleStyles(user.role);
                  const activeStyle = activeStyles(user.isActive);

                  const lockedRole =
                    user.role === "ORG_ADMIN" ||
                    user.role === "PLATFORM_ADMIN";

                  return (
                    <tr
                      key={user.id}
                      style={{
                        borderBottom: "1px solid #f3f4f6",
                      }}
                    >
                      <td style={{ padding: 12 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            color: "#111827",
                          }}
                        >
                          {user.fullName || "Unnamed User"}
                        </div>

                        <div
                          style={{
                            color: "#666",
                            fontSize: 12,
                            marginTop: 4,
                          }}
                        >
                          {user.email}
                        </div>
                      </td>

                      <td style={{ padding: 12 }}>
                        {lockedRole ? (
                          <span
                            style={{
                              fontSize: 12,
                              padding: "5px 10px",
                              borderRadius: 999,
                              background: roleStyle.background,
                              color: roleStyle.color,
                              border: roleStyle.border,
                              fontWeight: 700,
                            }}
                          >
                            {user.role}
                          </span>
                        ) : (
                          <select
                            value={user.role}
                            disabled={!user.isActive || saving}
                            onChange={(e) =>
                              updateRole(
                                user.id,
                                e.target.value as "ADMIN" | "MEMBER"
                              )
                            }
                            style={{
                              padding: "8px 10px",
                              borderRadius: 10,
                              border: "1px solid #e5e7eb",
                              background: "#fff",
                            }}
                          >
                            <option value="MEMBER">MEMBER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        )}
                      </td>

                      <td style={{ padding: 12 }}>
                        <span
                          style={{
                            fontSize: 12,
                            padding: "5px 10px",
                            borderRadius: 999,
                            background: activeStyle.background,
                            color: activeStyle.color,
                            border: activeStyle.border,
                            fontWeight: 700,
                          }}
                        >
                          {user.isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>

                      <td
                        style={{
                          padding: 12,
                          color: "#374151",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {fmt(user.lastLoginAt)}
                      </td>

                      <td style={{ padding: 12 }}>
                        <div
                          style={{
                            display: "flex",
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            onClick={() => resetPassword(user)}
                            disabled={!user.isActive || saving}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 10,
                              border: "1px solid #e5e7eb",
                              background: "#fff",
                              cursor:
                                !user.isActive || saving
                                  ? "not-allowed"
                                  : "pointer",
                              color: "#111827",
                              fontWeight: 600,
                            }}
                          >
                            Reset Password
                          </button>

                          <button
                            onClick={() => toggleUser(user)}
                            disabled={saving || (user.isActive && user.deactivationProtected)}
                            title={user.isActive && user.deactivationProtected ? protectedLabel : undefined}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 10,
                              border: user.isActive
                                ? "1px solid #fecaca"
                                : "1px solid #a7f3d0",
                              background: user.isActive
                                ? "#fef2f2"
                                : "#ecfdf5",
                              cursor: saving
                                ? "not-allowed"
                                : "pointer",
                              color: user.isActive
                                ? "#991b1b"
                                : "#065f46",
                              fontWeight: 700,
                            }}
                          >
                            {user.isActive && user.deactivationProtected
                              ? protectedLabel : user.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
export type SessionLoginReason = "session_expired" | "reauth_required";

export function sessionLoginReasonForError(
  errorCode: string | null | undefined
): SessionLoginReason | null {
  if (errorCode === "SESSION_EXPIRED") return "session_expired";
  if (errorCode === "SESSION_REAUTH_REQUIRED") return "reauth_required";
  return null;
}

export function loginPathForSessionError(
  errorCode: string | null | undefined
): string | null {
  const reason = sessionLoginReasonForError(errorCode);
  return reason ? `/login?reason=${reason}` : null;
}

export function sessionNoticeFromSearch(search: string): string | null {
  const reason = new URLSearchParams(search).get("reason");

  if (reason === "session_expired") {
    return "Tu sesión expiró por seguridad. Inicia sesión nuevamente. / Your session expired for security. Please sign in again.";
  }

  if (reason === "reauth_required") {
    return "Actualizamos la seguridad de tu sesión. Inicia sesión nuevamente. / We updated your session security. Please sign in again.";
  }

  return null;
}

// Only canonical incident and reservation detail paths survive authentication. This is
// navigation context, never authorization; the destination rechecks access.
function protectedReturnPath(value: unknown): string | null {
  return typeof value === "string" && (
    /^\/pin-ai\/incidents\/GI-[A-F0-9]{12}(?![\s\S])/.test(value) ||
    /^\/reservations\/c[a-z0-9]{24}(?![\s\S])/.test(value)
  )
    ? value : null;
}

export function protectedLoginPath(loginPath: string, pathname: string): string {
  const destination = protectedReturnPath(pathname);
  return destination ? `${loginPath}${loginPath.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(destination)}` : loginPath;
}

export function protectedReturnFromSearch(search: string): string | null {
  const values = new URLSearchParams(search).getAll("returnTo");
  return values.length === 1 ? protectedReturnPath(values[0]) : null;
}

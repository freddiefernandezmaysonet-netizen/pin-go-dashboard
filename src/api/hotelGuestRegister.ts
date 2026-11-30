export type RegisterLanguage = "es" | "en";
export type RegisterScope = { organizationId: string; hotelId: string };
export type RegisterDate = { localDate: string; basis: "SCHEDULED" | "CONFIRMED" };
export type RegisterGuest = { fullName: string; residentialAddress: string };
export type RegisterStay = { arrival: RegisterDate; departure: RegisterDate; timezone: string; occupantCount: number };
export type RegisterActor = { kind: "GUEST" | "HOTEL_STAFF"; reference: string };
export type RegisterSnapshot = {
  templateVersion: "PR_GUEST_REGISTER_V1"; jurisdictionCode: "US-PR";
  scope: RegisterScope & { reservationId: string }; version: number; recordedAt: string;
  actor: RegisterActor; stay: RegisterStay; guests: RegisterGuest[]; correctionReason: string | null;
  fingerprint: string;
};
export type RegisterSummary = {
  id: string; reservationId: string; reservationReference: string; guestName: string;
  roomKey: string; roomLabel: string; hotelName: string; timezone: string; jurisdictionCode: "US-PR";
  isEnabled: boolean; configVersion: number; documentVersion: number; currentStay: RegisterStay | null;
  sourceIssue: "REGISTER_OCCUPANT_COUNT_INVALID" | "REGISTER_TIMEZONE_INVALID" | null;
  needsUpdate: boolean; state: "PENDING" | "COMPLETE" | "NEEDS_UPDATE" | "DISABLED";
  createdAt: string; updatedAt: string;
};
export type RegisterDetail = RegisterSummary & {
  snapshot: RegisterSnapshot | null; selectedVersion: number | null;
  history: Array<{ version: number; recordedAt: string; actor: RegisterActor; correctionReason: string | null }>;
  canRevise: boolean; canConfirmDates: boolean;
};
export type RegisterList = RegisterScope & { items: RegisterSummary[]; nextCursor: string | null };
export type RegisterResult = RegisterScope & { item: RegisterDetail; replayed?: boolean };
export type RegisterReservation = {
  id: string; reference: string; guestName: string; propertyId: string; propertyName: string;
  checkIn: string; checkOut: string; occupantCount: number; existingStayId: string | null;
};
export type RegisterAssociation = {
  requestId: string; setupVersion: number; reservationId: string; roomKey: string; jurisdictionCode: "US-PR";
};
export type RegisterRevision = {
  requestId: string; expectedVersion: number; guests?: RegisterGuest[]; correctionReason: string;
  arrival?: { localDate: string; basis: "CONFIRMED" }; departure?: { localDate: string; basis: "CONFIRMED" };
};

export class HotelGuestRegisterApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code); this.name = "HotelGuestRegisterApiError"; this.status = status; this.code = code;
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function string(value: unknown): value is string { return typeof value === "string" && value.length > 0; }
function nullableString(value: unknown): value is string | null { return value === null || typeof value === "string"; }
function integer(value: unknown, min = 0): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= min; }
function timestamp(value: unknown): value is string { return string(value) && Number.isFinite(Date.parse(value)); }
function timezone(value: unknown): value is string {
  if (!string(value)) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}
function date(value: unknown): value is RegisterDate {
  return record(value) && typeof value.localDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.localDate) &&
    timestamp(`${value.localDate}T12:00:00.000Z`) && new Date(`${value.localDate}T12:00:00.000Z`).toISOString().slice(0, 10) === value.localDate &&
    (value.basis === "SCHEDULED" || value.basis === "CONFIRMED");
}
function stay(value: unknown): value is RegisterStay {
  return record(value) && date(value.arrival) && date(value.departure) && timezone(value.timezone) && integer(value.occupantCount, 1) && value.occupantCount <= 50;
}
function actor(value: unknown): value is RegisterActor {
  return record(value) && (value.kind === "GUEST" || value.kind === "HOTEL_STAFF") && string(value.reference);
}
function summary(value: unknown): value is RegisterSummary {
  return record(value) && ["id", "reservationId", "reservationReference", "roomKey", "roomLabel", "hotelName", "timezone"].every(key => string(value[key])) &&
    typeof value.guestName === "string" && value.jurisdictionCode === "US-PR" && typeof value.isEnabled === "boolean" &&
    integer(value.configVersion, 1) && integer(value.documentVersion) &&
    ((value.sourceIssue === null && stay(value.currentStay)) ||
      (["REGISTER_OCCUPANT_COUNT_INVALID", "REGISTER_TIMEZONE_INVALID"].includes(String(value.sourceIssue)) && value.currentStay === null && value.needsUpdate === true)) &&
    typeof value.needsUpdate === "boolean" &&
    ["PENDING", "COMPLETE", "NEEDS_UPDATE", "DISABLED"].includes(String(value.state)) && timestamp(value.createdAt) && timestamp(value.updatedAt);
}
function snapshot(value: unknown, scope: RegisterScope, reservationId: string): value is RegisterSnapshot {
  return record(value) && value.templateVersion === "PR_GUEST_REGISTER_V1" && value.jurisdictionCode === "US-PR" &&
    record(value.scope) && value.scope.hotelId === scope.hotelId && value.scope.organizationId === scope.organizationId && value.scope.reservationId === reservationId &&
    integer(value.version, 1) && timestamp(value.recordedAt) && actor(value.actor) && stay(value.stay) && nullableString(value.correctionReason) &&
    typeof value.fingerprint === "string" && /^[a-f0-9]{64}$/.test(value.fingerprint) && Array.isArray(value.guests) &&
    value.guests.length === value.stay.occupantCount && value.guests.every(guest => record(guest) && string(guest.fullName) && string(guest.residentialAddress));
}
function detail(value: unknown, scope: RegisterScope, stayId?: string, version?: number): value is RegisterDetail {
  if (!summary(value) || (stayId !== undefined && value.id !== stayId)) return false;
  const item = value as unknown as Record<string, unknown>;
  if (typeof item.canRevise !== "boolean" || typeof item.canConfirmDates !== "boolean" || (value.currentStay === null && item.canRevise) ||
      (item.canConfirmDates && !item.canRevise) || !Array.isArray(item.history) || !item.history.every(row => record(row) &&
      integer(row.version, 1) && row.version <= value.documentVersion && timestamp(row.recordedAt) && actor(row.actor) && nullableString(row.correctionReason))) return false;
  if (item.snapshot === null) return value.documentVersion === 0 && item.selectedVersion === null && item.history.length === 0 && version === undefined;
  return snapshot(item.snapshot, scope, value.reservationId) && item.selectedVersion === item.snapshot.version &&
    (version === undefined || version === item.selectedVersion) && item.snapshot.version <= value.documentVersion &&
    item.history.some(row => record(row) && row.version === item.selectedVersion);
}
function badResponse(): never { throw new HotelGuestRegisterApiError(200, "REGISTER_RESPONSE_INVALID"); }
function matchScope(payload: Record<string, unknown>, scope: RegisterScope) {
  if (payload.organizationId !== scope.organizationId || payload.hotelId !== scope.hotelId) {
    throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
  }
}

export function createHotelGuestRegisterApi(base: string) {
  const baseUrl = base.replace(/\/+$/, "");
  const path = (scope: RegisterScope, audience: "owner" | "admin", suffix = "") =>
    `${baseUrl}${audience === "owner" ? "/api/dashboard/hotels" : "/api/internal/admin/hotel-setups"}/${encodeURIComponent(scope.hotelId)}/guest-register${suffix}`;
  async function request(scope: RegisterScope, audience: "owner" | "admin", suffix = "", init: RequestInit = {}) {
    const response = await fetch(path(scope, audience, suffix), { ...init, credentials: "include", cache: "no-store",
      headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) } });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !record(payload) || payload.ok !== true) {
      throw new HotelGuestRegisterApiError(response.status, record(payload) && typeof payload.error === "string" ? payload.error : "REGISTER_RESPONSE_INVALID");
    }
    matchScope(payload, scope);
    return payload;
  }
  async function list(scope: RegisterScope, audience: "owner" | "admin", cursor: string | null, signal?: AbortSignal): Promise<RegisterList> {
    const query = new URLSearchParams({ limit: "25" }); if (cursor) query.set("cursor", cursor);
    const payload = await request(scope, audience, `?${query}`, { signal });
    if (!Array.isArray(payload.items) || !payload.items.every(summary) || !nullableString(payload.nextCursor)) badResponse();
    return { ...scope, items: payload.items, nextCursor: payload.nextCursor };
  }
  function result(payload: Record<string, unknown>, scope: RegisterScope, stayId?: string, version?: number): RegisterResult {
    if (!detail(payload.item, scope, stayId, version)) badResponse();
    return { ...scope, item: payload.item, ...(typeof payload.replayed === "boolean" ? { replayed: payload.replayed } : {}) };
  }
  return {
    listOwner: (scope: RegisterScope, cursor: string | null = null, signal?: AbortSignal) => list(scope, "owner", cursor, signal),
    listAdmin: (scope: RegisterScope, cursor: string | null = null, signal?: AbortSignal) => list(scope, "admin", cursor, signal),
    async read(scope: RegisterScope, stayId: string, version?: number, signal?: AbortSignal): Promise<RegisterResult> {
      const query = version === undefined ? "" : `?version=${encodeURIComponent(String(version))}`;
      return result(await request(scope, "owner", `/${encodeURIComponent(stayId)}${query}`, { signal }), scope, stayId, version);
    },
    async revise(scope: RegisterScope, stayId: string, command: RegisterRevision, signal?: AbortSignal): Promise<RegisterResult> {
      return result(await request(scope, "owner", `/${encodeURIComponent(stayId)}/revisions`, { method: "POST", signal, body: JSON.stringify(command) }), scope, stayId);
    },
    async lookup(scope: RegisterScope, reference: string, signal?: AbortSignal): Promise<RegisterScope & { reservation: RegisterReservation }> {
      const payload = await request(scope, "admin", `/reservation?reference=${encodeURIComponent(reference.trim())}`, { signal });
      const value = payload.reservation;
      if (!record(value) || !["id", "reference", "propertyId", "propertyName"].every(key => string(value[key])) || typeof value.guestName !== "string" ||
          !timestamp(value.checkIn) || !timestamp(value.checkOut) || !integer(value.occupantCount, 1) || !nullableString(value.existingStayId)) badResponse();
      return { ...scope, reservation: value as RegisterReservation };
    },
    async associate(scope: RegisterScope, command: RegisterAssociation, signal?: AbortSignal): Promise<RegisterResult> {
      const payload = result(await request(scope, "admin", "/associations", { method: "POST", signal, body: JSON.stringify(command) }), scope);
      if (payload.item.reservationId !== command.reservationId || payload.item.roomKey !== command.roomKey) badResponse();
      return payload;
    },
    async configure(scope: RegisterScope, stayId: string, command: { configVersion: number; isEnabled: boolean }, signal?: AbortSignal): Promise<RegisterResult> {
      return result(await request(scope, "admin", `/${encodeURIComponent(stayId)}`, { method: "PATCH", signal, body: JSON.stringify(command) }), scope, stayId);
    },
    async download(scope: RegisterScope, stayId: string, version: number, signal?: AbortSignal): Promise<{ blob: Blob; filename: string }> {
      if (!integer(version, 1)) badResponse();
      const response = await fetch(path(scope, "owner", `/${encodeURIComponent(stayId)}/export.csv?version=${version}`),
        { signal, credentials: "include", cache: "no-store", headers: { Accept: "text/csv" } });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        throw new HotelGuestRegisterApiError(response.status, record(payload) && typeof payload.error === "string" ? payload.error : "REGISTER_EXPORT_FAILED");
      }
      if (response.headers.get("X-Hotel-Id") !== scope.hotelId || response.headers.get("X-Organization-Id") !== scope.organizationId ||
          response.headers.get("X-Guest-Stay-Id") !== stayId || response.headers.get("X-Guest-Register-Version") !== String(version)) {
        throw new HotelGuestRegisterApiError(403, "REGISTER_RESPONSE_SCOPE_INVALID");
      }
      if (!/^text\/csv(?:;|$)/i.test(response.headers.get("Content-Type") ?? "")) badResponse();
      return { blob: await response.blob(), filename: `hotel-guest-register-${stayId.replace(/[^a-z0-9_-]/gi, "_")}-v${version}.csv` };
    },
  };
}
export type HotelGuestRegisterApi = ReturnType<typeof createHotelGuestRegisterApi>;
export const hotelGuestRegisterApi = createHotelGuestRegisterApi(import.meta.env.DEV ? String(import.meta.env.VITE_API_BASE || "http://localhost:3000") : "/backend");

export function formatRegisterDate(value: string, language: RegisterLanguage) {
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(language === "es" ? "es-PR" : "en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" }) : value;
}
export function isRegisterAccessError(error: unknown) { return error instanceof HotelGuestRegisterApiError && [401, 403, 404].includes(error.status); }

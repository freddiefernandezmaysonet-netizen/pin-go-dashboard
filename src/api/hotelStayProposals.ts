export type StayProposalLanguage = "es" | "en";
export type StayScope = { organizationId: string; hotelId: string };
export type StayConfiguration = {
  schemaVersion: 1; version: number; scope: StayScope; title: string; propertyType: "hotel"; currency: string; timezone: string;
  categories: { id: string; title: string; maxOccupancy: number }[];
  rooms: { id: string; categoryId: string; label: string }[];
  ratePlans: { id: string; categoryId: string; title: string; sellMode: "per_room"; occupancy: number }[];
};
export type StayRoom = { id: string; categoryId: string; ratePlanId: string; arrivalDate: string; departureDate: string; occupants: number };
export type StaySegment = StayRoom & { roomId: string | null };
export type StayPlan = {
  schemaVersion: 1; configurationVersion: number; scope: StayScope; bookingId: string; bookingVersion: number;
  logicalStays: { id: string; segments: StaySegment[] }[];
};
export type StayBookingView = {
  kind: "HOTEL_STAY_PLAN_ONLY"; managed: boolean; inventoryRevision: number;
  booking: { id: string; scope: StayScope; version: number; source: "DIRECT" | "OTA"; status: "CONFIRMED" | "CANCELLED"; rooms: StayRoom[] };
  plan: StayPlan;
};
type ChangeBase = { bookingId: string; expectedBookingVersion: number; logicalStayId: string };
export type StayChange = ChangeBase & (
  | { kind: "EXTEND_STAY"; departureDate: string; roomId?: string; ratePlanId?: string }
  | { kind: "MOVE_ROOM"; effectiveDate: string; roomId: string; ratePlanId: string }
);
export type StayQuoteLine = { id: string; description: string; kind: "CHARGE" | "CREDIT"; amountMinor: number };
export type StayQuote = {
  currency: "USD"; minorUnit: 2; lines: StayQuoteLine[]; amountDifferenceMinor: number;
  settlement: "PAYMENT_DUE" | "NO_CHARGE" | "CREDIT_DUE"; terms: string; noChargeReason: string | null;
  createdAt: string; expiresAt: string; fingerprint: string;
};
export type StayProposalStatus = "REQUESTED" | "QUOTED" | "APPROVED" | "WITHDRAWN";
export type StayEffectiveStatus = StayProposalStatus | "STALE" | "EXPIRED";
export type StayProposal = {
  schemaVersion: 1; scope: StayScope; id: string; bookingId: string; version: number; status: StayProposalStatus;
  change: StayChange & { requestId: string }; note: string; configurationVersion: number; baseInventoryRevision: number;
  beforePlan: StayPlan; afterPlan: StayPlan; quote: StayQuote | null;
  createdByUserId: string; createdAt: string; updatedByUserId: string; updatedAt: string; withdrawalReason: string | null;
};
export type StayProposalItem = { proposal: StayProposal; effectiveStatus: StayEffectiveStatus };
export type StayWorkspace = {
  kind: "HOTEL_STAY_PROPOSALS"; scope: StayScope; readiness: "READY" | "NOT_PROMOTED";
  inventoryRevision: number | null; configuration: StayConfiguration | null; bookings: StayBookingView[];
  nextBookingCursor: string | null; proposals: StayProposalItem[]; nextProposalCursor: string | null;
};
export type StayCreateCommand = { commandId: string; proposalId: string; change: StayChange; note: string };
export type StayQuoteCommand = { commandId: string; expectedVersion: number; lines: StayQuoteLine[]; validForMinutes: number; terms: string; noChargeReason?: string };
export type StayApproveCommand = { commandId: string; expectedVersion: number; quoteFingerprint: string };
export type StayWithdrawCommand = { commandId: string; expectedVersion: number; reason: string };
export type StayPreview = { scope: StayScope; inventoryRevision: number; change: StayChange & { requestId: string }; beforePlan: StayPlan; afterPlan: StayPlan; availabilityChanges: unknown[] };
export type StayMutationResult = { scope: StayScope; outcome: "APPLIED" | "REPLAYED"; appliedVersion: number; item: StayProposalItem };

export class HotelStayProposalsApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) { super(code); this.name = "HotelStayProposalsApiError"; this.status = status; this.code = code; }
}
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const id = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value);
const integer = (value: unknown, minimum = 0): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
const text = (value: unknown): value is string => typeof value === "string";
const nullableText = (value: unknown): value is string | null => value === null || text(value);
const stamp = (value: unknown): value is string => text(value) && Number.isFinite(Date.parse(value));
const hash = (value: unknown): value is string => text(value) && /^[a-f0-9]{64}$/.test(value);
function invalid(): never { throw new HotelStayProposalsApiError(502, "HOTEL_STAY_PROPOSALS_RESPONSE_INVALID"); }
export function assertStayScope(value: unknown, expected: StayScope): asserts value is StayScope {
  if (!record(value) || Object.keys(value).length !== 2 || value.organizationId !== expected.organizationId || value.hotelId !== expected.hotelId) {
    throw new HotelStayProposalsApiError(403, "HOTEL_STAY_PROPOSALS_SCOPE_INVALID");
  }
}
function date(value: unknown): value is string {
  return text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && stamp(value + "T12:00:00.000Z") && new Date(value + "T12:00:00.000Z").toISOString().slice(0, 10) === value;
}
function room(value: unknown): value is StayRoom {
  return record(value) && id(value.id) && id(value.categoryId) && id(value.ratePlanId) && date(value.arrivalDate) && date(value.departureDate) && value.arrivalDate < value.departureDate && integer(value.occupants, 1);
}
function plan(value: unknown, scope: StayScope, bookingId?: string): value is StayPlan {
  if (!record(value)) return false;
  assertStayScope(value.scope, scope);
  return value.schemaVersion === 1 && integer(value.configurationVersion, 1) && id(value.bookingId) &&
    (bookingId === undefined || value.bookingId === bookingId) && integer(value.bookingVersion, 1) && Array.isArray(value.logicalStays) &&
    value.logicalStays.every(stay => record(stay) && id(stay.id) && Array.isArray(stay.segments) && stay.segments.length > 0 &&
      stay.segments.every(segment => record(segment) && (segment.roomId === null || id(segment.roomId)) && room(segment)));
}
function configuration(value: unknown, scope: StayScope): value is StayConfiguration {
  if (!record(value)) return false;
  assertStayScope(value.scope, scope);
  if (value.schemaVersion !== 1 || value.propertyType !== "hotel" || !integer(value.version, 1) || !text(value.title) || !text(value.currency) || !text(value.timezone)) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value.timezone }); } catch { return false; }
  return Array.isArray(value.categories) && value.categories.every(row => record(row) && id(row.id) && text(row.title) && integer(row.maxOccupancy, 1)) &&
    Array.isArray(value.rooms) && value.rooms.every(row => record(row) && id(row.id) && id(row.categoryId) && text(row.label)) &&
    Array.isArray(value.ratePlans) && value.ratePlans.every(row => record(row) && id(row.id) && id(row.categoryId) && text(row.title) && row.sellMode === "per_room" && integer(row.occupancy, 1));
}
function booking(value: unknown, scope: StayScope): value is StayBookingView {
  if (!record(value) || !record(value.booking)) return false;
  assertStayScope(value.booking.scope, scope);
  const row = value.booking;
  return value.kind === "HOTEL_STAY_PLAN_ONLY" && typeof value.managed === "boolean" && integer(value.inventoryRevision) &&
    id(row.id) && integer(row.version, 1) && ["DIRECT", "OTA"].includes(String(row.source)) && ["CONFIRMED", "CANCELLED"].includes(String(row.status)) &&
    Array.isArray(row.rooms) && row.rooms.every(room) && plan(value.plan, scope, row.id) && value.plan.bookingVersion === row.version;
}
function change(value: unknown): value is StayChange & { requestId: string } {
  if (!record(value) || !id(value.bookingId) || !id(value.logicalStayId) || !id(value.requestId) || !integer(value.expectedBookingVersion, 1)) return false;
  return value.kind === "EXTEND_STAY" ? date(value.departureDate) && (value.roomId === undefined || id(value.roomId)) && (value.ratePlanId === undefined || id(value.ratePlanId)) :
    value.kind === "MOVE_ROOM" && date(value.effectiveDate) && id(value.roomId) && id(value.ratePlanId);
}
function quote(value: unknown): value is StayQuote {
  if (!record(value) || value.currency !== "USD" || value.minorUnit !== 2 || !Array.isArray(value.lines) || value.lines.length < 1 || value.lines.length > 30 ||
      !value.lines.every(line => record(line) && id(line.id) && text(line.description) && line.description.length > 0 && ["CHARGE", "CREDIT"].includes(String(line.kind)) && integer(line.amountMinor)) ||
      typeof value.amountDifferenceMinor !== "number" || !Number.isSafeInteger(value.amountDifferenceMinor) || !text(value.terms) || !nullableText(value.noChargeReason) ||
      !stamp(value.createdAt) || !stamp(value.expiresAt) || Date.parse(value.expiresAt) <= Date.parse(value.createdAt) || !hash(value.fingerprint)) return false;
  const lines = value.lines as StayQuoteLine[];
  const total = lines.reduce((sum, line) => sum + (line.kind === "CREDIT" ? -1n : 1n) * BigInt(line.amountMinor), 0n);
  return new Set(lines.map(line => line.id)).size === lines.length && total === BigInt(value.amountDifferenceMinor) &&
    value.settlement === (total > 0n ? "PAYMENT_DUE" : total < 0n ? "CREDIT_DUE" : "NO_CHARGE") && (total !== 0n || Boolean(value.noChargeReason?.trim()));
}
function proposalItem(value: unknown, scope: StayScope, proposalId?: string): value is StayProposalItem {
  if (!record(value) || !record(value.proposal)) return false;
  const item = value.proposal;
  assertStayScope(item.scope, scope);
  return item.schemaVersion === 1 && id(item.id) && (proposalId === undefined || item.id === proposalId) && id(item.bookingId) && integer(item.version, 1) &&
    ["REQUESTED", "QUOTED", "APPROVED", "WITHDRAWN"].includes(String(item.status)) &&
    ["REQUESTED", "QUOTED", "APPROVED", "WITHDRAWN", "STALE", "EXPIRED"].includes(String(value.effectiveStatus)) &&
    change(item.change) && item.change.bookingId === item.bookingId && text(item.note) && integer(item.configurationVersion, 1) && integer(item.baseInventoryRevision) &&
    plan(item.beforePlan, scope, item.bookingId) && plan(item.afterPlan, scope, item.bookingId) && (item.quote === null || quote(item.quote)) &&
    id(item.createdByUserId) && id(item.updatedByUserId) && stamp(item.createdAt) && stamp(item.updatedAt) && nullableText(item.withdrawalReason);
}

export function createHotelStayProposalsApi(base: string) {
  const baseUrl = base.replace(/\/+$/, "");
  async function request(scope: StayScope, suffix: string, init: RequestInit = {}) {
    const expected = { organizationId: scope.organizationId, hotelId: scope.hotelId };
    const response = await fetch(baseUrl + "/api/dashboard/hotels/" + encodeURIComponent(expected.hotelId) + "/stay-proposals" + suffix, {
      ...init, credentials: "include", cache: "no-store", headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) },
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !record(payload) || payload.ok !== true) {
      throw new HotelStayProposalsApiError(response.ok ? 502 : response.status, record(payload) && text(payload.error) ? payload.error : "HOTEL_STAY_PROPOSALS_RESPONSE_INVALID");
    }
    assertStayScope(payload.scope, expected);
    return payload;
  }
  function mutation(value: Record<string, unknown>, scope: StayScope, proposalId: string): StayMutationResult {
    if (!["APPLIED", "REPLAYED"].includes(String(value.outcome)) || !integer(value.appliedVersion, 1) || !proposalItem(value.item, scope, proposalId) || value.appliedVersion > value.item.proposal.version) invalid();
    return { scope: { ...scope }, outcome: value.outcome as StayMutationResult["outcome"], appliedVersion: value.appliedVersion, item: value.item };
  }
  async function update(scope: StayScope, proposalId: string, action: string, command: StayQuoteCommand | StayApproveCommand | StayWithdrawCommand, signal?: AbortSignal) {
    return mutation(await request(scope, "/" + encodeURIComponent(proposalId) + "/" + action, { method: "POST", signal, body: JSON.stringify(command) }), scope, proposalId);
  }
  return {
    async workspace(scope: StayScope, cursors: { bookingCursor?: string | null; proposalCursor?: string | null } = {}, signal?: AbortSignal): Promise<StayWorkspace> {
      const query = new URLSearchParams();
      if (cursors.bookingCursor) query.set("bookingCursor", cursors.bookingCursor);
      if (cursors.proposalCursor) query.set("proposalCursor", cursors.proposalCursor);
      const value = await request(scope, query.size ? "?" + query.toString() : "", { signal });
      if (value.kind !== "HOTEL_STAY_PROPOSALS" || !["READY", "NOT_PROMOTED"].includes(String(value.readiness)) ||
          !Array.isArray(value.bookings) || !value.bookings.every(row => booking(row, scope)) || !Array.isArray(value.proposals) || !value.proposals.every(row => proposalItem(row, scope)) ||
          !nullableText(value.nextBookingCursor) || !nullableText(value.nextProposalCursor)) invalid();
      if (value.readiness === "READY" ? !integer(value.inventoryRevision) || !configuration(value.configuration, scope) :
          value.inventoryRevision !== null || value.configuration !== null || value.bookings.length !== 0 || value.proposals.length !== 0) invalid();
      return value as unknown as StayWorkspace;
    },
    async preview(scope: StayScope, command: StayCreateCommand, signal?: AbortSignal): Promise<StayPreview> {
      const value = await request(scope, "/preview", { method: "POST", signal, body: JSON.stringify(command) });
      if (!integer(value.inventoryRevision) || !change(value.change) || !plan(value.beforePlan, scope, command.change.bookingId) || !plan(value.afterPlan, scope, command.change.bookingId) || !Array.isArray(value.availabilityChanges)) invalid();
      const echoed = value.change;
      if (echoed.kind !== command.change.kind || echoed.bookingId !== command.change.bookingId || echoed.logicalStayId !== command.change.logicalStayId || echoed.expectedBookingVersion !== command.change.expectedBookingVersion ||
          echoed.roomId !== command.change.roomId || echoed.ratePlanId !== command.change.ratePlanId ||
          (echoed.kind === "EXTEND_STAY" && command.change.kind === "EXTEND_STAY" ? echoed.departureDate !== command.change.departureDate :
            echoed.kind === "MOVE_ROOM" && command.change.kind === "MOVE_ROOM" && echoed.effectiveDate !== command.change.effectiveDate)) invalid();
      return value as unknown as StayPreview;
    },
    async create(scope: StayScope, command: StayCreateCommand, signal?: AbortSignal) {
      const result = mutation(await request(scope, "", { method: "POST", signal, body: JSON.stringify(command) }), scope, command.proposalId);
      if (result.item.proposal.bookingId !== command.change.bookingId) invalid();
      return result;
    },
    quote: (scope: StayScope, proposalId: string, command: StayQuoteCommand, signal?: AbortSignal) => update(scope, proposalId, "quote", command, signal),
    approve: (scope: StayScope, proposalId: string, command: StayApproveCommand, signal?: AbortSignal) => update(scope, proposalId, "approve", command, signal),
    withdraw: (scope: StayScope, proposalId: string, command: StayWithdrawCommand, signal?: AbortSignal) => update(scope, proposalId, "withdraw", command, signal),
  };
}
export type HotelStayProposalsApi = ReturnType<typeof createHotelStayProposalsApi>;
export const hotelStayProposalsApi = createHotelStayProposalsApi(import.meta.env.DEV ? String(import.meta.env.VITE_API_BASE || "http://localhost:3000") : "/backend");
export function isStayProposalAccessError(error: unknown) { return error instanceof HotelStayProposalsApiError && [401, 403, 404].includes(error.status); }
export function formatStayDate(value: string, language: StayProposalLanguage) {
  return new Date(value + "T12:00:00.000Z").toLocaleDateString(language === "es" ? "es-PR" : "en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
}
export function formatStayMoney(amountMinor: number | bigint, language: StayProposalLanguage) {
  const minor = BigInt(amountMinor), absolute = minor < 0n ? -minor : minor, whole = absolute / 100n;
  const displayWhole = minor < 0n ? (whole === 0n ? -0 : -whole) : whole;
  const fraction = String(absolute % 100n).padStart(2, "0");
  return new Intl.NumberFormat(language === "es" ? "es-PR" : "en-US", { style: "currency", currency: "USD" })
    .formatToParts(displayWhole).map(part => part.type === "fraction" ? fraction : part.value).join("");
}

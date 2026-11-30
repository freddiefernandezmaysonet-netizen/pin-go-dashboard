export type CommercialLanguage = "es" | "en";
export type HotelOfferInput = {
  currency: "USD";
  interval: "MONTH" | "YEAR";
  pricingModel: "FIXED" | "BASE_PLUS_ROOMS";
  fixedAmountMinor: number;
  baseAmountMinor: number;
  roomUnitAmountMinor: number;
  roomAllowance: number;
  recurringDiscountMinor: number;
  services: string[];
  oneTimeCharges: Array<{ label: string; amountMinor: number }>;
  termsText: string;
  validFrom: string | null;
  expiresAt: string | null;
  taxMode: "UNCONFIRMED" | "NONE" | "AUTOMATIC";
  taxBehavior: "EXCLUSIVE" | "INCLUSIVE";
};
export type HotelOffer = HotelOfferInput & {
  id: string; revision: number; version: number; status: string;
  snapshotHash: string | null;
  recurringSubtotalMinor: number; recurringAmountMinor: number;
  oneTimeTotalMinor: number; initialSubtotalMinor: number;
  acceptedAt: string | null; publishedAt: string | null; createdAt: string; updatedAt: string;
};
export type HotelCommercialContract = {
  id: string; status: string; stripeStatus: string | null;
  currentPeriodStart: string | null; currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean; lastInvoiceStatus: string | null;
  latestCheckout: { id: string; requestId: string; status: string; expiresAt: string | null } | null;
};
export type HotelCommercial = {
  hotel: { id: string; name: string; organizationId: string };
  draftOffer?: HotelOffer | null;
  currentOffer: HotelOffer | null;
  acceptedOffer: HotelOffer | null;
  history?: HotelOffer[];
  contract: HotelCommercialContract | null;
  capabilities: {
    canCreateDraft: boolean; canEditDraft: boolean; canPublish: boolean; canWithdraw: boolean;
    canAccept: boolean; canCheckout: boolean; canPortal: boolean; canReconcile: boolean; billingEnabled: boolean; automaticTaxReady: boolean;
    blockReason: string | null; amendmentsSupported: false;
  };
};
export class HotelCommercialApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: unknown[];
  constructor(status: number, code: string, issues: unknown[] = []) {
    super(code); this.name = "HotelCommercialApiError"; this.status = status; this.code = code; this.issues = issues;
  }
}
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
const nullableText = (value: unknown) => value === null || typeof value === "string";
const nullableDate = (value: unknown) => value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
const date = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
function validOffer(value: unknown): value is HotelOffer {
  return record(value) && typeof value.id === "string" && integer(value.revision) && Number(value.revision) > 0 && integer(value.version) && Number(value.version) > 0 &&
    ["DRAFT", "PUBLISHED", "ACCEPTED", "WITHDRAWN", "SUPERSEDED"].includes(String(value.status)) &&
    value.currency === "USD" && ["MONTH", "YEAR"].includes(String(value.interval)) && ["FIXED", "BASE_PLUS_ROOMS"].includes(String(value.pricingModel)) &&
    ["UNCONFIRMED", "NONE", "AUTOMATIC"].includes(String(value.taxMode)) && ["EXCLUSIVE", "INCLUSIVE"].includes(String(value.taxBehavior)) &&
    (value.snapshotHash === null || (typeof value.snapshotHash === "string" && /^[a-f0-9]{64}$/.test(value.snapshotHash))) && typeof value.termsText === "string" &&
    ["fixedAmountMinor", "baseAmountMinor", "roomUnitAmountMinor", "roomAllowance", "recurringDiscountMinor", "recurringSubtotalMinor", "recurringAmountMinor", "oneTimeTotalMinor", "initialSubtotalMinor"].every(key => integer(value[key]) && Number(value[key]) <= 99999999) && Number(value.roomAllowance) <= 500 &&
    Array.isArray(value.services) && value.services.every(item => typeof item === "string") && Array.isArray(value.oneTimeCharges) &&
    value.oneTimeCharges.every(item => record(item) && typeof item.label === "string" && integer(item.amountMinor) && Number(item.amountMinor) <= 99999999) &&
    ["validFrom", "expiresAt", "acceptedAt", "publishedAt"].every(key => nullableDate(value[key])) && date(value.createdAt) && date(value.updatedAt);
}
function validContract(value: unknown): value is HotelCommercialContract | null {
  return value === null || (record(value) && typeof value.id === "string" && ["AWAITING_PAYMENT", "ACTIVE", "PAST_DUE", "CANCELED", "REQUIRES_REVIEW"].includes(String(value.status)) && nullableText(value.stripeStatus) &&
    nullableDate(value.currentPeriodStart) && nullableDate(value.currentPeriodEnd) && typeof value.cancelAtPeriodEnd === "boolean" && nullableText(value.lastInvoiceStatus) &&
    (value.latestCheckout === null || (record(value.latestCheckout) && typeof value.latestCheckout.id === "string" && typeof value.latestCheckout.requestId === "string" &&
      ["CREATING", "OPEN", "COMPLETED", "EXPIRED", "REQUIRES_RECONCILIATION"].includes(String(value.latestCheckout.status)) && nullableDate(value.latestCheckout.expiresAt))));
}
function validCommercial(value: unknown): value is HotelCommercial {
  if (!record(value) || !record(value.hotel) || typeof value.hotel.id !== "string" || typeof value.hotel.name !== "string" || typeof value.hotel.organizationId !== "string" ||
    !(value.currentOffer === null || (validOffer(value.currentOffer) && value.currentOffer.status === "PUBLISHED" && value.currentOffer.snapshotHash)) ||
    !(value.acceptedOffer === null || (validOffer(value.acceptedOffer) && value.acceptedOffer.status === "ACCEPTED" && value.acceptedOffer.snapshotHash)) || !validContract(value.contract) || !record(value.capabilities)) return false;
  if (value.draftOffer !== undefined && value.draftOffer !== null && !(validOffer(value.draftOffer) && value.draftOffer.status === "DRAFT")) return false;
  if (value.history !== undefined && (!Array.isArray(value.history) || !value.history.every(validOffer))) return false;
  const capabilities = value.capabilities;
  return ["canCreateDraft", "canEditDraft", "canPublish", "canWithdraw", "canAccept", "canCheckout", "canPortal", "canReconcile", "billingEnabled", "automaticTaxReady"].every(key => typeof capabilities[key] === "boolean") &&
    nullableText(capabilities.blockReason) && capabilities.amendmentsSupported === false;
}
function validStripeUrl(value: unknown, host: string): value is string {
  if (typeof value !== "string") return false;
  try { const url = new URL(value); return url.protocol === "https:" && url.hostname === host && !url.port && !url.username && !url.password; }
  catch { return false; }
}
export type HotelOfferCommand = { requestId: string; offer: HotelOfferInput };
export type HotelOfferVersionCommand = { requestId: string; version: number };
export type HotelOfferAcceptance = HotelOfferVersionCommand & { offerId: string; snapshotHash: string; accepted: true };
export type HotelCheckoutCommand = HotelOfferVersionCommand & { offerId: string; snapshotHash: string; language: CommercialLanguage };
export function createHotelCommercialApi(base: string) {
  const root = base.replace(/\/+$/, "");
  const admin = (id: string) => `/api/internal/admin/hotel-setups/${encodeURIComponent(id)}/commercial`;
  const owner = (id: string) => `/api/dashboard/hotels/${encodeURIComponent(id)}/commercial`;
  async function request(path: string, init: RequestInit = {}) {
    const response = await fetch(root + path, { ...init, credentials: "include", cache: "no-store", headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) } });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !record(payload) || payload.ok !== true) throw new HotelCommercialApiError(response.status,
      record(payload) && typeof payload.error === "string" ? payload.error : "HOTEL_COMMERCIAL_RESPONSE_INVALID", record(payload) && Array.isArray(payload.issues) ? payload.issues : []);
    return payload;
  }
  async function commercial(path: string, id: string, init: RequestInit = {}): Promise<HotelCommercial> {
    const payload = await request(path, init);
    if (!validCommercial(payload.commercial) || payload.commercial.hotel.id !== id) throw new HotelCommercialApiError(200, "HOTEL_COMMERCIAL_RESPONSE_INVALID");
    return payload.commercial;
  }
  const command = (body: unknown, signal?: AbortSignal, method = "POST") => ({ method, signal, body: JSON.stringify(body) });
  return {
    readAdmin: (id: string, signal?: AbortSignal) => commercial(admin(id), id, { signal }),
    readOwner: (id: string, signal?: AbortSignal) => commercial(owner(id), id, { signal }),
    createDraft: (id: string, body: HotelOfferCommand, signal?: AbortSignal) => commercial(`${admin(id)}/offers`, id, command(body, signal)),
    updateDraft: (id: string, offerId: string, body: HotelOfferCommand & { version: number }, signal?: AbortSignal) => commercial(`${admin(id)}/offers/${encodeURIComponent(offerId)}`, id, command(body, signal, "PUT")),
    publish: (id: string, offerId: string, body: HotelOfferVersionCommand, signal?: AbortSignal) => commercial(`${admin(id)}/offers/${encodeURIComponent(offerId)}/publish`, id, command(body, signal)),
    withdraw: (id: string, offerId: string, body: HotelOfferVersionCommand, signal?: AbortSignal) => commercial(`${admin(id)}/offers/${encodeURIComponent(offerId)}/withdraw`, id, command(body, signal)),
    accept: (id: string, body: HotelOfferAcceptance, signal?: AbortSignal) => commercial(`${owner(id)}/accept`, id, command(body, signal)),
    async checkout(id: string, body: HotelCheckoutCommand, signal?: AbortSignal): Promise<{ url: string; attemptId: string }> {
      const payload = await request(`${owner(id)}/checkout`, command(body, signal));
      if (!validStripeUrl(payload.url, "checkout.stripe.com") || typeof payload.attemptId !== "string") throw new HotelCommercialApiError(200, "HOTEL_COMMERCIAL_RESPONSE_INVALID");
      return { url: payload.url, attemptId: payload.attemptId };
    },
    reconcile: (id: string, signal?: AbortSignal) => commercial(`${owner(id)}/reconcile`, id, command({}, signal)),
    async portal(id: string, language: CommercialLanguage, signal?: AbortSignal): Promise<{ url: string }> {
      const payload = await request(`${owner(id)}/portal`, command({ language }, signal));
      if (!validStripeUrl(payload.url, "billing.stripe.com")) throw new HotelCommercialApiError(200, "HOTEL_COMMERCIAL_RESPONSE_INVALID");
      return { url: payload.url };
    },
  };
}
export type HotelCommercialApi = ReturnType<typeof createHotelCommercialApi>;
export const hotelCommercialApi = createHotelCommercialApi(import.meta.env.DEV ? String(import.meta.env.VITE_API_BASE || "http://localhost:3000") : "/backend");

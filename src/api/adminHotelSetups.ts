export type HotelSetupStatus = "PREPARING" | "PENDING_CONNECTIONS";
export type HotelSetupOrganization = { id: string; name: string; slug: string | null };
export type HotelSetupProfile = {
  name: string;
  address1?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  postalCode?: string | null;
  timezone?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
};
export type HotelSetupCategory = { key: string; name: string; capacity: number };
export type HotelSetupRoom = { key: string; label: string; categoryKey: string; floor?: string | null };
export type HotelSetupIssue = { field: string; code: string; message: string };
export type HotelSetupStructure = {
  profile: HotelSetupProfile;
  categories: HotelSetupCategory[];
  rooms: HotelSetupRoom[];
};
export type HotelSetupItem = HotelSetupStructure & {
  id: string;
  organization: HotelSetupOrganization;
  status: HotelSetupStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  validationIssues: HotelSetupIssue[];
  activity: Array<{
    version: number;
    action: "CREATED" | "UPDATED" | "STRUCTURE_SUBMITTED" | "OWNER_INVITATION_CREATED" | "OWNER_INVITATION_REVOKED";
    actorUserId: string;
    actorName: string;
    createdAt: string;
  }>;
};
export type HotelSetupSummary = {
  id: string;
  name: string;
  organization: HotelSetupOrganization;
  status: HotelSetupStatus;
  version: number;
  categoryCount: number;
  roomCount: number;
  updatedAt: string;
};
export type CreateHotelSetup = HotelSetupStructure & {
  clientRequestId: string;
  organization: { id: string } | { name: string };
};
export type UpdateHotelSetup = HotelSetupStructure & { version: number };
export type HotelOwnerAccess = {
  state: "NOT_READY" | "INVITABLE" | "PENDING" | "EXPIRED" | "REVOKED" | "HAS_ACCESS" | "ACCOUNT_CONFLICT";
  email: string | null;
  reason?: "OTHER_ORGANIZATION" | "INACTIVE" | "ROLE_MISMATCH";
  invitation?: { id: string; expiresAt: string; createdAt: string; acceptedAt: string | null; revokedAt: string | null };
};

export class HotelSetupApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: HotelSetupIssue[];
  constructor(status: number, code: string, issues: HotelSetupIssue[] = []) {
    super(code);
    this.name = "HotelSetupApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function organization(value: unknown): value is HotelSetupOrganization {
  return record(value) && typeof value.id === "string" && typeof value.name === "string" &&
    (value.slug === null || typeof value.slug === "string");
}
function status(value: unknown): value is HotelSetupStatus {
  return value === "PREPARING" || value === "PENDING_CONNECTIONS";
}
function issue(value: unknown): value is HotelSetupIssue {
  return record(value) && typeof value.field === "string" && typeof value.code === "string" && typeof value.message === "string";
}
function ownerAccess(value: unknown): value is HotelOwnerAccess {
  return record(value) && ["NOT_READY", "INVITABLE", "PENDING", "EXPIRED", "REVOKED", "HAS_ACCESS", "ACCOUNT_CONFLICT"].includes(String(value.state)) &&
    (typeof value.email === "string" || value.email === null);
}
function validItem(value: unknown): value is HotelSetupItem {
  return record(value) && typeof value.id === "string" && organization(value.organization) &&
    record(value.profile) && typeof value.profile.name === "string" && status(value.status) &&
    Number.isInteger(value.version) && Array.isArray(value.categories) && Array.isArray(value.rooms) &&
    Array.isArray(value.validationIssues);
}

export function createAdminHotelSetupsApi(base: string) {
  const root = `${base.replace(/\/+$/, "")}/api/internal/admin/hotel-setups`;
  async function request(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    const response = await fetch(root + path, {
      ...init,
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !record(payload) || payload.ok !== true) {
      throw new HotelSetupApiError(
        response.status,
        record(payload) && typeof payload.error === "string" ? payload.error : "HOTEL_SETUP_RESPONSE_INVALID",
        record(payload) && Array.isArray(payload.issues) ? payload.issues.filter(issue) : [],
      );
    }
    return payload;
  }
  async function item(path: string, init: RequestInit = {}): Promise<HotelSetupItem> {
    const payload = await request(path, init);
    if (!validItem(payload.item)) throw new HotelSetupApiError(200, "HOTEL_SETUP_RESPONSE_INVALID");
    return payload.item;
  }
  return {
    async list(cursor: string | null, signal?: AbortSignal) {
      const query = new URLSearchParams({ limit: "25" });
      if (cursor) query.set("cursor", cursor);
      const payload = await request(`?${query}`, { signal });
      if (!Array.isArray(payload.items) || !payload.items.every(value => record(value) &&
          typeof value.id === "string" && typeof value.name === "string" && organization(value.organization) &&
          status(value.status) && Number.isInteger(value.roomCount) && Number.isInteger(value.categoryCount)) ||
          (payload.nextCursor !== null && typeof payload.nextCursor !== "string")) {
        throw new HotelSetupApiError(200, "HOTEL_SETUP_RESPONSE_INVALID");
      }
      return { items: payload.items as HotelSetupSummary[], nextCursor: payload.nextCursor as string | null };
    },
    async organizations(query: string, signal?: AbortSignal): Promise<HotelSetupOrganization[]> {
      const payload = await request(`/organizations?query=${encodeURIComponent(query.trim())}`, { signal });
      if (!Array.isArray(payload.items) || !payload.items.every(organization)) {
        throw new HotelSetupApiError(200, "HOTEL_SETUP_RESPONSE_INVALID");
      }
      return payload.items;
    },
    read: (id: string, signal?: AbortSignal) => item(`/${encodeURIComponent(id)}`, { signal }),
    create: (command: CreateHotelSetup, signal?: AbortSignal) => item("", {
      method: "POST", signal, body: JSON.stringify(command),
    }),
    update: (id: string, command: UpdateHotelSetup, signal?: AbortSignal) => item(`/${encodeURIComponent(id)}`, {
      method: "PUT", signal, body: JSON.stringify(command),
    }),
    submit: (id: string, version: number, signal?: AbortSignal) => item(`/${encodeURIComponent(id)}/submit-structure`, {
      method: "POST", signal, body: JSON.stringify({ version }),
    }),
    async ownerAccess(id: string, signal?: AbortSignal): Promise<HotelOwnerAccess> {
      const payload = await request(`/${encodeURIComponent(id)}/owner-access`, { signal });
      if (!ownerAccess(payload.access)) throw new HotelSetupApiError(200, "HOTEL_SETUP_RESPONSE_INVALID");
      return payload.access;
    },
    async inviteOwner(id: string, version: number, signal?: AbortSignal): Promise<{ item: HotelSetupItem; access: HotelOwnerAccess; token: string }> {
      const payload = await request(`/${encodeURIComponent(id)}/owner-invitations`, { method: "POST", signal, body: JSON.stringify({ version }) });
      if (!validItem(payload.item) || !ownerAccess(payload.access) || typeof payload.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(payload.token)) {
        throw new HotelSetupApiError(200, "HOTEL_SETUP_RESPONSE_INVALID");
      }
      return { item: payload.item, access: payload.access, token: payload.token };
    },
    async revokeOwnerInvitation(id: string, invitationId: string, version: number, signal?: AbortSignal): Promise<{ item: HotelSetupItem; access: HotelOwnerAccess }> {
      const payload = await request(`/${encodeURIComponent(id)}/owner-invitations/${encodeURIComponent(invitationId)}/revoke`, { method: "POST", signal, body: JSON.stringify({ version }) });
      if (!validItem(payload.item) || !ownerAccess(payload.access)) throw new HotelSetupApiError(200, "HOTEL_SETUP_RESPONSE_INVALID");
      return { item: payload.item, access: payload.access };
    },
  };
}

export type AdminHotelSetupsApi = ReturnType<typeof createAdminHotelSetupsApi>;

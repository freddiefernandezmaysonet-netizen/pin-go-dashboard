export type HotelSummary = {
  id: string; name: string; status: "PREPARING" | "PENDING_CONNECTIONS";
  categoryCount: number; roomCount: number; updatedAt: string;
};
export type OwnerHotel = {
  id: string; organization: { id: string; name: string };
  profile: { name: string; address1: string | null; city: string | null; region: string | null;
    country: string | null; postalCode: string | null; timezone: string | null; checkInTime: string | null; checkOutTime: string | null };
  categories: Array<{ key: string; name: string; capacity: number }>;
  rooms: Array<{ key: string; label: string; categoryKey: string; floor: string | null }>;
  status: HotelSummary["status"]; updatedAt: string;
};
export class HotelsApiError extends Error {
  readonly status: number;
  constructor(status: number) { super("Hotel workspace request failed"); this.name = "HotelsApiError"; this.status = status; }
}
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isStatus = (value: unknown) => value === "PREPARING" || value === "PENDING_CONNECTIONS";
export function createHotelsApi(base: string) {
  const root = `${base.replace(/\/+$/, "")}/api/dashboard/hotels`;
  async function request(path: string, signal?: AbortSignal) {
    const response = await fetch(root + path, { credentials: "include", cache: "no-store", signal, headers: { Accept: "application/json" } });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !isRecord(payload) || payload.ok !== true) throw new HotelsApiError(response.status);
    return payload;
  }
  return {
    async list(cursor: string | null, signal?: AbortSignal): Promise<{ items: HotelSummary[]; nextCursor: string | null }> {
      const query = new URLSearchParams({ limit: "25" }); if (cursor) query.set("cursor", cursor);
      const payload = await request(`?${query}`, signal);
      if (!Array.isArray(payload.items) || !payload.items.every(value => isRecord(value) && typeof value.id === "string" && typeof value.name === "string" &&
          isStatus(value.status) && Number.isInteger(value.categoryCount) && Number.isInteger(value.roomCount)) ||
          !(payload.nextCursor === null || typeof payload.nextCursor === "string")) throw new HotelsApiError(200);
      return { items: payload.items as HotelSummary[], nextCursor: payload.nextCursor as string | null };
    },
    async read(id: string, signal?: AbortSignal): Promise<OwnerHotel> {
      const { item } = await request(`/${encodeURIComponent(id)}`, signal);
      if (!isRecord(item) || typeof item.id !== "string" || !isRecord(item.organization) || typeof item.organization.name !== "string" ||
          !isRecord(item.profile) || typeof item.profile.name !== "string" || !isStatus(item.status) || !Array.isArray(item.categories) || !Array.isArray(item.rooms)) {
        throw new HotelsApiError(200);
      }
      return item as OwnerHotel;
    },
  };
}
export type HotelsApi = ReturnType<typeof createHotelsApi>;

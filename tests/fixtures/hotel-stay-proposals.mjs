export const scope = { organizationId: "org-one", hotelId: "hotel-one" };
export const stamp = "2026-12-01T12:00:00.000Z";
export function configuration(context = scope) {
  return { schemaVersion: 1, version: 1, scope: { ...context }, title: "Hotel de prueba", propertyType: "hotel", currency: "USD", timezone: "America/Puerto_Rico",
    categories: [{ id: "standard", title: "Doble estándar", maxOccupancy: 2 }, { id: "suite", title: "Suite", maxOccupancy: 4 }],
    rooms: [{ id: "room101", categoryId: "standard", label: "101" }, { id: "room102", categoryId: "standard", label: "102" }, { id: "room201", categoryId: "suite", label: "201" }],
    ratePlans: [{ id: "standard-flex", categoryId: "standard", title: "Flexible · Doble", sellMode: "per_room", occupancy: 2 }, { id: "suite-flex", categoryId: "suite", title: "Flexible · Suite", sellMode: "per_room", occupancy: 4 }] };
}
export function booking(context = scope, overrides = {}) {
  const logicalStays = [{ id: "stay-a", segments: [
    { id: "segment-a1", categoryId: "standard", ratePlanId: "standard-flex", arrivalDate: "2026-12-01", departureDate: "2026-12-03", occupants: 2, roomId: "room101" },
    { id: "segment-a2", categoryId: "standard", ratePlanId: "standard-flex", arrivalDate: "2026-12-03", departureDate: "2026-12-05", occupants: 2, roomId: "room102" },
  ] }, { id: "stay-b", segments: [
    { id: "segment-b1", categoryId: "suite", ratePlanId: "suite-flex", arrivalDate: "2026-12-01", departureDate: "2026-12-05", occupants: 3, roomId: "room201" },
  ] }];
  const row = { id: "booking-direct", scope: { ...context }, version: 3, source: "DIRECT", status: "CONFIRMED", rooms: logicalStays.flatMap(stay => stay.segments.map(({ roomId: _room, ...room }) => room)), ...overrides };
  return { kind: "HOTEL_STAY_PLAN_ONLY", managed: true, inventoryRevision: 10, booking: row,
    plan: { schemaVersion: 1, configurationVersion: 1, scope: { ...context }, bookingId: row.id, bookingVersion: row.version, logicalStays } };
}
export function command(overrides = {}) {
  return { commandId: "command-create", proposalId: "proposal-one", note: "Solicitada en recepción", change: { kind: "EXTEND_STAY", bookingId: "booking-direct", expectedBookingVersion: 3, logicalStayId: "stay-a", departureDate: "2026-12-08" }, ...overrides };
}
export function preview(body = command(), context = scope) {
  const beforePlan = booking(context, { id: body.change.bookingId }).plan, afterPlan = structuredClone(beforePlan);
  afterPlan.bookingVersion++;
  const stay = afterPlan.logicalStays.find(row => row.id === body.change.logicalStayId), last = stay.segments.at(-1);
  if (body.change.kind === "EXTEND_STAY") {
    if (body.change.roomId) stay.segments.push({ ...last, id: "segment-extension", arrivalDate: last.departureDate, departureDate: body.change.departureDate,
      roomId: body.change.roomId, ratePlanId: body.change.ratePlanId, categoryId: configuration(context).rooms.find(row => row.id === body.change.roomId).categoryId });
    else last.departureDate = body.change.departureDate;
  } else { last.roomId = body.change.roomId; last.ratePlanId = body.change.ratePlanId; last.arrivalDate = body.change.effectiveDate; }
  return { scope: { ...context }, inventoryRevision: 10, change: { ...body.change, requestId: "server-change-request" }, beforePlan, afterPlan, availabilityChanges: [] };
}
export function quote(overrides = {}) {
  return { currency: "USD", minorUnit: 2, lines: [{ id: "line-one", description: "Noches adicionales", kind: "CHARGE", amountMinor: 12000 }],
    amountDifferenceMinor: 12000, settlement: "PAYMENT_DUE", terms: "Condiciones acordadas para el cambio.", noChargeReason: null,
    createdAt: stamp, expiresAt: "2099-12-01T13:00:00.000Z", fingerprint: "a".repeat(64), ...overrides };
}
export function proposal(overrides = {}, context = scope) {
  const body = command(), checked = preview(body, context);
  return { schemaVersion: 1, scope: { ...context }, id: body.proposalId, bookingId: body.change.bookingId, version: 1, status: "REQUESTED", change: checked.change,
    note: body.note, configurationVersion: 1, baseInventoryRevision: 10, beforePlan: checked.beforePlan, afterPlan: checked.afterPlan, quote: null,
    createdByUserId: "owner-one", createdAt: stamp, updatedByUserId: "owner-one", updatedAt: stamp, withdrawalReason: null, ...overrides };
}
export function workspace(context = scope, overrides = {}) {
  return { kind: "HOTEL_STAY_PROPOSALS", scope: { ...context }, readiness: "READY", inventoryRevision: 10, configuration: configuration(context),
    bookings: [booking(context), booking(context, { id: "booking-channel", source: "OTA" })], nextBookingCursor: null,
    proposals: [{ proposal: proposal({}, context), effectiveStatus: "REQUESTED" }], nextProposalCursor: null, ...overrides };
}
export function mutation(row, effectiveStatus = row.status, outcome = "APPLIED") {
  return { scope: { ...row.scope }, outcome, appliedVersion: row.version, item: { proposal: row, effectiveStatus } };
}

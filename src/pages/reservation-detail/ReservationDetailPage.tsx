import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { useParams, Link } from "react-router-dom";
import {
  getVisibleReservationProviderLabel,
  getVisibleReservationSourceLabel,
} from "../../lib/whiteLabel";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_BASE ||
  "https://api.pin-ngo.com";

type Passcode = {
  id: string;
  method: string;
  status: string;
  scheduledWindowEnded?: boolean;
  removalUnconfirmed?: boolean;
  removalRecoveryExhausted?: boolean;
  startsAt: string;
  endsAt: string;
  codeMasked: string | null;
  lock: {
    id: string;
    ttlockLockId: number;
    name: string | null;
    property: { id: string; name: string };
  };
};

type Nfc = {
  id: string;
  role: string;
  status: string;
  startsAt: string;
  endsAt: string;
  card: {
    id: string;
    label: string | null;
    ttlockCardId: number;
  };
};

type PricingAmenity = {
  id: string;
  name: string;
  amount: number;
  feeType: string;
  baseAmount: number;
  chargeMode: string;
  isSelected: boolean;
  description?: string | null;
};

type PricingTax = {
  id: string;
  name: string;
  amount: number;
  percentage: number;
};

type PricingBreakdown = {
  nights?: number | null;
  currency: string;
  nightlyRate?: number | null;
  nightlySubtotal?: number | null;
  cleaningFee: number;
  amenitiesTotal: number;
  taxesTotal: number;
  taxableSubtotal: number;
  totalAmount: number;
  totalAmountCents?: number;
  amenities?: PricingAmenity[];
  chargedAmenities?: PricingAmenity[];
  taxes?: PricingTax[];
};

type Reservation = {
  id: string;
  reservationNumber?: string | null;
  guestName: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  roomName?: string | null;
  checkIn: string;
  checkOut: string;
  operationalStatus: string;
  status?: string;
  paymentState?: "NONE" | "PAID" | "FAILED" | "PENDING" | "REFUNDED" | "PARTIALLY_REFUNDED";
  manualStripePayment?:boolean;
  manualStripeCancellation?:{disposition:string;refundState:string|null;amountDueCents:number;confirmedRefundCents?:number;pendingRefundCents?:number;disputedRefundCents?:number;operationsState:string}|null;
  totalAmount?: number | null;
  currency?: string | null;
  source?: string | null;
  externalProvider?: string | null;
  externalId?: string | null;
  selectedAmenityIds?: string[];
  pricingBreakdown?: PricingBreakdown | null;
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  propertyProtection?: {
    required: boolean;
    mode: string | null;
    maxDamageLiabilityAmount: number | null;
    cardOnFileStatus: string;
  };
  damageCase?: {
    id: string;
    status: string;
    requestedAmount: number;
    approvedAmount: number | null;
    currency: string;
    description: string;
    evidence: unknown;
    hostApprovedAt: string | null;
    guestNotifiedAt: string | null;
    guestResponse: "PENDING" | "ACKNOWLEDGED" | "ACCEPTED" | "DISPUTED";
    guestAcknowledgedAt: string | null;
    guestRespondedAt: string | null;
    guestResponseNote: string | null;
    guestResponseVersion: string | null;
    closedAt: string | null;
    closedReason: string | null;
    createdAt: string;
    updatedAt: string;
    paymentAuthorization: {
      id: string;
      amountMinor: number;
      currency: string;
      claimRevision: string;
      authorizedAt: string;
    } | null;
    paymentAttempt: {
      id: string;
      status: "PREPARED" | "PROCESSING" | "REQUIRES_ACTION" | "SUCCEEDED" | "FAILED" | "CANCELED";
      amountMinor: number;
      currency: string;
      providerStatus: string | null;
      failureCode: string | null;
      declineCode: string | null;
      failureMessage: string | null;
      firstAttemptedAt: string | null;
      lastAttemptedAt: string | null;
      succeededAt: string | null;
      failedAt: string | null;
    } | null;
  } | null;
  property?: { id: string; name: string; timezone?: string | null } | null;
  passcodes?: Passcode[];
  nfc?: Nfc[];
};

function fmt(d?: string | null, timezone?: string | null) {
  if (!d) return "—";
  const dt = new Date(d);

  if (isNaN(dt.getTime())) return d;

  try {
    return dt.toLocaleString(undefined, {
      timeZone: timezone || "UTC",
    });
  } catch {
    return dt.toLocaleString(undefined, {
      timeZone: "UTC",
    });
  }
}

function money(value?: number | null, currency = "usd") {
  const n = Number(value ?? 0);

  if (!Number.isFinite(n)) return "—";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function getReservationTotalAmount(reservation: Reservation) {
  const totalAmount = Number(reservation.totalAmount);

  if (Number.isFinite(totalAmount) && totalAmount > 0) {
    return totalAmount;
  }

  const pricingTotalAmount = Number(reservation.pricingBreakdown?.totalAmount);

  if (Number.isFinite(pricingTotalAmount) && pricingTotalAmount > 0) {
    return pricingTotalAmount;
  }

  return null;
}

function getReservationCurrency(reservation: Reservation) {
  return (
    reservation.currency ||
    reservation.pricingBreakdown?.currency ||
    "usd"
  );
}

function isHostCreatedManualReservation(reservation?: Reservation | null) {
  return (
    String(reservation?.source ?? "").trim().toUpperCase() === "MANUAL" &&
    String(reservation?.externalProvider ?? "").trim().toUpperCase() ===
      "PIN_GO_MANUAL"
  );
}

function getNightlyRatePresentation(reservation: Reservation) {
  const nightlyRate = reservation.pricingBreakdown?.nightlyRate;

  if (
    nightlyRate !== null &&
    nightlyRate !== undefined &&
    Number.isFinite(Number(nightlyRate))
  ) {
    return {
      title: "Nightly Rate",
      amount: Number(nightlyRate),
    };
  }

  if (!isHostCreatedManualReservation(reservation)) {
    return {
      title: "Nightly Rate",
      amount: null,
    };
  }

  const nightlySubtotal = reservation.pricingBreakdown?.nightlySubtotal;
  const nights = reservation.pricingBreakdown?.nights;

  if (
    nightlySubtotal === null ||
    nightlySubtotal === undefined ||
    nights === null ||
    nights === undefined ||
    !Number.isFinite(Number(nightlySubtotal)) ||
    !Number.isFinite(Number(nights)) ||
    Number(nights) <= 0
  ) {
    return {
      title: "Nightly Rate",
      amount: null,
    };
  }

  return {
    title: "Average Nightly Rate",
    amount: Number(nightlySubtotal) / Number(nights),
  };
}

function labelizeStatus(value?: string | null) {
  const v = String(value ?? "").trim().toUpperCase();
  if (!v) return "—";
  return v.replaceAll("_", " ");
}

function statusPill(value?: string | null) {
  const v = String(value ?? "").toUpperCase();

  let background = "#f3f4f6";
  let color = "#4b5563";
  let border = "1px solid #e5e7eb";

  if (v === "IN_HOUSE" || v === "ACTIVE") {
    background = "#ecfdf5";
    color = "#065f46";
    border = "1px solid #a7f3d0";
  } else if (v === "UPCOMING" || v === "PENDING") {
    background = "#eff6ff";
    color = "#1d4ed8";
    border = "1px solid #bfdbfe";
  } else if (v === "CHECKED_OUT" || v === "EXPIRED") {
    background = "#f3f4f6";
    color = "#4b5563";
    border = "1px solid #e5e7eb";
  } else if (v === "CANCELLED" || v === "FAILED") {
    background = "#fef2f2";
    color = "#991b1b";
    border = "1px solid #fecaca";
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "5px 10px",
        borderRadius: 999,
        background,
        color,
        border,
        fontSize: 12,
        fontWeight: 700,
      }}
    >
      {labelizeStatus(value)}
    </span>
  );
}

function cardStyle() {
  return {
    border: "1px solid #e5e7eb",
    borderRadius: 16,
    padding: 16,
    background: "#fff",
    boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
  } as const;
}

function sectionTitleStyle() {
  return {
    margin: 0,
    fontSize: 18,
    fontWeight: 700,
    color: "#111827",
  } as const;
}

function mutedStyle() {
  return {
    color: "#6b7280",
  } as const;
}

function Stat({ title, value }: { title: string; value: React.ReactNode }) {
  return (
    <div
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: 14,
        padding: 16,
        background: "#fff",
        boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
      }}
    >
      <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 8 }}>{title}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{value}</div>
    </div>
  );
}

const DAMAGE_CHECKOUT_MESSAGE = "You can document damage now. Approval and guest notification are available only after checkout. / Puedes documentar el daño ahora. La aprobación y notificación al huésped estarán disponibles después del checkout.";

const DAMAGE_PAYMENT_ERROR_MESSAGES: Record<string, string> = {
  PAYMENT_AUTHORIZATION_REQUIRED:
    "The guest must authorize the exact amount before collection. / El huésped debe autorizar el monto exacto antes del cobro.",
  GUEST_ACCEPTANCE_REQUIRED:
    "Guest acceptance is required before collection. / Se requiere la aceptación del huésped antes del cobro.",
  CASE_NOT_OPEN_FOR_PAYMENT:
    "This case is not open for payment. Refresh the reservation for the latest status. / Este caso no está disponible para cobro. Actualiza la reservación para ver el estado más reciente.",
  PAYMENT_REQUIRES_GUEST_ACTION:
    "Stripe requires additional guest authentication. No payment is recorded as completed. / Stripe requiere autenticación adicional del huésped. El pago no figura como completado.",
  PAYMENT_ATTEMPT_FAILED:
    "The payment attempt failed. Do not retry automatically; review the payment status. / El intento de pago falló. No lo reintentes automáticamente; revisa el estado del pago.",
  PAYMENT_ATTEMPT_CANCELED:
    "The payment attempt was canceled. No completed payment was recorded. / El intento de pago fue cancelado. No se registró un pago completado.",
  PAYMENT_PROVIDER_RESULT_UNCERTAIN:
    "Stripe's result is still uncertain. Wait for reconciliation before taking another action. / El resultado de Stripe aún es incierto. Espera la reconciliación antes de realizar otra acción.",
};

function isDamageCheckoutComplete(checkOut: string | undefined, now: number): boolean {
  const checkoutTime = checkOut ? Date.parse(checkOut) : NaN;
  return Number.isFinite(checkoutTime) && Number.isFinite(now) && now > checkoutTime;
}

function getDamagePaymentPresentation(
  damageCase: Reservation["damageCase"],
  checkoutComplete: boolean
) {
  const attemptStatus = damageCase?.paymentAttempt?.status ?? null;
  if (damageCase?.status === "CHARGED" || attemptStatus === "SUCCEEDED")
    return { state: "SUCCEEDED", canCharge: false, canCloseWithoutCharge: false } as const;
  if (attemptStatus === "PREPARED" || attemptStatus === "PROCESSING")
    return { state: "PROCESSING", canCharge: false, canCloseWithoutCharge: false } as const;
  if (attemptStatus === "REQUIRES_ACTION")
    return { state: "REQUIRES_ACTION", canCharge: false, canCloseWithoutCharge: false } as const;
  if (attemptStatus === "FAILED" || attemptStatus === "CANCELED")
    return { state: attemptStatus, canCharge: false, canCloseWithoutCharge: true } as const;
  if (!checkoutComplete)
    return { state: "WAITING_CHECKOUT", canCharge: false, canCloseWithoutCharge: true } as const;
  if (damageCase?.status !== "GUEST_NOTIFIED")
    return { state: "WAITING_GUEST_NOTICE", canCharge: false, canCloseWithoutCharge: true } as const;
  if (damageCase.guestResponse !== "ACCEPTED")
    return { state: "WAITING_GUEST_ACCEPTANCE", canCharge: false, canCloseWithoutCharge: true } as const;
  if (!damageCase.paymentAuthorization)
    return { state: "WAITING_PAYMENT_AUTHORIZATION", canCharge: false, canCloseWithoutCharge: true } as const;
  return { state: "READY", canCharge: true, canCloseWithoutCharge: true } as const;
}

export function ReservationDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [savingContact, setSavingContact] = useState(false);
  const [contactMessage, setContactMessage] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancellationSubmitting, setCancellationSubmitting] = useState(false);
  const [cancellationError, setCancellationError] = useState<string | null>(null);
  const [cancellationNotice, setCancellationNotice] = useState<{
    tone: "success" | "warning";
    message: string;
  } | null>(null);
  const [damageDescription, setDamageDescription] = useState("");
  const [damageAmount, setDamageAmount] = useState("");
  const [damageEvidenceNotes, setDamageEvidenceNotes] = useState("");
  const [damageApprovedAmount, setDamageApprovedAmount] = useState("");
  const [damageCloseReason, setDamageCloseReason] = useState("");
  const [damageSubmitting, setDamageSubmitting] = useState(false);
  const [damageError, setDamageError] = useState<string | null>(null);
  const [damageNotice, setDamageNotice] = useState<string | null>(null);
  const [damageClock, setDamageClock] = useState(Date.now);
  const damageCheckoutComplete = isDamageCheckoutComplete(data?.checkOut, damageClock);
  const damagePayment = getDamagePaymentPresentation(
    data?.damageCase ?? null,
    damageCheckoutComplete
  );

  useEffect(() => {
    const timer = window.setInterval(() => setDamageClock(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setErr(null);

        const res = await fetch(`${API_BASE}/api/dashboard/reservations/${id}`, {
          credentials: "include",
        });

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(`API ${res.status}: ${text || res.statusText}`);
        }

        const json = (await res.json()) as Reservation;
        setGuestEmail(json.guestEmail ?? "");
        setGuestPhone(json.guestPhone ?? "");

        if (!cancelled) {
          setData(json);
        }
      } catch (e: any) {
        if (!cancelled) {
          setErr(String(e?.message ?? e));
          setData(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [id, refreshKey]);

  const passcodes = useMemo(() => data?.passcodes ?? [], [data]);
  const nfcCards = useMemo(() => data?.nfc ?? [], [data]);

  const reservationTotalPaid = data ? getReservationTotalAmount(data) : null;
  const reservationCurrency = data ? getReservationCurrency(data) : "usd";
  const reservationSource = data
    ? getVisibleReservationSourceLabel(data)
    : "—";
  const reservationProvider = data
    ? getVisibleReservationProviderLabel(data.externalProvider ?? "PIN_GO")
    : "—";
  const nightlyRatePresentation = data
    ? getNightlyRatePresentation(data)
    : { title: "Nightly Rate", amount: null };

  const canCancelManualReservation =
    String(data?.status ?? "").trim().toUpperCase() === "ACTIVE" &&
    String(data?.source ?? "").trim().toUpperCase() === "MANUAL" &&
    String(data?.externalProvider ?? "").trim().toUpperCase() ===
      "PIN_GO_MANUAL";

  function openCancellationDialog() {
    setCancellationReason("");
    setCancellationError(null);
    setCancellationNotice(null);
    setCancelDialogOpen(true);
  }

  function closeCancellationDialog() {
    if (cancellationSubmitting) return;

    setCancelDialogOpen(false);
    setCancellationError(null);
  }

  async function cancelManualReservation() {
    const reason = cancellationReason.trim();

    if (!reason) {
      setCancellationError("A cancellation reason is required.");
      return;
    }

    if (!id || !canCancelManualReservation || cancellationSubmitting) {
      return;
    }

    try {
      setCancellationSubmitting(true);
      setCancellationError(null);

      const response = await fetch(
        `${API_BASE}/api/dashboard/reservations/${id}/cancel-manual`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason }),
        }
      );
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        refund?:{state:string;amountCents:number|null};
        operationalFinalization?: {
          ok?: boolean;
        };
      } | null;

      if (!response.ok || payload?.ok !== true) {
        throw new Error(
          payload?.message || "Unable to cancel this manual reservation."
        );
      }

      const followUpNeedsAttention =
        payload.operationalFinalization?.ok === false;

      const refundPending=payload.refund&&payload.refund.state!=="SUCCEEDED"&&payload.refund.state!=="NO_REFUND";
      setCancellationNotice({
        tone: followUpNeedsAttention||refundPending ? "warning" : "success",
        message: refundPending ? "Reservation cancelled. Refund has not yet been confirmed by Stripe." : payload.refund?.state==="SUCCEEDED" ? "Reservation cancelled. Stripe confirmed the refund." : followUpNeedsAttention
          ? "Reservation cancelled. Some follow-up operations need attention in Mission Control."
          : "Manual reservation cancelled successfully.",
      });
      setCancelDialogOpen(false);
      setCancellationReason("");
      setRefreshKey((current) => current + 1);
    } catch (error: unknown) {
      setCancellationError(
        error instanceof Error
          ? error.message
          : "Unable to cancel this manual reservation."
      );
    } finally {
      setCancellationSubmitting(false);
    }
  }


  async function damageCaseRequest(
    path: string,
    body?: Record<string, unknown>
  ) {
    const response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;
    if (!response.ok || payload?.ok !== true) {
      if (payload?.error === "DAMAGE_CASE_CHECKOUT_REQUIRED") {
        setRefreshKey((current) => current + 1);
        throw new Error(DAMAGE_CHECKOUT_MESSAGE);
      }
      throw new Error(payload?.error || "Unable to update the damage case.");
    }
    return payload;
  }

  async function createDamageCase() {
    if (!id || damageSubmitting) return;
    const requestedAmount = Number(damageAmount);
    if (!damageDescription.trim()) {
      setDamageError("Describe the reported damage.");
      return;
    }
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      setDamageError("Enter a valid damage amount.");
      return;
    }
    const maximumLiability = Number(
      data?.propertyProtection?.maxDamageLiabilityAmount
    );
    if (
      Number.isFinite(maximumLiability) &&
      maximumLiability > 0 &&
      requestedAmount > maximumLiability
    ) {
      setDamageError(
        `Damage amount cannot exceed the reservation liability limit of ${money(
          maximumLiability,
          reservationCurrency
        )}.`
      );
      return;
    }
    if (!damageEvidenceNotes.trim()) {
      setDamageError("Add evidence notes before creating the case.");
      return;
    }

    try {
      setDamageSubmitting(true);
      setDamageError(null);
      setDamageNotice(null);
      await damageCaseRequest(
        `/api/dashboard/reservations/${id}/damage-case`,
        {
          requestedAmount,
          description: damageDescription.trim(),
          evidence: { notes: damageEvidenceNotes.trim() },
        }
      );
      setDamageNotice("Damage case created. Review the evidence before submitting it.");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setDamageError(error instanceof Error ? error.message : "Unable to create the damage case.");
    } finally {
      setDamageSubmitting(false);
    }
  }

  async function submitDamageCaseReview() {
    if (!data?.damageCase?.id || damageSubmitting) return;
    try {
      setDamageSubmitting(true);
      setDamageError(null);
      setDamageNotice(null);
      await damageCaseRequest(
        `/api/dashboard/damage-cases/${data.damageCase.id}/submit-review`
      );
      setDamageNotice("Damage case submitted for host review.");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setDamageError(error instanceof Error ? error.message : "Unable to submit the damage case.");
    } finally {
      setDamageSubmitting(false);
    }
  }

  async function approveDamageCase() {
    if (!data?.damageCase?.id || damageSubmitting) return;
    if (!isDamageCheckoutComplete(data.checkOut, Date.now())) {
      setDamageError(DAMAGE_CHECKOUT_MESSAGE);
      return;
    }
    const approvedAmount = Number(damageApprovedAmount);
    if (!Number.isFinite(approvedAmount) || approvedAmount <= 0) {
      setDamageError("Enter a valid approved amount.");
      return;
    }
    const requestedAmount = Number(data.damageCase.requestedAmount);
    const maximumLiability = Number(
      data.propertyProtection?.maxDamageLiabilityAmount
    );
    if (
      approvedAmount > requestedAmount ||
      (Number.isFinite(maximumLiability) &&
        maximumLiability > 0 &&
        approvedAmount > maximumLiability)
    ) {
      setDamageError(
        "Approved amount cannot exceed the reported damage or reservation liability limit."
      );
      return;
    }
    try {
      setDamageSubmitting(true);
      setDamageError(null);
      setDamageNotice(null);
      await damageCaseRequest(
        `/api/dashboard/damage-cases/${data.damageCase.id}/approve`,
        { approvedAmount }
      );
      setDamageNotice("Damage amount approved. Guest notification is required before collection.");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setDamageError(error instanceof Error ? error.message : "Unable to approve the damage case.");
    } finally {
      setDamageSubmitting(false);
    }
  }

  async function closeDamageCaseNoCharge() {
    if (!data?.damageCase?.id || damageSubmitting) return;
    const reason = damageCloseReason.trim();
    if (!reason) {
      setDamageError("Enter a reason for closing the case without a charge.");
      return;
    }
    try {
      setDamageSubmitting(true);
      setDamageError(null);
      setDamageNotice(null);
      await damageCaseRequest(
        `/api/dashboard/damage-cases/${data.damageCase.id}/close-no-charge`,
        { reason }
      );
      setDamageNotice("Damage case closed without a charge.");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setDamageError(error instanceof Error ? error.message : "Unable to close the damage case.");
    } finally {
      setDamageSubmitting(false);
    }
  }

  async function chargeDamageCase() {
    const damageCase = data?.damageCase;
    const authorization = damageCase?.paymentAuthorization;
    if (!damageCase?.id || !authorization || damageSubmitting || !damagePayment.canCharge) return;

    const exactAmount = money(
      authorization.amountMinor / 100,
      authorization.currency
    );
    const confirmed = window.confirm(
      `Charge the exact guest-authorized amount of ${exactAmount} now? This attempts an immediate payment through the host's connected Stripe account; it is not a hold.\n\n¿Cobrar ahora el monto exacto de ${exactAmount} autorizado por el huésped? Esto intenta un pago inmediato mediante la cuenta Stripe conectada del anfitrión; no es una retención.`
    );
    if (!confirmed) return;

    try {
      setDamageSubmitting(true);
      setDamageError(null);
      setDamageNotice(null);
      const response = await fetch(
        `${API_BASE}/api/dashboard/damage-cases/${damageCase.id}/charge`,
        { method: "POST", credentials: "include" }
      );
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        inProgress?: boolean;
        requiresAction?: boolean;
        paymentAttempt?: { status?: string };
      } | null;
      if (!response.ok) {
        const code = payload?.error ?? "";
        throw new Error(
          DAMAGE_PAYMENT_ERROR_MESSAGES[code] ||
            code ||
            "Unable to attempt the authorized payment. / No se pudo intentar el pago autorizado."
        );
      }

      const status = payload?.paymentAttempt?.status;
      if (payload?.ok === true || status === "SUCCEEDED") {
        setDamageNotice(
          "Stripe confirmed the authorized payment. / Stripe confirmó el pago autorizado."
        );
      } else if (payload?.inProgress || status === "PROCESSING" || status === "PREPARED") {
        setDamageNotice(
          "Payment processing is pending Stripe reconciliation. Do not submit another payment. / El pago está pendiente de reconciliación con Stripe. No envíes otro pago."
        );
      } else if (payload?.requiresAction || status === "REQUIRES_ACTION") {
        setDamageError(DAMAGE_PAYMENT_ERROR_MESSAGES.PAYMENT_REQUIRES_GUEST_ACTION);
      } else {
        setDamageError(
          "The payment was not completed. Review the updated status before taking another action. / El pago no se completó. Revisa el estado actualizado antes de realizar otra acción."
        );
      }
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setDamageError(
        error instanceof Error
          ? error.message
          : "Unable to attempt the authorized payment. / No se pudo intentar el pago autorizado."
      );
    } finally {
      setDamageSubmitting(false);
    }
  }
  
  async function saveGuestContact() {
    if (!data || String(data.externalProvider ?? "").toUpperCase() !== "CHANNEX") return;
    try {
      setSavingContact(true);
      setContactMessage(null);
      const payload: Record<string, string> = {};
      if (!data.guestEmail && guestEmail.trim()) payload.guestEmail = guestEmail.trim();
      if (!data.guestPhone && guestPhone.trim()) payload.guestPhone = guestPhone.trim();
      const res = await fetch(`${API_BASE}/api/dashboard/reservations/${data.id}/guest-contact`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || json?.error || `API ${res.status}`);
      setData((current) => current ? { ...current, guestEmail: json.guestEmail, guestPhone: json.guestPhone } : current);
      setGuestEmail(json.guestEmail ?? "");
      setGuestPhone(json.guestPhone ?? "");
      setContactMessage("Guest contact information saved.");
    } catch (error: any) {
      setContactMessage(error?.message || "Unable to save guest contact information.");
    } finally {
      setSavingContact(false);
    }
  }

  if (loading) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <Link
          to="/reservations"
          style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
        >
          ← Back to reservations
        </Link>
        <div style={cardStyle()}>Loading reservation...</div>
      </div>
    );
  }

  if (err) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <Link
          to="/reservations"
          style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
        >
          ← Back to reservations
        </Link>
        <div
          style={{
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#991b1b",
            padding: 16,
            borderRadius: 16,
          }}
        >
          <b>Error loading reservation:</b> {err}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <Link
          to="/reservations"
          style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
        >
          ← Back to reservations
        </Link>
        <div style={cardStyle()}>Reservation not found.</div>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <Link
          to="/reservations"
          style={{
            color: "#2563eb",
            textDecoration: "none",
            fontWeight: 600,
          }}
        >
          ← Back to reservations
        </Link>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          <div>{statusPill(data.operationalStatus)}</div>

          <Link
            to={`/cleanings?reservationId=${encodeURIComponent(id ?? "")}&view=all`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 44,
              boxSizing: "border-box",
              border: "1px solid #d1d5db",
              borderRadius: 10,
              padding: "8px 12px",
              background: "#fff",
              color: "#111827",
              fontSize: 14,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            <ClipboardCheck size={18} aria-hidden="true" />
            View cleaning
          </Link>

          {canCancelManualReservation ? (
            <button
              type="button"
              onClick={openCancellationDialog}
              style={{
                border: "1px solid #dc2626",
                borderRadius: 10,
                padding: "8px 12px",
                background: "#fff",
                color: "#b91c1c",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Cancel manual reservation
            </button>
          ) : null}
        </div>
      </div>

      {cancellationNotice ? (
        <div
          role="status"
          style={{
            border:
              cancellationNotice.tone === "warning"
                ? "1px solid #fde68a"
                : "1px solid #a7f3d0",
            background:
              cancellationNotice.tone === "warning" ? "#fffbeb" : "#ecfdf5",
            color:
              cancellationNotice.tone === "warning" ? "#92400e" : "#065f46",
            padding: 14,
            borderRadius: 14,
            fontWeight: 700,
          }}
        >
          {cancellationNotice.message}
        </div>
      ) : null}

      <div
        style={{
          ...cardStyle(),
          padding: 20,
          borderRadius: 20,
        }}
      >
     <div
  style={{
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
    flexWrap: "wrap",
  }}
>
  <div>
    <div
      style={{
        fontSize: 13,
        fontWeight: 700,
        color: "#6b7280",
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        marginBottom: 6,
      }}
    >
      Reservation
    </div>

    <h1
      style={{
        fontSize: 30,
        fontWeight: 800,
        margin: 0,
        color: "#111827",
      }}
    >
      {data.guestName}
    </h1>

    <div
      style={{
        marginTop: 8,
        display: "inline-flex",
        alignItems: "center",
        padding: "6px 10px",
        borderRadius: 999,
        background: "#eff6ff",
        border: "1px solid #bfdbfe",
        color: "#1d4ed8",
        fontSize: 14,
        fontWeight: 800,
        letterSpacing: "0.01em",
      }}
    >
      Reservation #{data.reservationNumber ?? "Pending Reference"}
    </div>
  </div>

  {data.manualStripeCancellation&&<div role="status" style={{padding:10,borderRadius:8,background:"#f8fafc",border:"1px solid #e2e8f0"}}>
    <strong>{data.manualStripeCancellation.refundState==="SUCCEEDED"?"Stripe refund confirmed":
      data.manualStripeCancellation.refundState==="FAILED"||data.manualStripeCancellation.refundState==="REVIEW"?"Stripe refund requires review":
      data.manualStripeCancellation.disposition==="NO_REFUND"?"No refund due":
      data.manualStripeCancellation.disposition==="APPROVAL_REQUIRED"?"Host approval required":"Refund not yet confirmed"}</strong>
    {data.manualStripeCancellation.amountDueCents>0&&<div>{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(data.manualStripeCancellation.amountDueCents/100)}</div>}
    {data.manualStripeCancellation.confirmedRefundCents!=null&&data.manualStripeCancellation.amountDueCents>0&&<div>Confirmed: {(data.manualStripeCancellation.confirmedRefundCents/100).toLocaleString("en-US",{style:"currency",currency:"USD"})} · Outstanding: {((data.manualStripeCancellation.pendingRefundCents??0)/100).toLocaleString("en-US",{style:"currency",currency:"USD"})}</div>}
    {!!data.manualStripeCancellation.disputedRefundCents&&<div>Dispute review: {(data.manualStripeCancellation.disputedRefundCents/100).toLocaleString("en-US",{style:"currency",currency:"USD"})}. Review the dispute in the connected Stripe account; do not issue a replacement refund.</div>}
  </div>}
  {data.paymentState ? (
    <div>{statusPill(data.paymentState)}</div>
  ) : null}
</div>
{/* ✅ ALERTA */}
{data.paymentState !== "PAID" && (
  <div
    style={{
      marginTop: 12,
      border: "1px solid #fde68a",
      background: "#fffbeb",
      padding: 12,
      borderRadius: 12,
      color: "#92400e",
      fontWeight: 600,
    }}
  >
    {data.paymentState === "PENDING" && "⏳ Waiting for payment"}
    {data.paymentState === "FAILED" && "❌ Payment failed"}
    {data.paymentState === "NONE" && "⚠️ No payment registered"}
  </div>
)}

        <div style={{ ...mutedStyle(), marginTop: 8, display: "grid", gap: 6 }}>
          <div>
            <b>Property:</b>{" "}
            {data.property ? (
              <Link
                to={`/properties/${data.property.id}`}
                style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
              >
                {data.property.name}
              </Link>
            ) : (
              "—"
            )}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
        }}
      >
        <Stat title="Check-in" value={fmt(data.checkIn, data.property?.timezone)} />
        <Stat title="Check-out" value={fmt(data.checkOut, data.property?.timezone)} />
        <Stat title="Operational Status" value={statusPill(data.operationalStatus)} />
        <Stat title="Room" value={data.roomName ?? "—"} />
      </div>





      {data.propertyProtection?.required ? (
        <div style={cardStyle()}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              alignItems: "flex-start",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3 style={sectionTitleStyle()}>Property Protection / Damage Case</h3>
              <div style={{ ...mutedStyle(), marginTop: 6 }}>
                Card on File protection accepted for this reservation.
              </div>
            </div>
            <div>{statusPill(data.propertyProtection.cardOnFileStatus)}</div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              marginTop: 16,
            }}
          >
            <Stat
              title="Maximum liability"
              value={money(
                data.propertyProtection.maxDamageLiabilityAmount,
                reservationCurrency
              )}
            />
            <Stat
              title="Protection mode"
              value={labelizeStatus(data.propertyProtection.mode)}
            />
            <Stat
              title="Card on File"
              value={statusPill(data.propertyProtection.cardOnFileStatus)}
            />
          </div>

          {damageNotice ? (
            <div
              role="status"
              style={{
                marginTop: 16,
                border: "1px solid #a7f3d0",
                background: "#ecfdf5",
                color: "#065f46",
                borderRadius: 12,
                padding: 12,
                fontWeight: 700,
              }}
            >
              {damageNotice}
            </div>
          ) : null}

          {damageError ? (
            <div
              role="alert"
              style={{
                marginTop: 16,
                border: "1px solid #fecaca",
                background: "#fef2f2",
                color: "#991b1b",
                borderRadius: 12,
                padding: 12,
                fontWeight: 700,
              }}
            >
              {damageError}
            </div>
          ) : null}

          {!damageCheckoutComplete ? (
            <p id="damage-checkout-help" role="status" style={{ marginTop: 16, color: "#92400e" }}>
              {DAMAGE_CHECKOUT_MESSAGE}
            </p>
          ) : null}

          {!data.damageCase ? (
            <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
              <div style={{ fontWeight: 800 }}>Report damage</div>
              <div style={mutedStyle()}>
                Document the issue and evidence. Creating this case does not charge the guest.
              </div>
              <input
                value={damageAmount}
                onChange={(event) => setDamageAmount(event.target.value)}
                inputMode="decimal"
                placeholder="Damage amount"
                disabled={damageSubmitting}
                style={{ padding: 11, border: "1px solid #d1d5db", borderRadius: 10 }}
              />
              <textarea
                value={damageDescription}
                onChange={(event) => setDamageDescription(event.target.value)}
                placeholder="Describe the damage"
                rows={3}
                disabled={damageSubmitting}
                style={{ padding: 11, border: "1px solid #d1d5db", borderRadius: 10, resize: "vertical" }}
              />
              <textarea
                value={damageEvidenceNotes}
                onChange={(event) => setDamageEvidenceNotes(event.target.value)}
                placeholder="Evidence notes (what was observed, where, and supporting details)"
                rows={3}
                disabled={damageSubmitting}
                style={{ padding: 11, border: "1px solid #d1d5db", borderRadius: 10, resize: "vertical" }}
              />
              <div style={{ ...mutedStyle(), fontSize: 13 }}>
                Evidence notes are recorded with the case. Photo/file evidence can be added in a later evidence-upload phase.
              </div>
              <button
                type="button"
                onClick={createDamageCase}
                disabled={
                  damageSubmitting ||
                  data.propertyProtection.cardOnFileStatus !== "READY"
                }
                style={{
                  justifySelf: "start",
                  border: 0,
                  borderRadius: 10,
                  padding: "10px 14px",
                  background:
                    damageSubmitting ||
                    data.propertyProtection.cardOnFileStatus !== "READY"
                      ? "#d1d5db"
                      : "#111827",
                  color: "#fff",
                  fontWeight: 800,
                  cursor:
                    damageSubmitting ||
                    data.propertyProtection.cardOnFileStatus !== "READY"
                      ? "not-allowed"
                      : "pointer",
                }}
              >
                Create damage case
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 14, marginTop: 18 }}>
              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: 14,
                  padding: 14,
                  background: "#fafafa",
                  display: "grid",
                  gap: 8,
                }}
              >
                <div><b>Case status:</b> {statusPill(data.damageCase.status)}</div>
                <div><b>Requested:</b> {money(data.damageCase.requestedAmount, data.damageCase.currency)}</div>
                <div><b>Approved:</b> {data.damageCase.approvedAmount === null ? "—" : money(data.damageCase.approvedAmount, data.damageCase.currency)}</div>
                <div><b>Description:</b> {data.damageCase.description}</div>
                <div>
                  <b>Evidence notes:</b>{" "}
                  {typeof data.damageCase.evidence === "object" &&
                  data.damageCase.evidence !== null &&
                  "notes" in data.damageCase.evidence
                    ? String(
                        (data.damageCase.evidence as { notes?: unknown }).notes ??
                          "—"
                      )
                    : "—"}
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #bfdbfe",
                  borderRadius: 14,
                  padding: 14,
                  background: "#eff6ff",
                  color: "#1e3a8a",
                  display: "grid",
                  gap: 8,
                }}
              >
                <div style={{ fontWeight: 800 }}>Guest response</div>
                <div>
                  <b>Response status:</b>{" "}
                  {statusPill(data.damageCase.guestResponse)}
                </div>

                {data.damageCase.guestResponse === "PENDING" ? (
                  <div>
                    Awaiting the guest&apos;s response. No charge has been made.
                  </div>
                ) : null}

                {data.damageCase.guestResponse === "ACKNOWLEDGED" ? (
                  <>
                    <div>
                      The guest confirmed receipt of the report. This is not an
                      acceptance of the approved report.
                    </div>
                    <div>
                      <b>Acknowledged:</b>{" "}
                      {fmt(
                        data.damageCase.guestAcknowledgedAt,
                        data.property?.timezone
                      )}
                    </div>
                  </>
                ) : null}

                {data.damageCase.guestResponse === "ACCEPTED" ? (
                  <div>
                    The guest accepted the approved report. Acceptance did not
                    execute a charge.
                  </div>
                ) : null}

                {data.damageCase.guestResponse === "DISPUTED" ? (
                  <>
                    <div>
                      The guest disputed the approved report. No charge has been
                      made.
                    </div>
                    <div>
                      <b>Guest explanation:</b>{" "}
                      {data.damageCase.guestResponseNote || "—"}
                    </div>
                  </>
                ) : null}

                {data.damageCase.guestRespondedAt ? (
                  <div>
                    <b>Last response:</b>{" "}
                    {fmt(
                      data.damageCase.guestRespondedAt,
                      data.property?.timezone
                    )}
                  </div>
                ) : null}
              </div>

              <div
                style={{
                  border: "1px solid #c7d2fe",
                  borderRadius: 14,
                  padding: 14,
                  background: "#f5f7ff",
                  color: "#1e1b4b",
                  display: "grid",
                  gap: 9,
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  Payment execution / Ejecución del pago
                </div>
                {data.damageCase.paymentAuthorization ? (
                  <>
                    <div>
                      <b>Authorized exact amount / Monto exacto autorizado:</b>{" "}
                      {money(
                        data.damageCase.paymentAuthorization.amountMinor / 100,
                        data.damageCase.paymentAuthorization.currency
                      )}
                    </div>
                    <div>
                      <b>Authorized / Autorizado:</b>{" "}
                      {fmt(
                        data.damageCase.paymentAuthorization.authorizedAt,
                        data.property?.timezone
                      )}
                    </div>
                  </>
                ) : (
                  <div>
                    No separate exact-amount payment authorization is recorded yet. / Aún no se
                    ha registrado una autorización separada para pagar el monto exacto.
                  </div>
                )}

                {data.damageCase.paymentAttempt ? (
                  <div>
                    <b>Payment status / Estado del pago:</b>{" "}
                    {statusPill(data.damageCase.paymentAttempt.status)}
                  </div>
                ) : null}

                {damagePayment.state === "READY" ? (
                  <>
                    <div>
                      The guest accepted the case and separately authorized this exact amount.
                      Charging attempts an immediate Direct Charge through the host&apos;s connected
                      Stripe account; it is not a hold. / El huésped aceptó el caso y autorizó por
                      separado este monto exacto. El cobro intenta un Direct Charge inmediato
                      mediante la cuenta Stripe conectada del anfitrión; no es una retención.
                    </div>
                    <button
                      type="button"
                      onClick={chargeDamageCase}
                      disabled={damageSubmitting}
                      style={{
                        justifySelf: "start",
                        border: 0,
                        borderRadius: 10,
                        padding: "10px 14px",
                        background: damageSubmitting ? "#a5b4fc" : "#3730a3",
                        color: "#fff",
                        fontWeight: 800,
                        cursor: damageSubmitting ? "not-allowed" : "pointer",
                      }}
                    >
                      Charge authorized amount / Cobrar monto autorizado
                    </button>
                  </>
                ) : null}

                {damagePayment.state === "PROCESSING" ? (
                  <div>
                    Stripe processing or reconciliation is pending. Do not submit another payment.
                    / El procesamiento o la reconciliación de Stripe está pendiente. No envíes otro pago.
                  </div>
                ) : null}
                {damagePayment.state === "REQUIRES_ACTION" ? (
                  <div>
                    Additional guest authentication is required. No completed payment is recorded.
                    / Se requiere autenticación adicional del huésped. No hay un pago completado registrado.
                  </div>
                ) : null}
                {damagePayment.state === "FAILED" || damagePayment.state === "CANCELED" ? (
                  <div>
                    The payment was not completed. Do not retry automatically. You may close the
                    case without charge while the next recovery flow is prepared. / El pago no se
                    completó. No lo reintentes automáticamente. Puedes cerrar el caso sin cobrar
                    mientras se prepara el próximo flujo de recuperación.
                    {data.damageCase.paymentAttempt?.failureMessage ? (
                      <div style={{ marginTop: 6 }}>
                        <b>Stripe detail / Detalle de Stripe:</b>{" "}
                        {data.damageCase.paymentAttempt.failureMessage}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {damagePayment.state === "SUCCEEDED" ? (
                  <div style={{ color: "#065f46", fontWeight: 800 }}>
                    Stripe confirmed collection of the exact authorized amount. / Stripe confirmó
                    el cobro del monto exacto autorizado.
                  </div>
                ) : null}
                {damagePayment.state === "WAITING_GUEST_ACCEPTANCE" ? (
                  <div>
                    Waiting for the guest to accept the case. No charge can be attempted. /
                    Esperando que el huésped acepte el caso. No se puede intentar ningún cobro.
                  </div>
                ) : null}
                {damagePayment.state === "WAITING_CHECKOUT" ? (
                  <div>
                    Payment authorization and collection remain unavailable until checkout is
                    complete. / La autorización de pago y el cobro permanecerán inhabilitados hasta
                    que termine el checkout.
                  </div>
                ) : null}
                {damagePayment.state === "WAITING_GUEST_NOTICE" ? (
                  <div>
                    Guest notification must be completed before payment authorization. /
                    La notificación al huésped debe completarse antes de la autorización de pago.
                  </div>
                ) : null}
              </div>

              {data.damageCase.status === "OPEN" ||
              data.damageCase.status === "EVIDENCE_PENDING" ? (
                <button
                  type="button"
                  onClick={submitDamageCaseReview}
                  disabled={damageSubmitting}
                  style={{
                    justifySelf: "start",
                    border: 0,
                    borderRadius: 10,
                    padding: "10px 14px",
                    background: "#111827",
                    color: "#fff",
                    fontWeight: 800,
                    cursor: damageSubmitting ? "not-allowed" : "pointer",
                  }}
                >
                  Submit for host review
                </button>
              ) : null}

              {data.damageCase.status === "HOST_REVIEW" ? (
                <div style={{ display: "grid", gap: 10 }}>
                  <input
                    value={damageApprovedAmount}
                    onChange={(event) => setDamageApprovedAmount(event.target.value)}
                    inputMode="decimal"
                    placeholder="Approved amount"
                    disabled={damageSubmitting || !damageCheckoutComplete}
                    style={{ padding: 11, border: "1px solid #d1d5db", borderRadius: 10 }}
                  />
                  <button
                    type="button"
                    onClick={approveDamageCase}
                    disabled={damageSubmitting || !damageCheckoutComplete}
                    aria-describedby={!damageCheckoutComplete ? "damage-checkout-help" : undefined}
                    style={{
                      justifySelf: "start",
                      border: 0,
                      borderRadius: 10,
                      padding: "10px 14px",
                      background: "#111827",
                      color: "#fff",
                      fontWeight: 800,
                      cursor: damageSubmitting || !damageCheckoutComplete ? "not-allowed" : "pointer",
                      opacity: damageSubmitting || !damageCheckoutComplete ? 0.5 : 1,
                    }}
                  >
                    Approve amount
                  </button>
                </div>
              ) : null}

              {data.damageCase.status === "GUEST_NOTIFICATION_PENDING" ? (
                <div
                  style={{
                    border: "1px solid #fde68a",
                    background: "#fffbeb",
                    color: "#92400e",
                    borderRadius: 12,
                    padding: 12,
                    fontWeight: 700,
                  }}
                >
                  Approved — guest notification required before collection. No charge has been made.
                </div>
              ) : null}

              {data.damageCase.status !== "CLOSED_NO_CHARGE" &&
              damagePayment.canCloseWithoutCharge ? (
                <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
                  <textarea
                    value={damageCloseReason}
                    onChange={(event) => setDamageCloseReason(event.target.value)}
                    placeholder="Reason to close without a charge"
                    rows={2}
                    disabled={damageSubmitting}
                    style={{ padding: 11, border: "1px solid #d1d5db", borderRadius: 10, resize: "vertical" }}
                  />
                  <button
                    type="button"
                    onClick={closeDamageCaseNoCharge}
                    disabled={damageSubmitting || !damageCloseReason.trim()}
                    style={{
                      justifySelf: "start",
                      border: "1px solid #d1d5db",
                      borderRadius: 10,
                      padding: "9px 13px",
                      background: "#fff",
                      color: "#374151",
                      fontWeight: 700,
                      cursor:
                        damageSubmitting || !damageCloseReason.trim()
                          ? "not-allowed"
                          : "pointer",
                    }}
                  >
                    Close without charge
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}


      <div style={cardStyle()}>
        <h3 style={sectionTitleStyle()}>Guest Information</h3>

        <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
          <div>
            <b>Name:</b> {data.guestName}
          </div>

          <div>
            <b>Email:</b> {data.guestEmail ?? "Missing"}
          </div>
          <div>
            <b>Phone:</b> {data.guestPhone ?? "Missing"}
          </div>

          {String(data.externalProvider ?? "").toUpperCase() === "CHANNEX" &&
          (!data.guestEmail || !data.guestPhone) ? (
            <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
              <div style={{ padding: 12, border: "1px solid #f59e0b", borderRadius: 10 }}>
                This OTA reservation arrived without complete guest contact information. Add only the missing information from the OTA reservation.
              </div>
              {!data.guestEmail ? (
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="Guest email"
                  style={{ padding: 10, border: "1px solid #d1d5db", borderRadius: 8 }}
                />
              ) : null}
              {!data.guestPhone ? (
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="+17875551234"
                  style={{ padding: 10, border: "1px solid #d1d5db", borderRadius: 8 }}
                />
              ) : null}
              <button
                type="button"
                onClick={saveGuestContact}
                disabled={savingContact}
                style={{ padding: "10px 14px", borderRadius: 8, border: 0, cursor: "pointer", fontWeight: 700 }}
              >
                {savingContact ? "Saving…" : "Save guest contact"}
              </button>
              {contactMessage ? <div style={mutedStyle()}>{contactMessage}</div> : null}
            </div>
          ) : null}
        </div>
      </div>

             <div style={cardStyle()}>
  <h3 style={sectionTitleStyle()}>Reservation Payment Details</h3>

  <div
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
      gap: 16,
      marginTop: 16,
    }}
  >
    <Stat
      title="Total Paid"
      value={
        reservationTotalPaid !== null
          ? money(reservationTotalPaid, reservationCurrency)
          : "—"
      }
    />

    <Stat title="Payment State" value={statusPill(data.paymentState)} />

    <Stat title="Source" value={reservationSource} />

    <Stat title="Provider" value={reservationProvider} />

    <Stat title="Currency" value={reservationCurrency.toUpperCase()} />
  </div>
</div> 
        {data.pricingBreakdown ? (
  <div style={cardStyle()}>
    <h3 style={sectionTitleStyle()}>Pricing Breakdown</h3>

    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: 16,
        marginTop: 16,
      }}
    >
      <Stat
        title={nightlyRatePresentation.title}
        value={
          nightlyRatePresentation.amount === null
            ? "—"
            : money(nightlyRatePresentation.amount, reservationCurrency)
        }
      />

      <Stat
        title="Nights"
        value={String(data.pricingBreakdown.nights ?? 0)}
      />

      <Stat
        title="Amenities"
        value={`$${Number(data.pricingBreakdown.amenitiesTotal ?? 0).toFixed(2)}`}
      />

      <Stat
        title="Taxes"
        value={`$${Number(data.pricingBreakdown.taxesTotal ?? 0).toFixed(2)}`}
      />

      <Stat
  title="Total Paid"
  value={money(
    data.pricingBreakdown.totalAmount ?? 0,
    data.pricingBreakdown.currency ?? reservationCurrency
  )}
/>
    </div>
  </div>
) : null}
         
         {data.pricingBreakdown?.chargedAmenities?.length ? (
  <div style={cardStyle()}>
    <h3 style={sectionTitleStyle()}>Charged Amenities</h3>

    <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
      {data.pricingBreakdown.chargedAmenities.map((amenity) => (
        <div
          key={amenity.id}
          style={{
            border: "1px solid #eef2f7",
            borderRadius: 14,
            padding: 14,
            background: "#fafafa",
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontWeight: 700, color: "#111827" }}>
              {amenity.name}
            </div>

            <div style={{ ...mutedStyle(), fontSize: 13, marginTop: 4 }}>
              {amenity.chargeMode} · {amenity.feeType}
            </div>
          </div>

          <div style={{ fontWeight: 800, color: "#111827" }}>
            ${Number(amenity.amount ?? 0).toFixed(2)}
          </div>
        </div>
      ))}
    </div>
  </div>
) : null}

      
       {data.pricingBreakdown?.taxes?.length ? (
  <div style={cardStyle()}>
    <h3 style={sectionTitleStyle()}>Taxes</h3>

    <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
      {data.pricingBreakdown.taxes.map((tax) => (
        <div
          key={tax.id}
          style={{
            border: "1px solid #eef2f7",
            borderRadius: 14,
            padding: 14,
            background: "#fafafa",
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontWeight: 700, color: "#111827" }}>
              {tax.name}
            </div>

            <div style={{ ...mutedStyle(), fontSize: 13, marginTop: 4 }}>
              {Number(tax.percentage ?? 0).toFixed(2)}%
            </div>
          </div>

          <div style={{ fontWeight: 800, color: "#111827" }}>
            ${Number(tax.amount ?? 0).toFixed(2)}
          </div>
        </div>
      ))}
    </div>
  </div>
) : null} 

      
        <div style={cardStyle()}>
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
    }}
  >
          
        <h3 style={sectionTitleStyle()}>Passcodes</h3>
          <div style={mutedStyle()}>{passcodes.length} total</div>
        </div>

        <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
          {passcodes.length === 0 ? (
            <div style={mutedStyle()}>No passcodes.</div>
          ) : (
            passcodes.map((p) => (
              <div
                key={p.id}
                style={{
                  border: "1px solid #eef2f7",
                  borderRadius: 14,
                  padding: 14,
                  background: "#fafafa",
                }}
              >
                <div style={{ display: "grid", gap: 8 }}>
                  <div>
                    <b>Lock:</b>{" "}
                    <Link
                      to={`/locks/${p.lock.id}`}
                      style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
                    >
                      {p.lock.name ?? `Lock ${p.lock.ttlockLockId}`}
                    </Link>
                  </div>

                  <div>
                    <b>Property:</b>{" "}
                    <Link
                      to={`/properties/${p.lock.property.id}`}
                      style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
                    >
                      {p.lock.property.name}
                    </Link>
                  </div>

                  <div>
                    <b>Code:</b> {p.codeMasked ?? "—"}
                  </div>

                  <div>
                    <b>Access Period:</b>{" "}
                    {fmt(p.startsAt, data.property?.timezone)} —{" "}
                    {fmt(p.endsAt, data.property?.timezone)}
                  </div>

                  <div>
                    <b>Status:</b>{" "}
                    {p.scheduledWindowEnded && p.removalUnconfirmed
                      ? statusPill("WINDOW ENDED")
                      : statusPill(p.status)}
                    {p.scheduledWindowEnded && p.removalUnconfirmed && (
                      <div style={mutedStyle()}>
                        Device removal unconfirmed.
                        {p.removalRecoveryExhausted ? " Automatic removal attempts exhausted." : ""}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div style={cardStyle()}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <h3 style={sectionTitleStyle()}>NFC Cards</h3>
          <div style={mutedStyle()}>{nfcCards.length} total</div>
        </div>

        <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
          {nfcCards.length === 0 ? (
            <div style={mutedStyle()}>No NFC cards.</div>
          ) : (
            nfcCards.map((n) => (
              <div
                key={n.id}
                style={{
                  border: "1px solid #eef2f7",
                  borderRadius: 14,
                  padding: 14,
                  background: "#fafafa",
                }}
              >
                <div style={{ display: "grid", gap: 8 }}>
                  <div>
                    <b>Card:</b> {n.card.label ?? `Card #${n.card.ttlockCardId}`}
                  </div>

                  <div>
                    <b>Role:</b> {labelizeStatus(n.role)}
                  </div>

                  <div>
                    <b>Access Period:</b>{" "}
                    {fmt(n.startsAt, data.property?.timezone)} —{" "}
                    {fmt(n.endsAt, data.property?.timezone)}
                  </div>

                  <div>
                    <b>Status:</b> {statusPill(n.status)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {cancelDialogOpen ? (
        <div
          role="presentation"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "grid",
            placeItems: "center",
            padding: 20,
            background: "rgba(17, 24, 39, 0.55)",
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-cancellation-title"
            style={{
              width: "min(100%, 560px)",
              borderRadius: 18,
              background: "#fff",
              border: "1px solid #e5e7eb",
              boxShadow: "0 24px 60px rgba(0,0,0,0.25)",
              padding: 22,
            }}
          >
            <h2
              id="manual-cancellation-title"
              style={{ margin: 0, color: "#991b1b", fontSize: 22 }}
            >
              Cancel manual reservation?
            </h2>

            <div
              style={{
                display: "grid",
                gap: 8,
                marginTop: 14,
                color: "#374151",
                lineHeight: 1.5,
              }}
            >
              <div>This will cancel the reservation and close its access lifecycle.</div>
              <div>The guest and the related cleaner will be notified.</div>
              <div>
                {data.manualStripePayment===true
                  ? "This reservation was paid through Stripe. Cancelling as the host requests a full refund. The reservation is cancelled separately; refund completion requires Stripe confirmation."
                  : <>Any manually recorded payment remains unchanged. No Stripe refund will be processed.</>}
              </div>
            </div>

            <label
              htmlFor="manual-cancellation-reason"
              style={{
                display: "block",
                marginTop: 18,
                color: "#111827",
                fontWeight: 700,
              }}
            >
              Cancellation reason
            </label>
            <textarea
              id="manual-cancellation-reason"
              value={cancellationReason}
              onChange={(event) => {
                setCancellationReason(event.target.value);
                if (cancellationError) setCancellationError(null);
              }}
              maxLength={1000}
              rows={4}
              disabled={cancellationSubmitting}
              placeholder="Explain why this reservation is being cancelled."
              style={{
                width: "100%",
                boxSizing: "border-box",
                marginTop: 8,
                border: "1px solid #d1d5db",
                borderRadius: 10,
                padding: 12,
                resize: "vertical",
                font: "inherit",
              }}
            />

            <div
              style={{
                marginTop: 6,
                textAlign: "right",
                color: "#6b7280",
                fontSize: 12,
              }}
            >
              {cancellationReason.length}/1000
            </div>

            {cancellationError ? (
              <div
                role="alert"
                style={{
                  marginTop: 12,
                  border: "1px solid #fecaca",
                  borderRadius: 10,
                  background: "#fef2f2",
                  color: "#991b1b",
                  padding: 10,
                  fontWeight: 600,
                }}
              >
                {cancellationError}
              </div>
            ) : null}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 20,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={closeCancellationDialog}
                disabled={cancellationSubmitting}
                style={{
                  border: "1px solid #d1d5db",
                  borderRadius: 10,
                  padding: "10px 14px",
                  background: "#fff",
                  color: "#374151",
                  fontWeight: 700,
                  cursor: cancellationSubmitting ? "not-allowed" : "pointer",
                }}
              >
                Keep reservation
              </button>
              <button
                type="button"
                onClick={cancelManualReservation}
                disabled={
                  cancellationSubmitting || !cancellationReason.trim()
                }
                style={{
                  border: "1px solid #b91c1c",
                  borderRadius: 10,
                  padding: "10px 14px",
                  background:
                    cancellationSubmitting || !cancellationReason.trim()
                      ? "#fca5a5"
                      : "#b91c1c",
                  color: "#fff",
                  fontWeight: 800,
                  cursor:
                    cancellationSubmitting || !cancellationReason.trim()
                      ? "not-allowed"
                      : "pointer",
                }}
              >
                {cancellationSubmitting
                  ? "Cancelling..."
                  : "Cancel reservation"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

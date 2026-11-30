import { HotelCommercialApiError, type CommercialLanguage, type HotelOffer, type HotelOfferInput } from "../../api/hotelCommercial";

export function formatHotelMoney(amountMinor: number, language: CommercialLanguage) {
  return new Intl.NumberFormat(language === "es" ? "es-PR" : "en-US", { style: "currency", currency: "USD" }).format(amountMinor / 100);
}
export function formatHotelDate(value: string | null, language: CommercialLanguage) {
  return value ? new Date(value).toLocaleString(language === "es" ? "es-PR" : "en-US", { dateStyle: "medium", timeStyle: "short" }) : "—";
}
export function parseHotelAmount(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(result) ? result : null;
}
export const hotelAmountInput = (value: number) => (value / 100).toFixed(2);
export function hotelDateInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function hotelOfferInput(offer: HotelOffer): HotelOfferInput {
  const { currency, interval, pricingModel, fixedAmountMinor, baseAmountMinor, roomUnitAmountMinor, roomAllowance,
    recurringDiscountMinor, services, oneTimeCharges, termsText, validFrom, expiresAt, taxMode, taxBehavior } = offer;
  return { currency, interval, pricingModel, fixedAmountMinor, baseAmountMinor, roomUnitAmountMinor, roomAllowance,
    recurringDiscountMinor, services: [...services], oneTimeCharges: oneTimeCharges.map(charge => ({ ...charge })), termsText, validFrom, expiresAt, taxMode, taxBehavior };
}
const errorCopy = {
  es: { denied: "Tu sesión no tiene permiso para gestionar la facturación de este hotel.", missing: "Este hotel no está disponible en tu cuenta.",
    conflict: "La oferta o su estado han cambiado. Actualiza la información antes de continuar; se conservaron tus cambios locales.",
    invalid: "Revisa los importes, las fechas y las condiciones. No se pudo guardar esta oferta.",
    uncertain: "No pudimos confirmar el resultado. Reintenta la misma operación o actualiza su estado antes de continuar.",
    failed: "No pudimos cargar la información comercial. Intenta nuevamente.", blocked: "Esta operación no está disponible. Actualiza el estado o contacta con Pin&Go." },
  en: { denied: "Your session cannot manage billing for this hotel.", missing: "This hotel is not available in your account.",
    conflict: "The offer or its status has changed. Refresh before continuing; your local changes have been preserved.",
    invalid: "Check the amounts, dates and terms. This offer could not be saved.",
    uncertain: "The result could not be confirmed. Retry the same operation or refresh its status before continuing.",
    failed: "Commercial information could not be loaded. Please try again.", blocked: "This action is unavailable. Refresh its status or contact Pin&Go." },
};
export function hotelCommercialError(error: unknown, language: CommercialLanguage, mutation = false) {
  const text = errorCopy[language];
  if (!(error instanceof HotelCommercialApiError)) return mutation ? text.uncertain : text.failed;
  if ([401, 403].includes(error.status)) return text.denied;
  if (error.status === 404) return text.missing;
  if ([409, 410].includes(error.status)) return text.conflict;
  if ([400, 422].includes(error.status)) return text.invalid;
  if (error.status === 503) return text.blocked;
  return mutation ? text.uncertain : text.failed;
}
export function isUncertainCommercialError(error: unknown) {
  return !(error instanceof HotelCommercialApiError) || error.status >= 500 || error.status === 200;
}

const blocks = {
  es: { AMENDMENT_REQUIRED: "El hotel ya tiene una oferta aceptada. Una modificación requiere una revisión comercial específica.", HOTEL_STRUCTURE_REQUIRED: "Completa y revisa la estructura del hotel antes de continuar.", OFFER_INCOMPLETE: "Completa el importe recurrente, los servicios, las condiciones y el tratamiento fiscal antes de publicar.", NO_PUBLISHED_OFFER: "Pin&Go está preparando la oferta de este hotel.", REQUIRES_REVIEW: "Pin&Go está revisando el estado de la facturación. No inicies otro pago.", SUBSCRIPTION_EXISTS: "Este hotel ya tiene una suscripción. Contacta con Pin&Go para modificar el plan acordado.", OFFER_EXPIRED: "Esta oferta ha vencido. Solicita una propuesta actualizada a Pin&Go.", NOT_YET_AVAILABLE: "El pago estará disponible desde la fecha indicada en la oferta.", BILLING_DISABLED: "El pago de este hotel todavía no está habilitado. Pin&Go completará la preparación.", TAX_NOT_CONFIGURED: "Pin&Go debe completar la configuración fiscal antes del pago.", CHECKOUT_RECONCILIATION_REQUIRED: "Estamos verificando el intento de pago anterior. Actualiza su estado antes de continuar.", ACCEPTANCE_REQUIRED: "Revisa la oferta y acepta sus condiciones para continuar al pago.", unknown: "Esta acción todavía no está disponible. Actualiza el estado o contacta con Pin&Go." },
  en: { AMENDMENT_REQUIRED: "This hotel already has an accepted offer. Changes require a dedicated commercial review.", HOTEL_STRUCTURE_REQUIRED: "Complete and review the hotel structure before continuing.", OFFER_INCOMPLETE: "Complete the recurring amount, services, terms and tax treatment before publishing.", NO_PUBLISHED_OFFER: "Pin&Go is preparing this hotel’s offer.", REQUIRES_REVIEW: "Pin&Go is reviewing the billing status. Do not start another payment.", SUBSCRIPTION_EXISTS: "This hotel already has a subscription. Contact Pin&Go to change the agreed plan.", OFFER_EXPIRED: "This offer has expired. Ask Pin&Go for an updated proposal.", NOT_YET_AVAILABLE: "Payment will be available from the date shown in the offer.", BILLING_DISABLED: "Payment for this hotel is not enabled yet. Pin&Go will complete preparation.", TAX_NOT_CONFIGURED: "Pin&Go must finish tax configuration before payment.", CHECKOUT_RECONCILIATION_REQUIRED: "The previous payment attempt needs verification. Refresh its status before continuing.", ACCEPTANCE_REQUIRED: "Review the offer and accept its terms to continue to payment.", unknown: "This action is not available yet. Refresh its status or contact Pin&Go." },
};
export function hotelCommercialBlockReason(reason: string | null, language: CommercialLanguage) {
  const text = blocks[language];
  return reason && reason in text ? text[reason as keyof typeof text] : text.unknown;
}

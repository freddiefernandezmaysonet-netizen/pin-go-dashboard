import type { CommercialLanguage, HotelOffer } from "../../api/hotelCommercial";
import { formatHotelDate, formatHotelMoney } from "./hotelCommercialPresentation";
import "./hotelCommercial.css";

const copy = {
  es: { version: "Oferta", month: "mes", year: "año", fixed: "Cuota fija", base: "Cuota base", rooms: "Habitaciones contratadas", unit: "por habitación", subtotal: "Subtotal recurrente", discount: "Descuento por período", recurring: "Cuota recurrente", initial: "Cargos únicos", first: "Primer cobro, antes de impuestos", services: "Servicios incluidos", terms: "Condiciones de la oferta", validFrom: "Disponible para pago desde", expires: "Oferta válida hasta", dates: "Las fechas se muestran en la zona horaria de este dispositivo.", earliest: "La fecha de disponibilidad permite iniciar el pago; no programa un débito automático futuro.", tax: "Impuestos", UNCONFIRMED: "Tratamiento fiscal pendiente de confirmar", NONE: "La oferta no añade impuestos en Stripe", AUTOMATIC: "Stripe calculará los impuestos aplicables al completar el pago", taxNote: "El total con impuestos se mostrará en Stripe antes de confirmar el pago.", start: "La suscripción comienza al completar el pago, conforme a estas condiciones." },
  en: { version: "Offer", month: "month", year: "year", fixed: "Fixed fee", base: "Base fee", rooms: "Contracted rooms", unit: "per room", subtotal: "Recurring subtotal", discount: "Discount per period", recurring: "Recurring fee", initial: "One-time charges", first: "First payment, before tax", services: "Included services", terms: "Offer terms", validFrom: "Available for payment from", expires: "Offer valid until", dates: "Dates use this device’s time zone.", earliest: "The availability date allows payment to begin; it does not schedule a future automatic debit.", tax: "Tax", UNCONFIRMED: "Tax treatment awaiting confirmation", NONE: "The offer adds no tax in Stripe", AUTOMATIC: "Stripe will calculate applicable tax during payment", taxNote: "Stripe will show the total including tax before you confirm payment.", start: "The subscription starts when payment is completed, in accordance with these terms." },
};
export default function HotelOfferSummary({ offer, language, showTerms = true }: { offer: HotelOffer; language: CommercialLanguage; showTerms?: boolean }) {
  const text = copy[language];
  const amount = (value: number, negative = false) => <span className="pg-commercial-money">{negative ? "−" : ""}{formatHotelMoney(value, language)}</span>;
  const period = offer.interval === "MONTH" ? text.month : text.year;
  const taxIncluded = offer.taxMode === "AUTOMATIC" && offer.taxBehavior === "INCLUSIVE";
  const firstLabel = offer.taxMode !== "AUTOMATIC" ? (language === "es" ? "Primer cobro" : "First payment")
    : taxIncluded ? (language === "es" ? "Primer cobro, impuestos incluidos" : "First payment, tax included") : text.first;
  return <div className="pg-commercial-summary">
    <p className="pg-commercial-muted">{text.version} {offer.revision} · USD · {offer.interval === "MONTH" ? text.month : text.year}</p>
    <dl className="pg-commercial-breakdown">
      {offer.pricingModel === "FIXED" ? <><div><dt>{text.fixed}</dt><dd>{amount(offer.fixedAmountMinor)} / {period}</dd></div><div><dt>{text.rooms}</dt><dd>{offer.roomAllowance}</dd></div></> : <>
        <div><dt>{text.base}</dt><dd>{amount(offer.baseAmountMinor)} / {period}</dd></div>
        <div><dt>{text.rooms}</dt><dd>{offer.roomAllowance} × {amount(offer.roomUnitAmountMinor)} {text.unit}</dd></div>
      </>}
      <div><dt>{text.subtotal}</dt><dd>{amount(offer.recurringSubtotalMinor)}</dd></div>
      {offer.recurringDiscountMinor > 0 && <div><dt>{text.discount}</dt><dd>{amount(offer.recurringDiscountMinor, true)}</dd></div>}
      <div className="pg-commercial-total"><dt>{text.recurring}</dt><dd>{amount(offer.recurringAmountMinor)} / {period}</dd></div>
      {offer.oneTimeCharges.map((charge, index) => <div key={`${index}:${charge.label}`}><dt>{charge.label}</dt><dd>{amount(charge.amountMinor)}</dd></div>)}
      <div><dt>{text.initial}</dt><dd>{amount(offer.oneTimeTotalMinor)}</dd></div>
      <div className="pg-commercial-total"><dt>{firstLabel}</dt><dd>{amount(offer.initialSubtotalMinor)}</dd></div>
      <div><dt>{text.tax}</dt><dd>{text[offer.taxMode]}</dd></div>
      {offer.taxMode === "AUTOMATIC" && <div><dt>{language === "es" ? "Precio e impuestos" : "Price and tax"}</dt><dd>{taxIncluded ? (language === "es" ? "Impuestos incluidos" : "Tax included") : (language === "es" ? "Impuestos adicionales" : "Tax added to the price")}</dd></div>}
    </dl>
    {offer.taxMode === "AUTOMATIC" && <p className="pg-commercial-note">{text.taxNote}</p>}
    {offer.services.length > 0 && <div><h4>{text.services}</h4><ul>{offer.services.map((service, index) => <li key={`${index}:${service}`}>{service}</li>)}</ul></div>}
    {(offer.validFrom || offer.expiresAt) && <div className="pg-commercial-dates">
      {offer.validFrom && <p><strong>{text.validFrom}:</strong> {formatHotelDate(offer.validFrom, language)}</p>}
      {offer.expiresAt && <p><strong>{text.expires}:</strong> {formatHotelDate(offer.expiresAt, language)}</p>}
      <p className="pg-commercial-muted">{text.dates}</p>{offer.validFrom && <p className="pg-commercial-muted">{text.earliest}</p>}
    </div>}
    {showTerms && <div><h4>{text.terms}</h4><p className="pg-commercial-terms" role="region" aria-label={text.terms} tabIndex={0}>{offer.termsText || "—"}</p></div>}
    <p className="pg-commercial-muted">{text.start}</p>
  </div>;
}

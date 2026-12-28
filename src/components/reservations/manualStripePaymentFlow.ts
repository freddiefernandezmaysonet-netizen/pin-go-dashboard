export type PaymentRequestState="HOLD_STAGED"|"AWAITING_PAYMENT"|"PROCESSING"|"CONFIRMED"|"CLOSED_UNPAID"|"REVIEW";
export type PaymentRequestView={id:string;propertyId:string;clientRequestId?:string;kind?:"DATE_CHANGE";targetReservationId?:string;state:PaymentRequestState;checkIn:string;checkOut:string;amountCents:number;currency:"usd";canEmail:boolean;canCancel?:boolean;cancelRequested?:boolean;reservationNumber?:string;reviewReason?:"PAYMENT_CONFIRMED_AFTER_ARRIVAL_CUTOFF"|"PAYMENT_LINK_WINDOW_UNAVAILABLE"};
export type LinkView={kind:"LINK";request:PaymentRequestView;url:string;expiresAt:number}|{kind:"WAITING_FOR_INVENTORY";request:PaymentRequestView};
const states=new Set(["HOLD_STAGED","AWAITING_PAYMENT","PROCESSING","CONFIRMED","CLOSED_UNPAID","REVIEW"]);
export function parsePaymentRequest(value:unknown,propertyId:string):PaymentRequestView{
 const d=value as PaymentRequestView;
 if(!d||typeof d.id!=="string"||d.propertyId!==propertyId||!states.has(d.state)||
   !/^\d{4}-\d{2}-\d{2}$/.test(d.checkIn)||!/^\d{4}-\d{2}-\d{2}$/.test(d.checkOut)||
   (d.kind==="DATE_CHANGE"&&(typeof d.targetReservationId!=="string"||!d.targetReservationId))||
   !Number.isSafeInteger(d.amountCents)||d.amountCents<=0||d.currency!=="usd")throw Error("INVALID_PAYMENT_RESPONSE");
 return {...d,canEmail:d.canEmail===true&&d.cancelRequested!==true,canCancel:d.canCancel===true,cancelRequested:d.cancelRequested===true};
}
export function parsePaymentLink(value:unknown,propertyId:string,now=Date.now()):LinkView{
 const d=value as LinkView;
 const request=parsePaymentRequest(d?.request,propertyId);
 if(d.kind==="WAITING_FOR_INVENTORY"&&request.state==="HOLD_STAGED")return {kind:d.kind,request};
 if(d.kind!=="LINK"||request.state!=="AWAITING_PAYMENT"||request.cancelRequested||!Number.isFinite(d.expiresAt)||d.expiresAt*1000<=now)
  throw Error("PAYMENT_LINK_UNAVAILABLE");
 const url=new URL(d.url);
 if(url.origin!=="https://checkout.stripe.com"||url.username||url.password)throw Error("INVALID_PAYMENT_LINK");
 return {kind:d.kind,request,url:url.href,expiresAt:d.expiresAt};
}
export function paymentStatusLabel(state:PaymentRequestState,es:boolean){
 const labels:Record<PaymentRequestState,[string,string]>={
 HOLD_STAGED:["Fechas retenidas · preparando enlace","Dates held · preparing link"],
 AWAITING_PAYMENT:["Pendiente de pago","Awaiting payment"],
 PROCESSING:["Stripe está procesando el pago","Stripe payment processing"],
 CONFIRMED:["Reserva confirmada","Reservation confirmed"],
 CLOSED_UNPAID:["Solicitud cerrada sin pago","Request closed unpaid"],
 REVIEW:["Requiere revisión · no liberar fechas manualmente","Review required · do not unblock manually"],
 };return labels[state][es?0:1];
}
export function quoteCents(value:unknown):number|null{
 const cents=Math.round(Number(value)*100);return Number.isSafeInteger(cents)&&cents>0?cents:null;
}
export function isPaymentHold(block:{reason?:unknown}){return block.reason==="MANUAL_PAYMENT_HOLD";}

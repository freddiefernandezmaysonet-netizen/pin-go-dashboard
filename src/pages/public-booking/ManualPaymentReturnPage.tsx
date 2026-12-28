import {useState} from "react";
import {useLocation} from "react-router-dom";
import "./PublicBookingExperience.css";

/** Browser return is not trusted payment evidence. No session, identity,
 * payment status, reservation data, or action is taken from query parameters. */
export default function ManualPaymentReturnPage(){
 const location=useLocation();
 const query=new URLSearchParams(location.search);
 const [es,setEs]=useState(query.get("lang")==="es");
 const back=query.get("return")==="back";
 return <main style={{minHeight:"100vh",background:"#f8fafc",padding:"24px",display:"grid",placeItems:"center",boxSizing:"border-box"}}>
   <section lang={es?"es":"en"} style={{maxWidth:540,width:"100%",boxSizing:"border-box",background:"white",border:"1px solid #e2e8f0",borderRadius:16,padding:"clamp(16px,5vw,32px)",display:"grid",gap:14}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}><strong style={{color:"#0f172a",fontSize:24}}>Pin&amp;Go</strong>
      <div><button type="button" aria-pressed={es} onClick={()=>setEs(true)}>ES</button> <button type="button" aria-pressed={!es} onClick={()=>setEs(false)}>EN</button></div></div>
    <h1 style={{margin:0,fontSize:"clamp(24px,5vw,32px)"}}>{back?(es?"Regresaste de Stripe":"You returned from Stripe"):(es?"Verificación de pago":"Payment verification")}</h1>
    <p style={{margin:0}}>{es?"Esta página no confirma un pago ni una reserva. Pin&Go confirmará la reservación únicamente después de verificar el pago con Stripe.":"This page does not confirm a payment or reservation. Pin&Go will confirm the reservation only after verifying payment with Stripe."}</p>
    <p style={{margin:0}}>{es?"Si este pago corresponde a un cambio de fechas, las fechas originales siguen vigentes hasta recibir la confirmación del cambio.":"If this payment is for a date change, the original dates remain valid until the change is confirmed."}</p>
    <p style={{margin:0}}>{es?"Si proporcionaste tu correo electrónico, revisa tu bandeja de entrada para la confirmación. Si no recibes confirmación o tienes dudas, comunícate con tu anfitrión.":"If you provided your email address, check your inbox for confirmation. If you do not receive confirmation or have questions, contact your host."}</p>
    <p style={{margin:0}}>{es?"Aunque hayas completado el pago en Stripe, no intentes acceder a la propiedad hasta recibir instrucciones de entrada confirmadas.":"Even if you completed Checkout, do not attempt to enter the property until you receive confirmed entry instructions."}</p>
    <p role="status" style={{background:"#fef3c7",padding:12,borderRadius:8,margin:0}}>{es?"No repitas el pago sin verificar primero su estado con el anfitrión.":"Do not repeat the payment without first verifying its status with your host."}</p>
   </section>
 </main>;
}

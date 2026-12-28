import {useState,type CSSProperties} from "react";
import {useLocation} from "react-router-dom";
import {usePublicNoIndex} from "../../lib/publicDocumentMetadata";
import "./PublicBookingExperience.css";

const appearance={
  "--pbe-ink":"#17241f","--pbe-forest":"#173d31","--pbe-forest-deep":"#0f2f27",
  "--pbe-sage":"#849a89","--pbe-sand":"#e9dfc9","--pbe-ivory":"#f8f5ed",
  "--pbe-paper":"#fffdf8","--pbe-line":"rgba(23, 61, 49, 0.17)","--pbe-muted":"#647069",
} as CSSProperties;

/** Browser return is not trusted payment evidence. No session, identity,
 * payment status, reservation data, or action is taken from query parameters. */
export default function ManualPaymentReturnPage(){
 usePublicNoIndex({noReferrer:true});
 const location=useLocation();
 const query=new URLSearchParams(location.search);
 const [es,setEs]=useState(()=>{
   const language=query.get("lang");
   if(language==="es"||language==="en")return language==="es";
   try{return window.localStorage.getItem("pingo_guest_preferred_language")==="es";}catch{return false;}
 });
 const back=query.get("return")==="back";
 return <main className="pbe-success-page pbe-manual-payment-return" style={appearance} lang={es?"es":"en"}>
   <section className="pbe-success-card" aria-labelledby="manual-payment-title">
    <div className="pbe-manual-return-header">
      <img src="/pin-go-logo.png" alt="Pin&Go" className="pbe-manual-return-logo" width="64" height="64"/>
      <div className="pbe-manual-return-language" role="group" aria-label={es?"Idioma":"Language"}>
        <button type="button" aria-pressed={es} onClick={()=>setEs(true)}>ES</button>
        <button type="button" aria-pressed={!es} onClick={()=>setEs(false)}>EN</button>
      </div>
    </div>
    <div className="pbe-success-mark" aria-hidden="true">
      <svg width="31" height="31" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
      </svg>
    </div>
    <div className="pbe-success-eyebrow">{es?"VERIFICACIÓN DE PAGO":"PAYMENT VERIFICATION"}</div>
    <h1 id="manual-payment-title">{back?(es?"Regresaste de Stripe":"You returned from Stripe"):(es?"Gracias.":"Thank you.")}</h1>
    <p className="pbe-success-intro">{es?"Pin&Go confirma tu reservación únicamente después de verificar el pago con Stripe.":"Pin&Go confirms your reservation only after verifying payment with Stripe."}</p>
    <div className="pbe-success-email">
      <span aria-hidden="true">✉</span>
      <div>
        <strong>{es?"Revisa tu correo electrónico":"Check your email"}</strong>
        <p>{es?"Si completaste el pago y proporcionaste tu correo, allí recibirás la confirmación y los próximos pasos para tu estadía.":"If you completed payment and provided your email, you'll receive confirmation and the next steps for your stay there."}</p>
      </div>
    </div>
    <div className="pbe-manual-return-details">
      <p>{es?"Si solicitaste un cambio de fechas, las fechas originales siguen vigentes hasta que se confirme el cambio.":"For a date change, your original dates remain valid until the change is confirmed."}</p>
      <p>{es?"El acceso a la propiedad requiere instrucciones de entrada confirmadas.":"Wait for confirmed entry instructions before accessing the property."}</p>
    </div>
    <p className="pbe-manual-return-note" role="status">{es?"Si no encuentras la confirmación, comunícate con tu anfitrión antes de intentar pagar nuevamente.":"If you don't receive confirmation, contact your host before trying to pay again."}</p>
    <p className="pbe-success-signature">Pin&amp;Go Guest Services</p>
   </section>
 </main>;
}

export type ManualDiscountKind="NONE"|"PERCENT"|"FIXED";
export type ManualDiscountSpec={kind:"PERCENT"|"FIXED";valueMinor:number};
export function parseManualDiscountInput(kind:ManualDiscountKind,value:string):{spec:ManualDiscountSpec|null;error:string|null}{
 if(kind==="NONE")return {spec:null,error:null};
 const normalized=value.trim();
 if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized))return {spec:null,error:"Enter a valid discount with up to two decimals."};
 const [whole="",fraction=""]=normalized.split(".");
 const valueMinor=Number(whole||"0")*100+Number((fraction+"00").slice(0,2));
 if(!Number.isSafeInteger(valueMinor)||valueMinor<=0)return {spec:null,error:"Enter a discount greater than zero."};
 if(kind==="PERCENT"&&valueMinor>10000)return {spec:null,error:"Discount cannot exceed 100%."};
 return {spec:{kind,valueMinor},error:null};
}
export function manualDiscountQuoteMatches(quote:any,spec:ManualDiscountSpec|null){
 const snapshot=quote?.manualDiscountSnapshot;
 return spec?!!snapshot&&snapshot.scope==="ACCOMMODATION"&&snapshot.version===1&&snapshot.kind===spec.kind&&snapshot.valueMinor===spec.valueMinor:!snapshot;
}

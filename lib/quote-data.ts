export type Status = "Draft"|"Sent"|"Awaiting approval"|"Negotiation"|"Won"|"Lost"|"On hold"|"Awaiting response"|"Partial response"|"Quote received"|"Closed";
export type Line = {part:string;description:string;qty:number;price:number;lead:string};
export type RecordItem = {id:string;kind:"customer"|"supplier";company:string;project:string;owner:string;status:Status;currency:string;lines:Line[];date:string;due:string;note:string;source?:string;activity:{date:string;message:string}[]};
export type Settings = {language:"en"|"he";time:string;days:string[];timezone:string;briefing:boolean;channel:"in-app"|"email";threshold:number};
export type Workspace = {records:RecordItem[];settings:Settings;drafts:{id:string;subject:string;body:string}[]};
export const customerStatuses:Status[]=["Draft","Sent","Awaiting approval","Negotiation","Won","Lost","On hold"];
export const supplierStatuses:Status[]=["Draft","Sent","Awaiting response","Partial response","Quote received","Closed"];
export const dateOffset=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10)};
export const total=(r:RecordItem)=>r.lines.reduce((n,l)=>n+l.qty*l.price,0);
export const isOpen=(r:RecordItem)=>!["Won","Lost","Closed"].includes(r.status);
export const isDue=(r:RecordItem)=>isOpen(r)&&r.due<=dateOffset();
export const currency=(v:number,c="USD")=>new Intl.NumberFormat("en-US",{style:"currency",currency:c,maximumFractionDigits:0}).format(v);
export function seed(variant=0):Workspace {
 const data=[
 ["Q-1028","customer","Aster Dynamics","Flight control harness","Dana","Sent","CBL-2048","Shielded harness",500,12.5,-12,-2],
 ["Q-1027","customer","Nova Motion","Servo controller","Noam","Negotiation","CON-3321","Industrial connector",2400,4.25,-8,1],
 ["Q-1026","customer","Vertex Optics","Optical module","Dana","Awaiting approval","CBL-7810","Power cable",320,35,-15,0],
 ["Q-1025","customer","Orion Systems","Control panel","Maya","Won","PWR-1200","Power module",100,185,-17,-8],
 ["Q-1024","customer","Aster Dynamics","Test fixture","Noam","Sent","CON-3321","Industrial connector",600,4.5,-5,3],
 ["Q-1023","customer","Helix Robotics","Robot arm","Maya","Draft","CBL-2048","Shielded harness",1500,11.8,-2,5],
 ["Q-1022","customer","Nova Motion","Prototype","Dana","Lost","CON-7350","D-sub connector",200,18,-20,-10],
 ["R-2014","supplier","Silverlink Cables","Flight control harness","Maya","Awaiting response","CBL-2048","Shielded harness",500,0,-9,-3],
 ["R-2013","supplier","Vantage Components","Servo controller","Noam","Partial response","CON-3321","Industrial connector",2400,2.1,-6,0],
 ["R-2012","supplier","Pacific Wireworks","Optical module","Maya","Quote received","CBL-7810","Power cable",320,17,-4,2],
 ["R-2011","supplier","Silverlink Cables","Robot arm","Dana","Awaiting response","CBL-2048","Shielded harness",1500,0,-3,4]
 ] as const;
 const records:RecordItem[]=data.slice(0,variant?5:undefined).map(([id,kind,company,project,owner,status,part,description,qty,price,ago,due])=>({id,kind,company:variant?"Bluepeak "+company.split(" ")[1]:company,project,owner,status,currency:"USD",lines:[{part,description,qty,price,lead:"4 weeks"}],date:dateOffset(ago),due:dateOffset(due),note:"Synthetic demonstration record",activity:[{date:dateOffset(ago),message:"Created demo record"}]}));
 return {records,settings:{language:"en",time:"08:00",days:["Sun","Mon","Tue","Wed","Thu"],timezone:"Asia/Jerusalem",briefing:true,channel:"in-app",threshold:4},drafts:[]};
}
export function extractEmail(body:string):Partial<RecordItem> {
 const company=body.match(/(?:company|customer|supplier|לקוח|ספק)\s*[:：]\s*([^\r\n]+)/i)?.[1]||"";
 const project=body.match(/(?:project|פרויקט)\s*[:：]\s*([^\r\n]+)/i)?.[1]||"";
 const part=body.match(/(?:part(?:\s*(?:number|no\.?))?|p\/?n|מק[״"׳']?ט)\s*[:：#]?\s*([A-Z0-9][A-Z0-9_.\/-]{2,})/i)?.[1]||"";
 const qty=body.match(/(?:qty|quantity|כמות)\s*[:：]?\s*([\d,]+)/i)?.[1]||body.match(/([\d,]+)\s*(?:pcs|units|יחידות)/i)?.[1];
 const price=body.match(/(?:unit price|price|מחיר)\s*[:：]?\s*(?:USD|EUR|ILS|[$€₪])?\s*([\d,.]+)/i)?.[1]||body.match(/[$€₪]\s*([\d,.]+)\s*(?:each|per unit|\/pc)/i)?.[1];
 const c=/[€]|\bEUR\b/i.test(body)?"EUR":/[₪]|\bILS\b/i.test(body)?"ILS":/[$]|\bUSD\b/i.test(body)?"USD":"";
 return {company,project,currency:c,lines:[{part,description:"",qty:qty?Number(qty.replaceAll(",","")):0,price:price?Number(price.replaceAll(",","")):0,lead:body.match(/(?:lead time|זמן אספקה)\s*[:：]\s*([^\r\n]+)/i)?.[1]||""}],source:body};
}

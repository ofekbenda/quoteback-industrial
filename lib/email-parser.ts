import type {RecordItem,Line,PriceTier} from "./quote-data";
type Match={qty:number;price:number;currency:string};
export type Extraction={record:Partial<RecordItem>;warnings:string[]};
const normalize=(s:string)=>s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u200b\u200c\u200d]/g,"").replace(/\r/g,"").replace(/\u00a0/g," ");
const number=(s:string)=>Number(s.replace(/,/g,""));
const currencyOf=(s:string)=>/€|\bEUR\b/i.test(s)?"EUR":/₪|\bILS\b/i.test(s)?"ILS":/\$|\bUSD\b/i.test(s)?"USD":"";
const token="[A-Z0-9][A-Z0-9_.\\/-]{2,}";
const validPart=(s:string)=>/[A-Z]/i.test(s)&&/\d/.test(s)&&!/^\d{4}[-/]\d/.test(s);
const quoteHeading=/(?:להלן\s+(?:ה)?מחיר(?:ים|ון)?|מחיר(?:ים|ון)?\s+(?:פר|לכל|לקיט|ליחידה)|(?:please find|below|following)\s+(?:our\s+)?(?:quote|quotation|prices?|pricing)|(?:unit\s+prices?|price\s+tiers|pricing\s+per\s+(?:kit|unit))\s*:)/i;
const boundary=/^(?:From|Sent|To|Cc|Subject|Date|מאת|נשלח|אל|עותק|נושא)\s*[:：]|^\[Quoted text hidden\]|^.{1,100}<[^>]+@[^>]+>\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),|$)/i;
function cleanLines(s:string){return normalize(s).split(/[\n\f]/).map(x=>x.trim()).filter(x=>x&&!/^https?:\/\//i.test(x)&&!/^\d+\/\d+$/.test(x)&&!/^\d{1,2}\/\d{1,2}\/\d{2,4},\s+\d/.test(x)&&!/^.+ Mail - (?:Fwd:|Re:)/i.test(x));}
function leadOf(s:string){
 for(const l of s.split("\n")){if(!/(?:lead\s*time|delivery\s*time|זמן\s*אספקה)/i.test(l))continue;
 const duration=l.match(/(\d+(?:\s*[-–]\s*\d+)?)\s*(weeks?|days?|שבועות|ימים)/i)||l.match(/(weeks?|days?|שבועות|ימים)[.\s]*(\d+(?:\s*[-–]\s*\d+)?)/i);
 if(duration){const range=duration[1].match(/\d/)?duration[1]:duration[2],unit=duration[1].match(/\d/)?duration[2]:duration[1];return range.trim()+" "+(/שבועות/i.test(unit)?"weeks":/ימים/i.test(unit)?"days":unit);}
 const forward=l.match(/(?:lead\s*time|delivery\s*time|זמן\s*אספקה)[ \t]*[:：][ \t]*(.+)/i);if(forward)return forward[1].trim().replace(/^\.+|\.+$/g,"");
 }
 return "";
}
function dateOf(s:string){const matches=[...s.matchAll(/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+([A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2}|\d{1,2}\s+[A-Za-z]{3,9}\s+20\d{2})/gi)];const raw=matches.at(-1)?.[1];if(!raw)return "";const d=new Date(raw);return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):"";}
function pair(line:string,contextCurrency:string,allowBare=false):Match|null{
 const m=line.match(/^\s*[.·•]?\s*((?:(?:USD|EUR|ILS|[$€₪])\s*)?\d[\d,]*(?:\.\d+)?\s*(?:USD|EUR|ILS|[$€₪])?)\s*(?:=|:|→|–|\s+-\s+)\s*((?:(?:USD|EUR|ILS|[$€₪])\s*)?\d[\d,]*(?:\.\d+)?\s*(?:USD|EUR|ILS|[$€₪])?)\s*(?:[.]\s*)?$/i);
 if(!m)return null;
 const a=number(m[1].replace(/[^\d,.]/g,"")),b=number(m[2].replace(/[^\d,.]/g,""));const ac=currencyOf(m[1]),bc=currencyOf(m[2]);
 if(ac&&bc)return null;
 let qty=ac?b:bc?a:Math.min(a,b),price=ac?a:bc?b:Math.max(a,b),currency=ac||bc||contextCurrency;
 if(!ac&&!bc&&(!allowBare||!currency||a===b))return null;
 if(!Number.isInteger(qty)||qty<=0||!Number.isFinite(price)||price<0)return null;
 return {qty,price,currency};
}
function companyFrom(header:string,kind:"customer"|"supplier"){
 const explicit=header.match(new RegExp("(?:^|\\n)(?:"+(kind==="customer"?"customer|לקוח":"supplier|ספק")+"|company)\\s*[:：]\\s*([^\\n]+)","i"));
 if(explicit)return {value:explicit[1].trim(),inferred:false};
 const row=kind==="customer"?header.match(/(?:^|\n)To:\s*([^\n]+)/i):header.match(/(?:^|\n)From:\s*([^\n]+)/i);
 const domain=(row?.[1]||"").match(/@([a-z0-9-]+)(?:\.[a-z0-9-]+)+/i)?.[1];
 if(domain&&!/^(gmail|outlook|hotmail|yahoo|icloud)$/i.test(domain))return {value:domain.charAt(0).toUpperCase()+domain.slice(1),inferred:true};
 return {value:"",inferred:false};
}
export function parseCommercialEmail(body:string,kind:"customer"|"supplier"="customer"):Extraction{
 const warnings:string[]=[];const lines=cleanLines(body);const text=lines.join("\n");
 const positions=lines.map((l,i)=>quoteHeading.test(l)?i:-1).filter(i=>i>=0);
 const blocks=positions.map((i)=>{
   let end=i+1;while(end<lines.length&&!boundary.test(lines[end])&&!quoteHeading.test(lines[end])&&end-i<55)end++;
   const rows=lines.slice(i,end);const block=rows.join("\n");
   const header=lines.slice(Math.max(0,i-14),i).join("\n");
   const c=currencyOf(block);const bare=rows.some(r=>pair(r,c)!==null);
   return {i,end,block,header,date:dateOf(header),pairs:rows.map(r=>pair(r,c,bare)).filter((m):m is Match=>m!==null)};
 }).filter(b=>b.pairs.length>0);
 const selected=blocks.slice().sort((a,b)=>a.date&&b.date?b.date.localeCompare(a.date)||b.i-a.i:b.i-a.i)[0];
 if(blocks.length>1)warnings.push("Multiple quotation versions detected; latest dated price list selected.");
 const selectedText=selected?.block||text;const selectedContext=selected?.header||text;
 const subject=text.match(/(?:^|\n)(?:Subject|נושא)\s*[:：]\s*(?:RE:|Fwd:)?\s*([^\n]+)/i)?.[1]||text.match(/(?:^|\n)(?:Fwd:|Re:)\s*([^\n]+)/i)?.[1]||"";
 const project=text.match(/(?:^|\n)(?:project|פרויקט)\s*[:：]\s*([^\n]+)/i)?.[1]||subject;
 const company=companyFrom(selectedContext,kind);if(company.inferred)warnings.push("Company suggested from email domain; verify it.");
 const explicitParts=[...text.matchAll(new RegExp("(?:^|\\n)(?:part(?:\\s*(?:number|no\\.?))?|p\\/?n|מק[״\"׳']?ט)\\s*[:：#]\\s*("+token+")","gi"))].map(m=>m[1]).filter(validPart);
 let tablePart="",description="";
 // Printed mail tables often place component/revision and customer P.N. in adjacent cells, or on distinct lines.
 for(let i=0;i<lines.length;i++){
  if(!/(?:component\s*(?:number)?|customer\s*p\.?\s*n\.?|[A-Za-z]+\s+P\.?N\.?|object description)/i.test(lines[i]))continue;
  const region=lines.slice(i,Math.min(i+9,lines.length)).join(" ");
  const tokens=[...region.matchAll(new RegExp("\\b("+token+")\\b","g"))].map(m=>m[1]).filter(validPart);
  if(tokens.length){const unique=[...new Set(tokens)];tablePart=unique.find(p=>unique.some(other=>other!==p&&other.startsWith(p+"_")))||unique[0];const related=unique.length===1||unique.every(x=>x===tablePart||x.startsWith(tablePart+"_"));if(!related){tablePart="";continue}const desc=region.match(/(?:object description\s+)?(?:[A-Z][A-Z0-9 -]*\b(?:CABLE ASSEMBLY|HARNESS|CONNECTOR))\b/i)?.[0];description=desc?.replace(/^object description\s+/i,"").replace(new RegExp("^"+tablePart.replace(/[.*+?^{}()|[\]\\]/g,"\\$&")+"\\s+","i"),"").trim()||"";break}
 }
 const parts=[...new Set([...explicitParts,tablePart].filter(Boolean))];const part=parts.length===1?parts[0]:"";
 if(parts.length>1)warnings.push("Multiple part numbers found; confirm which item the price list belongs to.");
 let c=selected?currencyOf(selectedText):currencyOf(text);let rows:Line[]=[];
 if(selected){
  const currencies=[...new Set(selected.pairs.map(p=>p.currency).filter(Boolean))];if(currencies.length!==1){c="";warnings.push("Mixed or missing currencies; verify every price before saving.");}else c=currencies[0];
  const unique=new Map<number,PriceTier>();let conflict=false;
  for(const p of selected.pairs){if(unique.has(p.qty)&&unique.get(p.qty)?.price!==p.price)conflict=true;unique.set(p.qty,{qty:p.qty,price:p.price});}
  if(conflict)warnings.push("Conflicting prices at the same quantity; verify against the source.");
  const tiers=[...unique.values()].sort((a,b)=>a.qty-b.qty);
  const lead=leadOf(selectedText);
  rows=[{part,description,qty:tiers.length===1?tiers[0].qty:0,price:tiers.length===1?tiers[0].price:0,lead,priceTiers:tiers.length>1?tiers:undefined}];
  if(tiers.length>1)warnings.push("Quantity tiers are alternatives, not additive. No opportunity value until a quantity tier is selected.");
  if(selected.pairs.some(p=>!currencyOf(selectedText.split("\n").find(l=>pair(l,c,true)?.qty===p.qty)||"")))warnings.push("One or more tier currencies inferred from the same price list; confirm.");
 }else{
  const qty=text.match(/(?:qty|quantity|כמות)\s*[:：]?\s*([\d,]+)/i)?.[1]||text.match(/([\d,]+)\s*(?:pcs|units|יחידות)/i)?.[1];
  const price=text.match(/(?:unit price|price|מחיר)\s*[:：]\s*(?:USD|EUR|ILS|[$€₪])?\s*([\d,.]+)/i)?.[1]||text.match(/[$€₪]\s*([\d,.]+)\s*(?:each|per unit|\/pc)/i)?.[1];
  rows=[{part,description,qty:qty?number(qty):0,price:price?number(price):0,lead:leadOf(text)}];if(!price)warnings.push("No explicit unit price found; review source.");
 }
 if(!part)warnings.push("Part number requires confirmation.");
 if(!company.value)warnings.push("Company requires confirmation.");
 if(!c)warnings.push("Currency requires confirmation.");
 if(selected&&/(?:מחירים[^\n]{0,35}(?:אינם רלוונטיים|לא רלוונטיים)|prices?[^\n]{0,40}(?:no longer valid|not valid|obsolete))/i.test(lines.slice(selected.end).join("\n")))warnings.push("A subsequent message may invalidate pricing; review the thread.");
 return {record:{company:company.value,project:project.trim(),currency:c,lines:rows,source:body,...(selected?.date?{date:selected.date}:{})},warnings};
}

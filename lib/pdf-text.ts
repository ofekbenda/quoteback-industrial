/** Browser-side PDF text extraction. No upload or OCR; preserve text in page/line order. */
type PdfItem={str:string;transform:number[];hasEOL?:boolean;dir?:string};
type PdfPage={getTextContent():Promise<{items:unknown[]}>};
type PdfDocument={numPages:number;getPage(n:number):Promise<PdfPage>;destroy():Promise<void>};
export async function extractPdfDocument(doc:PdfDocument):Promise<string>{
 try{
  if(doc.numPages>100)throw new Error("PDF_TOO_LONG");
  const pages:string[]=[];
  for(let p=1;p<=doc.numPages;p++){
   const page=await doc.getPage(p);const content=await page.getTextContent();
   const lines:string[]=[];let line:string[]=[];let lastY:number|undefined;
   const flush=()=>{const text=line.join(" ").replace(/[ \t]+/g," ").trim();if(text)lines.push(text);line=[]};
   for(const raw of content.items){
    if(typeof raw!=="object"||raw===null||!("str" in raw)||!("transform" in raw))continue;
    const item=raw as PdfItem;const y=item.transform[5];const text=item.str.trim();
    if(lastY!==undefined&&Math.abs(y-lastY)>2)flush();
    if(text)line.push(text);lastY=y;
    if(item.hasEOL){flush();lastY=undefined}
   }
   flush();pages.push(lines.join("\n"));
  }
  const text=pages.join("\n\f\n");
  if(!text.trim())throw new Error("PDF_NO_TEXT");
  if(text.length>50000)throw new Error("TEXT_TOO_LONG");
  return text;
 }finally{await doc.destroy()}
}
export async function readPdfFile(file:File):Promise<string>{
 const pdf=await import("pdfjs-dist");
 // The Vite config copies the worker from the installed PDF.js package into public/.
 // Avoid importing the worker through Vite, which can fail in dev dependency analysis.
 pdf.GlobalWorkerOptions.workerSrc=`/pdf.worker.min.mjs?v=${encodeURIComponent(pdf.version)}`;
 const bytes=new Uint8Array(await file.arrayBuffer());
 const task=pdf.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true});
 const doc=await task.promise;
 return extractPdfDocument(doc);
}

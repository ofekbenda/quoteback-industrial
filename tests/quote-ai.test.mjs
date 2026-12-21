import test from "node:test";
import assert from "node:assert/strict";
import {extractWithAI} from "../scripts/vite/quote-ai.mjs";
const sample={kind:"customer",company:"Synthetic Labs",project:"Demo harness",reference:"",date:"2026-11-21",currency:"USD",lines:[{part:"H-440",description:"Harness",qty:100,price:12.5,lead:"4 weeks",priceTiers:[],evidence:"100 units at USD 12.50"}],summary:"Latest offer.",warnings:[]};
const input={direction:"auto",company:"Demo Distribution",filename:"PQ260123.pdf",text:"Please find offer",pdf:"JVBERi0="};
test("PDF, strict schema, PQ and populated line",async()=>{
 const r=await extractWithAI(input,"fake-key","test-model",async(url,opts)=>{
 const request=JSON.parse(opts.body);assert.equal(request.store,false);assert.equal(request.text.format.strict,true);assert.equal(request.input[0].content[1].type,"input_file");assert.equal(request.input[0].content[1].file_data,"data:application/pdf;base64,JVBERi0=");return {ok:true,json:async()=>({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify(sample)}]}]})};
 });
 assert.equal(r.kind,"customer");assert.equal(r.record.reference,"PQ260123");assert.equal(r.record.company,"Synthetic Labs");assert.equal(r.record.lines[0].qty,100);assert.equal(r.record.lines[0].price,12.5);assert.match(r.record.note,/100 units/);
});
test("unknown and alternative quantities remain unselected",async()=>{
 const s={...sample,kind:"unknown",company:"",currency:"unknown",lines:[{...sample.lines[0],qty:100,price:20,priceTiers:[{qty:100,price:15},{qty:200,price:13}]}]};
 const r=await extractWithAI({...input,filename:"",pdf:undefined},"fake","test",async()=>({ok:true,json:async()=>({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify(s)}]}]})}));
 assert.equal(r.kind,"unknown");assert.equal(r.record.lines[0].qty,0);assert.equal(r.record.lines[0].price,0);assert.equal(r.record.currency,"");assert.ok(r.warnings.length);
});
test("reject incomplete responses",async()=>{await assert.rejects(extractWithAI(input,"fake","test",async()=>({ok:true,json:async()=>({status:"incomplete"})})),/AI_INCOMPLETE/)});

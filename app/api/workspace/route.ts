import { getChatGPTUser } from "../../chatgpt-auth";
import {getDb} from "../../../db";
import {organizations,memberships,workspaces} from "../../../db/schema";
import {and,eq} from "drizzle-orm";
import {seed} from "../../../lib/quote-data";
import {z} from "zod";
export const dynamic="force-dynamic";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
const line=z.object({part:z.string().max(150),description:z.string().max(500),qty:z.number().finite().nonnegative(),price:z.number().finite().nonnegative(),lead:z.string().max(100),priceTiers:z.array(z.object({qty:z.number().int().positive(),price:z.number().finite().nonnegative()})).max(100).optional()});
const record=z.object({id:z.string().max(80),kind:z.enum(["customer","supplier"]),company:z.string().max(200),reference:z.string().max(80).optional(),project:z.string().max(200),owner:z.string().max(100),status:z.enum(["Draft","Sent","Awaiting approval","Negotiation","Won","Lost","On hold","Awaiting response","Partial response","Quote received","Closed"]),currency:z.enum(["USD","EUR","ILS"]),lines:z.array(line).min(1).max(100),date:z.string().max(20),due:z.string().max(20),note:z.string().max(10000),source:z.string().max(50000).optional(),activity:z.array(z.object({date:z.string().max(40),message:z.string().max(300)})).max(500)});
const shape=z.object({records:z.array(record).max(1000),settings:z.object({language:z.enum(["en","he"]),time:z.string().regex(/^\d\d:\d\d$/),days:z.array(z.string()).max(7),timezone:z.string().max(80),briefing:z.boolean(),channel:z.enum(["in-app","email"]),threshold:z.number().int().min(1).max(60)}),drafts:z.array(z.object({id:z.string(),subject:z.string().max(500),body:z.string().max(20000)})).max(500)});
async function ensure(userId:string){
 const db=getDb(); const ids=[userId+":demo-a",userId+":demo-b"];
 for(let i=0;i<ids.length;i++){
   await db.insert(organizations).values({id:ids[i],name:i?"Bluepeak Distribution":"Apex Industrial",createdBy:userId}).onConflictDoNothing();
   await db.insert(memberships).values({orgId:ids[i],userId,role:"admin"}).onConflictDoNothing();
   await db.insert(workspaces).values({orgId:ids[i],data:JSON.stringify(seed(i))}).onConflictDoNothing();
 }
 return db;
}
export async function GET(req:Request){
 const user=await getChatGPTUser();if(!user)return json({error:"Sign-in required"},401);
 try{
 const db=await ensure(user.userId);
 const orgs=await db.select({id:organizations.id,name:organizations.name,role:memberships.role}).from(memberships).innerJoin(organizations,eq(organizations.id,memberships.orgId)).where(eq(memberships.userId,user.userId));
 const orgId=new URL(req.url).searchParams.get("org")||orgs[0]?.id;
 const membership=orgs.find(o=>o.id===orgId);if(!membership)return json({error:"Access denied"},403);
 const [row]=await db.select().from(workspaces).where(eq(workspaces.orgId,orgId));
 if(!row)return json({error:"Workspace unavailable"},404);
 if(membership.role!=="admin"&&membership.role!=="manager")return json({error:"Role not enabled for this initial build"},403);
 return json({user:{name:user.displayName},orgs,orgId,revision:row.revision,data:JSON.parse(row.data)});
 }catch(e){console.error("workspace read failed",e);return json({error:"Workspace unavailable"},503)}
}
export async function PUT(req:Request){
 const user=await getChatGPTUser();if(!user)return json({error:"Sign-in required"},401);
 if(req.headers.get("sec-fetch-site")==="cross-site")return json({error:"Cross-origin request denied"},403);
 try{
 const body=z.object({orgId:z.string(),revision:z.number().int().nonnegative(),data:z.unknown()}).parse(await req.json()); const org=body.orgId;
 if(typeof org!=="string"||!Number.isInteger(body.revision))return json({error:"Invalid request"},400);
 const parsed=shape.safeParse(body.data);if(!parsed.success)return json({error:"Invalid workspace data"},400);
 const db=getDb();
 const [m]=await db.select().from(memberships).where(and(eq(memberships.orgId,org),eq(memberships.userId,user.userId)));
 if(!m||!["admin","manager"].includes(m.role))return json({error:"Access denied"},403);
 const rows=await db.update(workspaces).set({data:JSON.stringify(parsed.data),revision:body.revision+1}).where(and(eq(workspaces.orgId,org),eq(workspaces.revision,body.revision))).returning({revision:workspaces.revision});
 if(!rows.length)return json({error:"Workspace changed. Reload before saving."},409);
 return json({revision:rows[0].revision});
 }catch(e){console.error("workspace write failed",e);return json({error:"Could not save"},503)}
}

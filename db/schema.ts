import { sqliteTable, text, integer, primaryKey } from "drizzle-orm/sqlite-core";
export const organizations = sqliteTable("organizations", {
  id: text("id").primaryKey(), name: text("name").notNull(), createdBy: text("created_by").notNull(),
});
export const memberships = sqliteTable("memberships", {
  orgId: text("org_id").notNull().references(()=>organizations.id),
  userId: text("user_id").notNull(), role: text("role",{enum:["admin","manager","sales","procurement"]}).notNull(),
},t=>[primaryKey({columns:[t.orgId,t.userId]})]);
export const workspaces = sqliteTable("workspaces", {
  orgId: text("org_id").primaryKey().references(()=>organizations.id), data: text("data").notNull(),
  revision: integer("revision").notNull().default(0),
});

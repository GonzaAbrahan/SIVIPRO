import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
let instance: ReturnType<typeof drizzle<typeof schema>> | null = null;
export function getDb(){if(!process.env.DATABASE_URL) throw new Error("DATABASE_URL no configurada");if(!instance) instance=drizzle(neon(process.env.DATABASE_URL),{schema});return instance;}


export function getSql(){
 if(!process.env.DATABASE_URL)throw new Error("Database not configured");
 return neon(process.env.DATABASE_URL);
}

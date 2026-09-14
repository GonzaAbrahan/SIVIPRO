import {neon} from "@neondatabase/serverless";
import {drizzle} from "drizzle-orm/neon-http";
import {migrate} from "drizzle-orm/neon-http/migrator";

if(!process.env.DATABASE_URL){
 console.error("DATABASE_URL no configurada: no se pueden aplicar migraciones.");
 process.exit(1);
}
const db=drizzle(neon(process.env.DATABASE_URL));
await migrate(db,{migrationsFolder:"./drizzle"});
console.log("Migraciones PostgreSQL aplicadas correctamente.");

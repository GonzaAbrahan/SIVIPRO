import {neon} from '@neondatabase/serverless';
import {readMigrationFiles} from 'drizzle-orm/migrator';
import {applyMigrations} from './migration-engine.mjs';

try{process.loadEnvFile('.env.local')}catch(error){if(error.code!=='ENOENT'){console.error('No se pudo leer la configuración local.');process.exit(1)}}
if(!process.env.DATABASE_URL){console.error('DATABASE_URL no configurada. Usá el entorno de la base objetivo o .env.local.');process.exit(1)}
try{
 const sql=neon(process.env.DATABASE_URL);
 const adapter={execute:(text,params=[])=>sql.query(text,params),transaction:statements=>sql.transaction(statements.map(s=>sql.query(s.text,s.params)))};
 const count=await applyMigrations(adapter,readMigrationFiles({migrationsFolder:'./drizzle'}));
 console.log(`${count} migraciones aplicadas. Cada migración y su registro se confirmaron juntos.`);
}catch{
 // Provider error objects may embed the SQL, values and connection details.
 console.error('Migración interrumpida. No se imprimen datos sensibles. Revisá conexión, permisos o duplicados antes de reintentar. La migración fallida se revierte; las anteriores ya confirmadas se conservan.');
 process.exitCode=1;
}

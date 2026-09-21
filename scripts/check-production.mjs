import {readFileSync} from 'node:fs';
import {neon} from '@neondatabase/serverless';
if(process.env.VERCEL_ENV!=='production')process.exit(0);
const required=['DATABASE_URL','CLERK_SECRET_KEY','NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'];
const missing=required.filter(name=>!process.env[name]);
if(!process.env.BLOB_READ_WRITE_TOKEN&&!process.env.VERCEL_OIDC_TOKEN){
 console.error('Blob requiere BLOB_READ_WRITE_TOKEN o VERCEL_OIDC_TOKEN.');process.exit(1);
}
if(missing.length){console.error('Configuración de producción incompleta:',missing.join(', '));process.exit(1)}
if(!process.env.CLERK_SECRET_KEY.startsWith('sk_live_')||!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.startsWith('pk_live_')){
 console.error('Producción requiere claves de producción de Clerk. No se muestran sus valores.');process.exit(1);
}
try{
 const sql=neon(process.env.DATABASE_URL);
 const [schema]=await sql`SELECT to_regclass('limites_api') AS limits,to_regclass('liquidaciones') AS settlements,to_regclass('importaciones') AS imports,to_regclass('insumos') AS supplies,to_regclass('vinedos') AS vineyards,to_regclass('vinedo_variedades') AS vineyard_varieties,to_regclass('liquidaciones_sia') AS sia_settlements,to_regclass('precios_vino') AS wine_prices`;
 if(Object.values(schema).some(v=>v===null))throw Error();
 const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
 const expected=Math.max(...journal.entries.map(entry=>entry.when));
 const [migrated]=await sql`SELECT max(created_at)::text AS latest FROM drizzle.__drizzle_migrations`;
 if(Number(migrated.latest||0)<expected)throw Error();
 const [admins]=await sql`SELECT count(*)::integer AS total FROM usuarios WHERE rol='administrador' AND activo`;
 if(!admins.total&&!process.env.BOOTSTRAP_ADMIN_USER_ID&&!process.env.BOOTSTRAP_ADMIN_EMAIL){
  console.error('Falta designar al administrador inicial mediante BOOTSTRAP_ADMIN_USER_ID o BOOTSTRAP_ADMIN_EMAIL.');process.exit(1)
 }
 console.log('Configuración mínima de producción verificada.');
}catch{console.error('No se pudo verificar la base. Aplicá las migraciones en la base correcta y verificá la conexión antes de publicar.');process.exit(1)}

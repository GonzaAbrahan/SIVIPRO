/** The adapter exposes execute(text, params) and an atomic transaction of statements. */
export async function applyMigrations(client,migrations){
 await client.execute('CREATE SCHEMA IF NOT EXISTS drizzle');
 await client.execute('CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)');
 const rows=await client.execute('SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1');
 const latest=rows.length?Number(rows[0].created_at):-1;
 let applied=0;
 for(const migration of migrations){
  if(migration.folderMillis<=latest)continue;
  const atomic=[];
  for(const statement of migration.sql){
   if(!statement.trim())continue;
   // PostgreSQL requires a commit before using a newly added enum value.
   // Only the idempotent ADD VALUE form may run outside the migration transaction.
   if(/^\s*ALTER TYPE\s+"?[a-z_]+"?\s+ADD VALUE IF NOT EXISTS\s+'[^']+';?\s*$/i.test(statement))await client.execute(statement);
   else atomic.push({text:statement,params:[]});
  }
  await client.transaction([
   {text:'SELECT pg_advisory_xact_lock(736484712)',params:[]},
   ...atomic,
   {text:'INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES($1,$2)',params:[migration.hash,migration.folderMillis]}
  ]);
  applied++;
 }
 return applied;
}

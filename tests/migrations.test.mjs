import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readMigrationFiles} from 'drizzle-orm/migrator';
import {applyMigrations} from '../scripts/migration-engine.mjs';
function adapter(db){return {execute:(s,p=[])=>db.query(s,p).then(r=>r.rows),transaction:statements=>db.transaction(async tx=>{for(const s of statements)await tx.query(s.text,s.params)})}}
test('fresh installation handles enum changes and is idempotent',async()=>{const db=new PGlite();try{const migrations=readMigrationFiles({migrationsFolder:'./drizzle'});assert.equal(await applyMigrations(adapter(db),migrations),migrations.length);assert.equal(await applyMigrations(adapter(db),migrations),0);const r=await db.query("SELECT to_regclass('liquidaciones') AS name");assert.equal(r.rows[0].name,'liquidaciones');}finally{await db.close()}});
test('failed migration rolls back its DDL and journal, preserving earlier migrations',async()=>{const db=new PGlite();try{const migrations=[{hash:'one',folderMillis:1,sql:['CREATE TABLE previous_ok(id integer)']},{hash:'two',folderMillis:2,sql:['CREATE TABLE must_rollback(id integer)','INSERT INTO missing_table VALUES(1)']}];await assert.rejects(applyMigrations(adapter(db),migrations));const r=await db.query("SELECT to_regclass('previous_ok') AS before, to_regclass('must_rollback') AS after");assert.equal(r.rows[0].before,'previous_ok');assert.equal(r.rows[0].after,null);assert.equal((await db.query('SELECT count(*)::integer AS n FROM drizzle.__drizzle_migrations')).rows[0].n,1)}finally{await db.close()}});

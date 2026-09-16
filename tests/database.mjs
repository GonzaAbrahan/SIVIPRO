import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)).replace(/[\\/]$/,'');
const db=new PGlite();
for(const f of (await fs.readdir(root+'/drizzle')).filter(f=>f.endsWith('.sql')).sort())for(const statement of (await fs.readFile(root+'/drizzle/'+f,'utf8')).split('--> statement-breakpoint'))if(statement.trim())await db.exec(statement);
let passed=0;
async function check(name,fn){await fn();passed++;console.log('PASS '+name)}
const owner='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002',receipt='20000000-0000-4000-8000-000000000001';
await db.query(`INSERT INTO productores(id,nombre,cuit) VALUES ($1,'Prueba A','20123456780'),($2,'Prueba B','20123456781')`,[owner,other]);
await db.query(`INSERT INTO recepciones(id,productor_id,numero_vale,fecha_hora,variedad,peso_bruto,tara,peso_neto) VALUES($1,$2,'TEST',now(),'Malbec',1000,100,900)`,[receipt,owner]);
const access={usuario:{proveedorId:'user_test',rol:'administrador'}};
const tag=(strings,...values)=>db.query(strings.reduce((s,v,i)=>s+v+(i<values.length?'$'+(i+1):''),''),values).then(r=>r.rows);
async function statements(path){return [...(await fs.readFile(root+'/'+path,'utf8')).matchAll(/sql`([^`]+)`/g)].map(m=>m[1]);}
const inv=await statements('app/api/insumos/route.ts');
function invoke(template,values){return new Function('sql','v','id','access','a',`return sql\`${template}\``)(tag,values,values.id,access,access)}
const item={id:crypto.randomUUID(),codigo:'TEST-1',nombre:'Insumo de prueba',unidad:'kg',lote:'A',vencimiento:null,precioCentavos:500};
await invoke(inv.find(s=>s.includes('WITH created')),item);
const move=inv.find(s=>s.includes('WITH changed'));
await check('movement and audit commit together',async()=>{await invoke(move,{id:crypto.randomUUID(),insumoId:item.id,productorId:null,cantidad:10,motivo:'Ingreso de prueba'});const r=await db.query('select stock from insumos where id=$1',[item.id]);assert.equal(r.rows[0].stock,'10.000')});
await check('negative stock is rejected',async()=>{assert.equal((await invoke(move,{id:crypto.randomUUID(),insumoId:item.id,productorId:owner,cantidad:-11,motivo:'Retiro excesivo'})).length,0);});
await check('duplicate operation rolls back stock',async()=>{const v={id:crypto.randomUUID(),insumoId:item.id,productorId:owner,cantidad:-2,motivo:'Retiro de prueba'};await invoke(move,v);await assert.rejects(invoke(move,v));assert.equal((await db.query('select stock from insumos where id=$1',[item.id])).rows[0].stock,'8.000')});
await check('expired lot cannot be issued',async()=>{await db.query(`UPDATE insumos SET vencimiento='2000-01-01' WHERE id=$1`,[item.id]);assert.equal((await invoke(move,{id:crypto.randomUUID(),insumoId:item.id,productorId:owner,cantidad:-1,motivo:'Vencido'})).length,0)});
const settlements=await statements('app/api/liquidaciones/route.ts');
const create=settlements.find(s=>s.includes('WITH selected'));
const v={id:crypto.randomUUID(),productorId:owner,recepciones:[receipt],precioCentavos:100,bonificacionCentavos:500,descuentoCentavos:200,detalle:'Prueba de liquidación'};
await check('cannot settle another producer receipts',async()=>{assert.equal((await invoke(create,{...v,productorId:other})).length,0)});
await check('settlement amount is computed by database',async()=>{const r=await invoke(create,v);assert.equal(r[0].total_centavos,90300);});
await check('receipt cannot be settled twice',async()=>{assert.equal((await invoke(create,{...v,id:crypto.randomUUID()})).length,0)});
const update=settlements.find(s=>s.includes('WITH changed'));
await check('only draft can be issued',async()=>{assert.equal((await invoke(update,{id:v.id,accion:'emitir'})).length,1);assert.equal((await invoke(update,{id:v.id,accion:'emitir'})).length,0)});
await check('annulment preserves history and releases receipts',async()=>{await invoke(update,{id:v.id,accion:'anular',motivo:'Corrección de prueba'});assert.equal((await invoke(create,{...v,id:crypto.randomUUID()})).length,1);assert.equal((await db.query('select count(*) from liquidaciones')).rows[0].count,2)});
const limit=(await statements('lib/rate-limit.ts'))[0];
await check('durable quota rejects request 121',async()=>{const call=new Function('sql','userId',`return sql\`${limit}\``);for(let i=0;i<120;i++)assert.equal((await call(tag,'rate_test')).length,1);assert.equal((await call(tag,'rate_test')).length,0);});
await check('audit failure rolls back domain write',async()=>{await db.exec("ALTER TABLE auditoria ADD CONSTRAINT reject_movement_test CHECK(accion<>'movimiento') NOT VALID");const before=(await db.query('SELECT stock FROM insumos WHERE id=$1',[item.id])).rows[0].stock;await assert.rejects(invoke(move,{id:crypto.randomUUID(),insumoId:item.id,productorId:null,cantidad:1,motivo:'Atomicidad auditoría'}));assert.equal((await db.query('SELECT stock FROM insumos WHERE id=$1',[item.id])).rows[0].stock,before);await db.exec('ALTER TABLE auditoria DROP CONSTRAINT reject_movement_test');});
await check('duplicate receipt and formatted CUIT cannot bypass constraints',async()=>{await assert.rejects(db.query("INSERT INTO productores(nombre,cuit) VALUES('Duplicado','20-12345678-0')"));await assert.rejects(db.query("INSERT INTO recepciones SELECT gen_random_uuid(),productor_id,finca_id,oblea,numero_vale,fecha_hora,variedad,codigo_variedad,organica,peso_bruto,tara,peso_neto,tenor_azucar,patente,modelo_vehiculo,conductor,tipo_cosecha,modalidad,observaciones,creado_en FROM recepciones WHERE id=$1",[receipt]));});
console.log(`${passed} database checks passed`);await db.close();

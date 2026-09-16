import {createHash} from 'node:crypto';
import {z} from 'zod';
import {sql} from 'drizzle-orm';
import {api} from '@/lib/api';
import {getDb} from '@/lib/db';
import {requireRoles} from '@/lib/authz';
import {productores,fincas,recepciones,auditoria} from '@/lib/schema';
const optionalText=(max:number)=>z.string().trim().max(max).optional();
const producer=z.object({nombre:z.string().trim().min(2).max(180),cuit:z.string().regex(/^\d{11}$/),numeroSocio:optionalText(30),inv:optionalText(40),telefono:optionalText(50),email:z.union([z.string().email().max(180),z.literal('')]).optional(),domicilio:optionalText(1000)}).strict();
const farm=z.object({productorId:z.string().uuid(),codigo:z.string().trim().min(1).max(40),nombre:z.string().trim().min(2).max(180),distrito:optionalText(100),domicilio:optionalText(1000)}).strict();
const receipt=z.object({productorId:z.string().uuid(),fincaId:z.string().uuid().optional(),numeroVale:z.string().trim().min(1).max(50),fechaHora:z.string().datetime({offset:true}),variedad:z.string().trim().min(2).max(100),pesoBruto:z.coerce.number().int().positive().max(2147483647),tara:z.coerce.number().int().nonnegative()}).strict().refine(v=>v.pesoBruto>v.tara,'El peso bruto debe superar la tara');
const payload=z.object({entidad:z.enum(['productores','fincas','recepciones']),filas:z.array(z.record(z.unknown())).min(1).max(500),confirmar:z.boolean().default(false)});
export const POST=api(async request=>{
 const access=await requireRoles(['administrador']);if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=payload.safeParse(await request.json());if(!parsed.success)return Response.json({error:'Archivo vacío, formato incorrecto o más de 500 filas.'},{status:400});
 const {entidad,filas,confirmar}=parsed.data,db=getDb();
 const errors:string[]=[];
 const records=filas.map((r,i)=>{const schema=entidad==='productores'?producer:entidad==='fincas'?farm:receipt;const result=schema.safeParse(Object.fromEntries(Object.entries(r).filter(([,v])=>v!=='')));if(!result.success){errors.push(`Fila ${i+2}: ${result.error.issues.map(e=>e.path.join('.')+': '+e.message).join('; ')}`);return null;}return result.data;});
 if(errors.length)return Response.json({valido:false,errores:errors.slice(0,50)},{status:422});
 const [owners,farms,existingReceipts]=await Promise.all([db.select().from(productores),db.select().from(fincas),entidad==='recepciones'?db.select().from(recepciones):Promise.resolve([])]);
 const seen=new Set<string>();
 for(let i=0;i<records.length;i++){
  const r=records[i]!;
  const key='cuit' in r?r.cuit:'codigo' in r?r.codigo:`${r.productorId}|${r.numeroVale}|${new Date(r.fechaHora).toISOString()}`;
  const exists='cuit' in r?owners.some(p=>p.cuit.replace(/-/g,'')===r.cuit):'codigo' in r?farms.some(f=>f.codigo===r.codigo):existingReceipts.some(e=>e.productorId===r.productorId&&e.numeroVale===r.numeroVale&&e.fechaHora.toISOString()===new Date(r.fechaHora).toISOString());
  if(seen.has(key)||exists)errors.push(`Fila ${i+2}: registro duplicado`);seen.add(key);
  if('productorId' in r&&!owners.some(o=>o.id===r.productorId&&o.estado==='activo'))errors.push(`Fila ${i+2}: productor inexistente o inactivo`);
  if('fincaId' in r&&r.fincaId&&!farms.some(f=>f.id===r.fincaId&&f.productorId===r.productorId&&f.estado==='activo'))errors.push(`Fila ${i+2}: finca inválida para este productor`);
 }
 if(errors.length)return Response.json({valido:false,errores:errors.slice(0,50)},{status:422});
 if(!confirmar)return Response.json({valido:true,cantidad:records.length});
 const hash=createHash('sha256').update(JSON.stringify({entidad,records})).digest('hex');
 const queries=records.map(r=>{const id=crypto.randomUUID();if(r&&'cuit' in r)return db.insert(productores).values({...r,id});if(r&&'codigo' in r)return db.insert(fincas).values({...r,id});if(!r||!('numeroVale' in r))throw Error('Invalid record');return db.insert(recepciones).values({...r,id,fechaHora:new Date(r.fechaHora),pesoNeto:r.pesoBruto-r.tara});});
 // All rows, idempotency receipt and audit are committed together or not at all.
 await db.batch([db.execute(sql`INSERT INTO importaciones(hash,usuario_id,entidad,filas) VALUES(${hash},${access.usuario.proveedorId},${entidad},${records.length})`),...queries,db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:'importaciones',entidadId:crypto.randomUUID(),accion:'importacion',despues:{hash,entidad,filas:records.length}})]);
 return Response.json({importados:records.length},{status:201});
});

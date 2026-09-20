import {api} from "@/lib/api";
import {asc,eq,inArray} from "drizzle-orm";
import {z} from "zod";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,fincas,productores,vinedos} from "@/lib/schema";
export const runtime="nodejs";

const input=z.object({
 productorId:z.string().uuid(),
 codigo:z.string().min(2).max(40),
 nombre:z.string().min(2).max(180),
 domicilio:z.string().max(1000).optional(),
 distrito:z.string().max(100).optional(),
 departamento:z.string().max(100).optional(),
 provincia:z.string().max(100).optional(),
 superficieTotal:z.coerce.number().nonnegative().optional(),
 superficieVid:z.coerce.number().nonnegative().optional(),
 superficieFrutales:z.coerce.number().nonnegative().optional(),
 riego:z.string().max(80).optional()
});

async function handleGET(){
 const access=await requireRoles(["administrador","tecnico","bascula","consejo"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const db=getDb();
 const [farmRows,vineyardRows]=await Promise.all([
  db.select({
   id:fincas.id,
   productorId:fincas.productorId,
   productor:productores.nombre,
   codigo:fincas.codigo,
   nombre:fincas.nombre,
   domicilio:fincas.domicilio,
   distrito:fincas.distrito,
   departamento:fincas.departamento,
   provincia:fincas.provincia,
   superficieTotal:fincas.superficieTotal,
   superficieVid:fincas.superficieVid,
   superficieFrutales:fincas.superficieFrutales,
   riego:fincas.riego,
   estado:fincas.estado
  }).from(fincas).innerJoin(productores,eq(fincas.productorId,productores.id)).orderBy(asc(fincas.codigo)),
  db.select({
   id:vinedos.id,
   productorId:vinedos.productorId,
   productor:productores.nombre,
   codigo:vinedos.codigo,
   empresa:vinedos.empresa,
   titularVinedo:vinedos.titularVinedo,
   domicilio:vinedos.domicilio,
   localidad:vinedos.localidad,
   superficieTotal:vinedos.superficieTotal,
   superficieCultivada:vinedos.superficieCultivada,
   activo:vinedos.activo
  }).from(vinedos).leftJoin(productores,eq(vinedos.productorId,productores.id)).orderBy(asc(vinedos.codigo))
 ]);
 const farmCodes=new Set(farmRows.map(row=>row.codigo));
 const importedVineyards=vineyardRows.filter(row=>!farmCodes.has(row.codigo)).map(row=>({
  id:row.id,
  productorId:row.productorId,
  productor:row.productor||row.titularVinedo,
  codigo:row.codigo,
  nombre:row.empresa||`Viñedo ${row.codigo}`,
  domicilio:row.domicilio,
  distrito:row.localidad,
  departamento:"Junín",
  provincia:"Mendoza",
  superficieTotal:row.superficieTotal,
  superficieVid:row.superficieCultivada,
  superficieFrutales:null,
  riego:null,
  estado:row.activo?"activo":"inactivo",
  origen:"SIA Coop"
 }));
 return Response.json([...farmRows,...importedVineyards].sort((a,b)=>a.codigo.localeCompare(b.codigo,"es")));
}

async function handlePOST(req:Request){
 const access=await requireRoles(["administrador","tecnico"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 try{
  const data=input.parse(await req.json());
  const db=getDb();
  const [owner]=await db.select({id:productores.id}).from(productores).where(eq(productores.id,data.productorId)).limit(1);
  if(!owner)return Response.json({error:"El productor seleccionado no existe"},{status:409});
  const id=crypto.randomUUID();
  const [[created]]=await db.batch([
   db.insert(fincas).values({...data,id,superficieTotal:data.superficieTotal?.toString(),superficieVid:data.superficieVid?.toString(),superficieFrutales:data.superficieFrutales?.toString()}).returning(),
   db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"fincas",entidadId:id,accion:"alta",despues:data})
  ]);
  return Response.json(created,{status:201});
 }catch(error){
  console.error("[fincas] create failed");
  return Response.json({error:"No se pudo guardar la finca. Verifique el código y el productor."},{status:400});
 }
}

export const GET=api(handleGET);
export const POST=api(handlePOST);

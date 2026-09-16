import {api} from "@/lib/api";
import {count,desc,eq,sum} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {documentos,fincas,productores,recepciones} from "@/lib/schema";
export const runtime="nodejs";
async function handleGET(){const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const db=getDb();const [[p],[f],[r],[d],latest]=await Promise.all([db.select({total:count()}).from(productores).where(eq(productores.estado,"activo")),db.select({total:count()}).from(fincas).where(eq(fincas.estado,"activo")),db.select({total:count(),kilos:sum(recepciones.pesoNeto)}).from(recepciones),db.select({total:count()}).from(documentos),db.select({id:recepciones.id,fechaHora:recepciones.fechaHora,productor:productores.nombre,variedad:recepciones.variedad,pesoNeto:recepciones.pesoNeto,numeroVale:recepciones.numeroVale}).from(recepciones).innerJoin(productores,eq(recepciones.productorId,productores.id)).orderBy(desc(recepciones.fechaHora)).limit(5)]);return Response.json({productores:p.total,fincas:f.total,recepciones:r.total,kilos:Number(r.kilos||0),documentos:d.total,ultimasRecepciones:latest})}


export const GET=api(handleGET);

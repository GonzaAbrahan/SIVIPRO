import {api} from "@/lib/api";
import {desc,eq,ilike,or,sql} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {valesSia,valesSiaDocumentos} from "@/lib/schema";

export const runtime="nodejs";

async function handleGET(request:Request){
 const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const url=new URL(request.url);
 const page=Math.max(1,Math.min(100000,Number(url.searchParams.get("page"))||1));
 const pageSize=100;
 const query=(url.searchParams.get("q")||"").trim().slice(0,100);
 const pattern=`%${query}%`;
 const filter=query?or(
  ilike(valesSia.numeroVale,pattern),
  ilike(valesSia.razonSocial,pattern),
  ilike(valesSia.titularCodigo,pattern),
  ilike(valesSia.productorCuit,pattern),
  ilike(valesSia.productorInv,pattern),
  ilike(valesSia.obleaInv,pattern),
  ilike(valesSia.estado,pattern)
 ):undefined;
 const db=getDb();
 const [items,totalRows]=await Promise.all([
  db.select({
   numeroVale:valesSia.numeroVale,
   fecha:valesSia.fecha,
   obleaInv:valesSia.obleaInv,
   estado:valesSia.estado,
   titularCodigo:valesSia.titularCodigo,
   razonSocial:valesSia.razonSocial,
   productorCuit:valesSia.productorCuit,
   productorInv:valesSia.productorInv,
   tipoCosecha:valesSia.tipoCosecha,
   modoPesada:valesSia.modoPesada,
   renspa:valesSia.renspa,
   tieneDocumento:sql<boolean>`${valesSiaDocumentos.id} is not null`,
   estadoConformidad:valesSiaDocumentos.estadoConformidad,
   observacion:valesSiaDocumentos.observacion,
   revisadoEn:valesSiaDocumentos.revisadoEn
  }).from(valesSia).leftJoin(valesSiaDocumentos,eq(valesSiaDocumentos.numeroVale,valesSia.numeroVale)).where(filter).orderBy(desc(valesSia.fecha),desc(valesSia.numeroVale)).limit(pageSize).offset((page-1)*pageSize),
  db.select({total:sql<number>`count(*)::int`}).from(valesSia).where(filter)
 ]);
 const total=Number(totalRows[0]?.total||0);
 return Response.json({rows:items,total,page,pageSize,pages:Math.max(1,Math.ceil(total/pageSize))});
}

export const GET=api(handleGET);

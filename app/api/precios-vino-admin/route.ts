import {createHash,randomUUID} from "node:crypto";
import {and,asc,desc,eq} from "drizzle-orm";
import {z} from "zod";
import {api} from "@/lib/api";
import {requireRoles} from "@/lib/authz";
import {getDb} from "@/lib/db";
import {auditoria,preciosVino} from "@/lib/schema";

const categories=[
 {codigo:"ASOCIADO_STANDARD",detalle:"Asociado- prod. Standard"},
 {codigo:"TERCERO_CALIDAD_STANDARD",detalle:"Tercero-prod.Calidad standard"},
 {codigo:"TERCERO_CONT_SOCIOS",detalle:"Tercero-CONT. SOCIOS"}
] as const;
const categoryCodes=categories.map(item=>item.codigo) as ["ASOCIADO_STANDARD",...string[]];
const rowSchema=z.object({clave:z.string().length(64).optional(),anio:z.number().int().min(2020).max(2200),categoriaCodigo:z.enum(categoryCodes),articuloCodigo:z.string().trim().min(1).max(40),codigoExtendido:z.string().trim().max(40).optional(),articuloDetalle:z.string().trim().min(2).max(180),precio:z.number().nonnegative().max(100000000),cosecha:z.number().int().min(2020).max(2200)});
const publishSchema=z.object({anio:z.number().int().min(2020).max(2200),categoriaCodigo:z.enum(categoryCodes),publicado:z.boolean()});
const cloneSchema=z.object({desde:z.number().int().min(2020).max(2200),hacia:z.number().int().min(2020).max(2200)}).refine(value=>value.desde!==value.hacia,"Los años deben ser diferentes");
const key=(anio:number,category:string,article:string)=>createHash("sha256").update(`manual|${anio}|${category}|${article}`).digest("hex");
const detail=(code:string)=>categories.find(item=>item.codigo===code)?.detalle||code;

async function get(){const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const rows=await getDb().select().from(preciosVino).orderBy(desc(preciosVino.anio),asc(preciosVino.categoriaDetalle),asc(preciosVino.articuloDetalle));return Response.json({categorias:categories,filas:rows});}
async function post(request:Request){
 const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=rowSchema.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Revisá el año, la categoría, el artículo y el precio."},{status:400});
 const value=parsed.data,db=getDb();
 const [natural]=value.clave?[]:await db.select({clave:preciosVino.clave}).from(preciosVino).where(and(eq(preciosVino.anio,value.anio),eq(preciosVino.categoriaCodigo,value.categoriaCodigo),eq(preciosVino.articuloCodigo,value.articuloCodigo))).limit(1);
 const clave=value.clave||natural?.clave||key(value.anio,value.categoriaCodigo,value.articuloCodigo);
 const changes={cosecha:value.cosecha,categoriaCodigo:value.categoriaCodigo,categoriaDetalle:detail(value.categoriaCodigo),codigoExtendido:value.codigoExtendido||null,articuloCodigo:value.articuloCodigo,articuloDetalle:value.articuloDetalle,precio:String(value.precio),publicado:false,actualizadoEn:new Date()};
 const updated=await db.update(preciosVino).set(changes).where(eq(preciosVino.clave,clave)).returning({clave:preciosVino.clave});
 if(!updated.length)await db.insert(preciosVino).values({clave,sucursal:"1",zona:"GENERAL",liquidacion:`${value.anio}-01-01`,porcentaje:"0",mes:1,anio:value.anio,...changes});
 await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"precios_vino",entidadId:randomUUID(),accion:"actualizar",despues:{clave,anio:value.anio,categoria:value.categoriaCodigo,articulo:value.articuloCodigo}});
 return Response.json({ok:true,clave});
}
async function patch(request:Request){
 const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const parsed=publishSchema.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Datos de publicación inválidos."},{status:400});
 const value=parsed.data,db=getDb();const changed=await db.update(preciosVino).set({publicado:value.publicado,liquidacion:`${value.anio}-01-01`,mes:1,actualizadoEn:new Date()}).where(and(eq(preciosVino.anio,value.anio),eq(preciosVino.categoriaCodigo,value.categoriaCodigo))).returning({clave:preciosVino.clave});if(!changed.length)return Response.json({error:"La categoría no contiene precios para ese año."},{status:404});
 await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"precios_vino",entidadId:randomUUID(),accion:value.publicado?"publicar":"retirar",despues:{anio:value.anio,categoria:value.categoriaCodigo,cantidad:changed.length}});return Response.json({ok:true,cantidad:changed.length});
}
async function put(request:Request){
 const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const parsed=cloneSchema.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Indicá correctamente el año de origen y el nuevo año."},{status:400});
 const {desde,hacia}=parsed.data,db=getDb(),source=await db.select().from(preciosVino).where(eq(preciosVino.anio,desde));if(!source.length)return Response.json({error:`No hay precios cargados para ${desde}.`},{status:404});
 for(const item of source){const clave=key(hacia,item.categoriaCodigo,item.articuloCodigo);await db.insert(preciosVino).values({...item,clave,anio:hacia,cosecha:hacia,liquidacion:`${hacia}-01-01`,publicado:false,actualizadoEn:new Date()}).onConflictDoNothing();}
 await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"precios_vino",entidadId:randomUUID(),accion:"duplicar_anio",despues:{desde,hacia,cantidad:source.length}});return Response.json({ok:true,cantidad:source.length});
}
export const GET=api(get);export const POST=api(post);export const PATCH=api(patch);export const PUT=api(put);

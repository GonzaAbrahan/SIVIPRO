import {withinLimit} from "./rate-limit";
import "server-only";
import {auth} from "@clerk/nextjs/server";
import {eq} from "drizzle-orm";
import {getDb} from "./db";
import {productores,usuarios} from "./schema";

export type Rol="administrador"|"bascula"|"tecnico"|"tesoreria"|"consejo"|"socio";

export async function requireRoles(roles:Rol[]){
 const {userId}=await auth();
 if(!userId)return {ok:false as const,status:401,error:"No autorizado"};
 if(!await withinLimit(userId))return {ok:false as const,status:429,error:"Demasiadas solicitudes. Esperá un minuto."};
 const [usuario]=await getDb().select().from(usuarios).where(eq(usuarios.proveedorId,userId)).limit(1);
 if(!usuario||!usuario.activo)return {ok:false as const,status:403,error:"Usuario no habilitado"};
 if(!roles.includes(usuario.rol as Rol))return {ok:false as const,status:403,error:"Permisos insuficientes"};
 if(usuario.rol==="socio"&&usuario.productorId){
  const [producer]=await getDb().select({estado:productores.estado}).from(productores).where(eq(productores.id,usuario.productorId)).limit(1);
  if(!producer||producer.estado!=="activo")return {ok:false as const,status:403,error:"Productor no habilitado"};
 }
 return {ok:true as const,usuario};
}


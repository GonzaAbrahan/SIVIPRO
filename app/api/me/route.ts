import {currentUser} from "@clerk/nextjs/server";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {usuarios} from "@/lib/schema";

export const runtime="nodejs";

export async function POST(){
 const identity=await currentUser();
 if(!identity)return Response.json({error:"No autorizado"},{status:401});
 const email=identity.primaryEmailAddress?.emailAddress;
 if(!email)return Response.json({error:"El usuario no tiene un correo verificado"},{status:400});
 const db=getDb();
 const [existing]=await db.select().from(usuarios).where(eq(usuarios.proveedorId,identity.id)).limit(1);
 if(existing){
  const [updated]=await db.update(usuarios).set({
   email,
   nombre:identity.fullName||identity.firstName||email,
   ultimoAcceso:new Date(),
   actualizadoEn:new Date()
  }).where(eq(usuarios.id,existing.id)).returning();
  if(!updated.activo)return Response.json({error:"Usuario inactivo"},{status:403});
  return Response.json({usuario:{id:updated.id,nombre:updated.nombre,email:updated.email,rol:updated.rol}});
 }
 const [first]=await db.select({id:usuarios.id}).from(usuarios).limit(1);
 const rol=first?"socio":"administrador";
 const [created]=await db.insert(usuarios).values({
  proveedorId:identity.id,
  email,
  nombre:identity.fullName||identity.firstName||email,
  rol,
  ultimoAcceso:new Date()
 }).returning();
 return Response.json({usuario:{id:created.id,nombre:created.nombre,email:created.email,rol:created.rol}},{status:201});
}

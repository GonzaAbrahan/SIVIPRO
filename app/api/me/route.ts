import {withinLimit} from "@/lib/rate-limit";
import {currentUser} from '@clerk/nextjs/server';
import {eq} from 'drizzle-orm';
import {getDb} from '@/lib/db';
import {usuarios} from '@/lib/schema';
import {registrationPolicy} from '@/lib/identity-policy.mjs';
import {api} from '@/lib/api';
export const runtime = 'nodejs';
export const POST = api(async () => {
  const identity = await currentUser();
  if (!identity) return Response.json({error: 'No autorizado'}, {status: 401});
  if(!await withinLimit(identity.id))return Response.json({error:'Demasiadas solicitudes. Esperá un minuto.'},{status:429});
  const policy = registrationPolicy(
    identity,
    process.env.BOOTSTRAP_ADMIN_USER_ID,
    process.env.BOOTSTRAP_ADMIN_EMAIL
  );
  if (!policy) return Response.json({error: 'Verificá tu correo electrónico para continuar.'}, {status: 403});
  const db = getDb();
  const nombre = identity.fullName || identity.firstName || policy.email;
  // A verified bootstrap administrator may replace the Clerk development ID
  // already stored for the same email. No other account can claim this row.
  if (policy.rol === 'administrador' && policy.activo) {
    await db.update(usuarios).set({
      proveedorId: identity.id,
      nombre,
      rol: 'administrador',
      activo: true,
      actualizadoEn: new Date()
    }).where(eq(usuarios.email, policy.email));
  }
  // Concurrent first requests cannot elevate arbitrary users or insert duplicate identities.
  await db.insert(usuarios).values({proveedorId: identity.id, email: policy.email,
    nombre, rol: policy.rol as "administrador"|"socio", activo: policy.activo}).onConflictDoNothing();
  const [account] = await db.select().from(usuarios).where(eq(usuarios.proveedorId, identity.id)).limit(1);
  if (!account || !account.activo) return Response.json({error: 'Tu cuenta está pendiente de habilitación por Administración.'}, {status: 403});
  await db.update(usuarios).set({ultimoAcceso: new Date()}).where(eq(usuarios.id, account.id));
  return Response.json({usuario: {id: account.id, nombre: account.nombre, email: account.email, rol: account.rol}});
});

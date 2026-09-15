import {desc} from 'drizzle-orm';
import {api} from '@/lib/api';
import {requireRoles} from '@/lib/authz';
import {getDb} from '@/lib/db';
import {auditoria} from '@/lib/schema';
export const GET = api(async (request: Request) => {
 const access = await requireRoles(['administrador','consejo']);
 if (!access.ok) return Response.json({error: access.error}, {status: access.status});
 const raw = Number(new URL(request.url).searchParams.get('page') || 1);
 const page = Number.isSafeInteger(raw) && raw > 0 ? Math.min(raw,100000) : 1;
 const rows = await getDb().select({id: auditoria.id, usuarioId: auditoria.usuarioId, entidad: auditoria.entidad,
 entidadId: auditoria.entidadId, accion: auditoria.accion, creadoEn: auditoria.creadoEn}).from(auditoria)
 .orderBy(desc(auditoria.creadoEn),desc(auditoria.id)).limit(51).offset((page-1)*50);
 return Response.json({rows: rows.slice(0,50), page, hasMore: rows.length > 50});
});

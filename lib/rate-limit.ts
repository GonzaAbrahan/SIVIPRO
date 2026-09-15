import 'server-only';
import {getSql} from './db';
export async function withinLimit(userId:string){
 const sql=getSql();
 const rows=await sql`INSERT INTO limites_api(usuario_id,ventana,solicitudes) VALUES(${userId},now(),1)
 ON CONFLICT(usuario_id) DO UPDATE SET
 solicitudes=CASE WHEN limites_api.ventana<now()-interval '1 minute' THEN 1 ELSE limites_api.solicitudes+1 END,
 ventana=CASE WHEN limites_api.ventana<now()-interval '1 minute' THEN now() ELSE limites_api.ventana END
 WHERE limites_api.ventana<now()-interval '1 minute' OR limites_api.solicitudes<120 RETURNING usuario_id`;
 return rows.length>0;
}

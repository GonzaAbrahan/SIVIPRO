/** Network outages must release forms and surface an actionable error. */
export async function safeFetch(input:RequestInfo|URL,init?:RequestInit):Promise<Response>{
 try{return await globalThis.fetch(input,{cache:'no-store',...init});}
 catch{return Response.json({error:'No se pudo conectar. Revisá tu conexión y reintentá.'},{status:503});}
}

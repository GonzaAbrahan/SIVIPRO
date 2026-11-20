import {createHmac,timingSafeEqual} from "node:crypto";
import {getSql} from "@/lib/db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request){
 const url=new URL(request.url),mode=url.searchParams.get("hub.mode"),token=url.searchParams.get("hub.verify_token"),challenge=url.searchParams.get("hub.challenge");
 if(mode==="subscribe"&&process.env.WHATSAPP_VERIFY_TOKEN&&token===process.env.WHATSAPP_VERIFY_TOKEN&&challenge)return new Response(challenge,{status:200,headers:{"Content-Type":"text/plain"}});
 return new Response("Forbidden",{status:403});
}

export async function POST(request:Request){
 const secret=process.env.WHATSAPP_APP_SECRET;
 if(!secret)return Response.json({error:"Webhook no configurado"},{status:503});
 const raw=await request.text(),signature=request.headers.get("x-hub-signature-256")||"";
 const expected="sha256="+createHmac("sha256",secret).update(raw).digest("hex");
 const a=Buffer.from(signature),b=Buffer.from(expected);
 if(a.length!==b.length||!timingSafeEqual(a,b))return new Response("Invalid signature",{status:401});
 let body:any;try{body=JSON.parse(raw)}catch{return new Response("Invalid payload",{status:400})}
 try{
  const sql=getSql();
  for(const entry of body.entry||[])for(const change of entry.changes||[])for(const status of change.value?.statuses||[]){
   const state=({sent:"enviado",delivered:"entregado",read:"leido",failed:"error"} as Record<string,string>)[status.status];
   if(!state||!status.id)continue;
   const error=status.errors?.[0]?.message||status.errors?.[0]?.title||null;
   await sql`UPDATE whatsapp_liquidaciones SET estado=${state},error=${error},actualizado_en=now() WHERE meta_message_id=${status.id}`;
  }
  return new Response("EVENT_RECEIVED",{status:200});
 }catch{return new Response("Webhook processing failed",{status:500})}
}

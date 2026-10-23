import {ImageResponse} from "next/og";

export const runtime = "edge";
export const alt = "Cooperativa de Productores de Junín Ltda. — El valor de producir juntos";
export const size = {width:1200,height:630};
export const contentType = "image/png";

export default function OpenGraphImage(){
 return new ImageResponse(
  <div style={{width:"100%",height:"100%",display:"flex",flexDirection:"column",justifyContent:"space-between",padding:"68px 76px",background:"linear-gradient(125deg,#0a2c20 0%,#174b38 65%,#755b37 100%)",color:"#fff"}}>
   <div style={{display:"flex",alignItems:"center",gap:18}}>
    <div style={{width:64,height:64,border:"1px solid #d5b16e",borderRadius:40,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"Georgia",fontSize:21,color:"#e3c486"}}>CPJ</div>
    <div style={{display:"flex",flexDirection:"column",fontSize:19,lineHeight:1.35}}>
     <span>COOPERATIVA DE PRODUCTORES</span><span style={{color:"#d7c39a"}}>JUNÍN LTDA. · MENDOZA</span>
    </div>
   </div>
   <div style={{display:"flex",flexDirection:"column",gap:18,maxWidth:970}}>
    <div style={{fontSize:17,letterSpacing:6,color:"#d8b976"}}>JUNÍN · MENDOZA · ARGENTINA</div>
    <div style={{fontFamily:"Georgia",fontSize:67,lineHeight:1.02,letterSpacing:-2}}>El valor de<br/>producir juntos.</div>
    <div style={{fontSize:24,color:"#d6e4dc"}}>Trabajo, producción y futuro construido en comunidad.</div>
   </div>
   <div style={{height:3,width:"100%",background:"#c6a05d"}}/>
  </div>,
  {...size}
 );
}

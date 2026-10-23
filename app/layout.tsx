import {ClerkProvider} from "@clerk/nextjs";
import type {Metadata} from "next";
import "./globals.css";

const siteUrl = "https://sivipro.vercel.app";

export const metadata:Metadata={
 metadataBase:new URL(siteUrl),
 title:{
  default:"Cooperativa de Productores de Junín Ltda. | El valor de producir juntos",
  template:"%s | Cooperativa de Productores de Junín"
 },
 description:"Conocé la Cooperativa de Productores de Junín Ltda., su identidad vitivinícola, sus productores y su vínculo con el Este de Mendoza. El valor de producir juntos.",
 keywords:["Cooperativa de Productores de Junín","vitivinicultura","Junín Mendoza","productores vitivinícolas","FECOVITA","cooperativismo"],
 alternates:{canonical:"/"},
 openGraph:{
  title:"Cooperativa de Productores de Junín Ltda.",
  description:"Trabajo, producción y futuro construido en comunidad. El valor de producir juntos.",
  url:siteUrl,
  siteName:"Cooperativa de Productores de Junín",
  type:"website",
  locale:"es_AR",
  images:[{url:"/opengraph-image",width:1200,height:630,alt:"Cooperativa de Productores de Junín Ltda. — El valor de producir juntos"}]
 },
 twitter:{card:"summary_large_image",title:"Cooperativa de Productores de Junín Ltda.",description:"El valor de producir juntos."},
 robots:{index:true,follow:true,googleBot:{index:true,follow:true,"max-image-preview":"large","max-snippet":-1,"max-video-preview":-1}}
};

export default function Layout({children}:{children:React.ReactNode}){
 return <ClerkProvider proxyUrl="/__clerk">
  <html lang="es-AR"><body>{children}</body></html>
 </ClerkProvider>;
}

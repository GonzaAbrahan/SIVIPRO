import {ClerkProvider} from "@clerk/nextjs";
import "./globals.css";

export const metadata={
 title:"Cooperativa de Productores de Junín Ltda.",
 description:"Trabajo, producción y futuro construido en comunidad. Cooperativa vitivinícola de Junín, Mendoza.",
 keywords:["Cooperativa de Productores de Junín","vitivinicultura","Junín Mendoza","productores","FECOVITA"],
 openGraph:{title:"Cooperativa de Productores de Junín Ltda.",description:"El valor de producir juntos.",type:"website",locale:"es_AR"}
};

export default function Layout({children}:{children:React.ReactNode}){
 return <ClerkProvider proxyUrl="/__clerk">
  <html lang="es"><body>{children}</body></html>
 </ClerkProvider>;
}

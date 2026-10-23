import type {MetadataRoute} from "next";

export default function robots():MetadataRoute.Robots{
 return {rules:[{userAgent:"*",allow:"/",disallow:["/sistema","/api/","/__clerk/"]}],sitemap:"https://sivipro.vercel.app/sitemap.xml"};
}

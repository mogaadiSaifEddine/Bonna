import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/", "/r/", "/wifi/",
          "/admin", "/compte", "/connexion", "/inscription", "/panier", "/commande", "/suivi",
          "/ar/admin", "/ar/compte", "/ar/connexion", "/ar/inscription", "/ar/panier", "/ar/commande", "/ar/suivi",
          "/en/admin", "/en/compte", "/en/connexion", "/en/inscription", "/en/panier", "/en/commande", "/en/suivi",
        ],
      },
    ],
    sitemap: `${appUrl()}/sitemap.xml`,
    host: appUrl(),
  };
}

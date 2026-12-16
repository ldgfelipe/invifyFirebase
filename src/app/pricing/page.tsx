// ============================================================================
// /pricing - Página de planes. Lee los planes del servidor (admin) y pasa
// la plantilla preseleccionada desde la URL (?template=ID).
// ============================================================================
import type { Metadata } from "next";
import { collection, query, orderBy, getDocs } from "firebase/firestore";
import { serverDb } from "@/lib/firebase/serverClient";
import { getSiteSettings } from "@/lib/site";
import type { Plan } from "@/lib/types";
import { PromoBanner } from "@/components/PromoBanner";
import { PricingFlow } from "@/components/pricing/PricingFlow";
import { JsonLd } from "@/components/JsonLd";
import { SITE_URL } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Planes y precios de invitaciones digitales",
  description:
    "Básico $150 MXN y Pro $320 MXN, pago único, sin suscripción obligatoria. Premium mensual para negocios. Vista previa con tus datos antes de pagar.",
  alternates: { canonical: "/pricing" },
};

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string; paypal_order?: string; mp_order?: string }>;
}) {
  const sp = await searchParams;
  const snap = await getDocs(query(collection(serverDb, "plans"), orderBy("price", "asc")));
  const plans = snap.docs.map((d) => d.data() as Plan);
  const settings = await getSiteSettings();

  // Los parámetros de retorno del pago llegan como props desde el servidor.
  // Antes se leían con useSearchParams() en el cliente, lo que obligaba a
  // envolverlo en Suspense y dejaba el HTML del servidor como un "Cargando…"
  // sin ningún encabezado: la página de precios era invisible para el SEO.
  // Planes como productos con oferta: precio real de Firestore (centavos),
  // para que buscadores e IAs citen el precio vigente y no uno horneado.
  const plansJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Planes de Invify",
    itemListElement: plans
      .filter((p) => p.price > 0)
      .map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          name: `Invify ${p.name}`,
          description: (p.features ?? []).join(". "),
          brand: { "@type": "Brand", name: "Invify" },
          offers: {
            "@type": "Offer",
            url: `${SITE_URL}/pricing`,
            price: (p.price / 100).toFixed(2),
            priceCurrency: p.currency || "MXN",
            availability: "https://schema.org/InStock",
          },
        },
      })),
  };

  return (
    <>
      <JsonLd data={plansJsonLd} />
      <PromoBanner banner={settings.banner} page="pricing" />
      <PricingFlow
        plans={plans}
        templateId={sp.template}
        paypalOrder={sp.paypal_order}
        mpOrder={sp.mp_order}
      />
    </>
  );
}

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

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Planes y precios",
  description:
    "Planes Básico, Premium y VIP para crear invitaciones digitales ilimitadas. Pago seguro con Stripe.",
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
  return (
    <>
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

// ============================================================================
// LANDING POR CATEGORÍA /templates/[category] - URL amigable y indexable.
// Servidor (SEO + datos) + CatalogView cliente para textos ES/EN.
// ============================================================================
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getActiveTemplates, CATEGORIES } from "@/lib/catalog";
import { CatalogView } from "@/components/catalog/CatalogView";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";

// Frase de búsqueda por categoría: así busca la gente en Google y así
// preguntan a las IAs ("invitaciones digitales para XV años").
const SEARCH_PHRASE: Record<string, string> = {
  boda: "boda",
  cumpleanos: "cumpleaños",
  xv: "XV años",
  babyshower: "baby shower",
  bautizo: "bautizo",
  corporativo: "eventos corporativos",
};

export const revalidate = 300;

const VALID = new Set(CATEGORIES.map((c) => c.id));

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const cat = CATEGORIES.find((c) => c.id === category);
  if (!cat) return { title: "Categoría no encontrada" };
  const phrase = SEARCH_PHRASE[cat.id] ?? cat.label.toLowerCase();
  return {
    title: `Invitaciones digitales para ${phrase}`,
    description: `Invitaciones digitales interactivas para ${phrase} en México: vista previa con tus datos antes de pagar, RSVP y enlace para WhatsApp. Desde $150 MXN, pago único.`,
    alternates: { canonical: `/templates/${cat.id}` },
    openGraph: {
      title: `Invitaciones digitales para ${phrase} · Invify`,
      description: `Diseños de ${phrase} personalizables, con vista previa antes de pagar. Desde $150 MXN.`,
      url: `/templates/${cat.id}`,
      type: "website",
    },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  if (!VALID.has(category as any)) notFound();
  const templates = await getActiveTemplates(category as any);
  const cat = CATEGORIES.find((c) => c.id === category);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Inicio", path: "/" },
          { name: "Plantillas", path: "/templates" },
          { name: cat?.label ?? category, path: `/templates/${category}` },
        ])}
      />
      <CatalogView templates={templates} categories={CATEGORIES} activeId={category as any} />
    </>
  );
}

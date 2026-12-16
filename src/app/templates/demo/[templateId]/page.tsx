import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTemplateById } from "@/lib/catalog";
import { getTemplateAdmin } from "@/lib/firestore";
import { InvitationRenderer } from "@/components/invitation/InvitationRenderer";
import { DemoBar } from "@/components/catalog/DemoBar";
import { resolveTemplateOgImage } from "@/lib/catalogImages";
import { invitationUrl } from "@/lib/seo";
import { rollDemoConfig, rollDemoName } from "@/lib/demoDates";
import type { Template } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Una demo puede ser una plantilla del catálogo (/templates, pública) o una
 * invitación generada por el asistente IA (/demoTemplates, enlace privado).
 * La segunda se lee con Admin SDK en el servidor: las reglas de Firestore no
 * la exponen al cliente y el ID aleatorio actúa como llave del enlace.
 */
async function resolveDemo(
  templateId: string
): Promise<{ template: Template; isAiDemo: boolean } | null> {
  const catalogTemplate = await getTemplateById(templateId);
  if (catalogTemplate) return { template: catalogTemplate, isAiDemo: false };

  if (!templateId.startsWith("demo-")) return null;
  const aiTemplate = await getTemplateAdmin(templateId).catch(() => null);
  if (!aiTemplate?.builderConfig) return null;
  // Las demos anteriores no guardaban el campo id dentro del documento.
  return { template: { ...aiTemplate, id: templateId }, isAiDemo: true };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ templateId: string }>;
}): Promise<Metadata> {
  const resolved = await resolveDemo((await params).templateId);
  if (!resolved) return { title: "Demo no disponible | Invify" };
  const { template, isAiDemo } = resolved;

  const description = `Vista previa de la plantilla ${template.name} de Invify. Puedes personalizarla con tu información antes de publicarla.`;
  const url = invitationUrl(`/templates/demo/${template.id}`);
  const image = resolveTemplateOgImage(template.id, template.thumbnailUrl);

  return {
    title: `Demo: ${template.name} | Invify`,
    description,
    // La vista previa personalizada lleva nombres y fecha del cliente:
    // se comparte por enlace, pero no se indexa.
    robots: isAiDemo ? { index: false, follow: false } : undefined,
    alternates: isAiDemo ? undefined : { canonical: url },
    openGraph: {
      title: `${template.name} · Plantilla de Invify`,
      description,
      url,
      type: "website",
      images: [{ url: image, width: 1200, height: 630, alt: template.name }],
    },
    twitter: { card: "summary_large_image", title: template.name, description, images: [image] },
  };
}

export default async function TemplateDemoPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const resolved = await resolveDemo((await params).templateId);
  if (!resolved) notFound();
  const { template, isAiDemo } = resolved;

  // La demo de catálogo rueda su fecha de ejemplo al futuro para no mostrar
  // una cuenta regresiva en ceros. La vista previa IA lleva la fecha real
  // que escribió el cliente y no se toca.
  const rolled = isAiDemo ? null : rollDemoConfig(template.builderConfig);
  const config = rolled?.config ?? template.builderConfig;
  const displayName = rolled ? rollDemoName(template.name, rolled) : template.name;

  return (
    <div>
      <InvitationRenderer config={config} invitationId="demo" demo />

      <DemoBar
        templateId={template.id}
        templateName={displayName}
        isAiDemo={isAiDemo}
      />
    </div>
  );
}

// ============================================================================
// SEO / Enlaces sociales - helpers reutilizables
// ============================================================================
import type { SeoMeta } from "./types";

// canonical de producción. Un localhost en el .env local gana sobre el .env
// durante el build (Next prioriza .env.local), lo que horneaba
// http://localhost:3000 en el sitemap y el robots.txt de producción; aquí se
// descarta para que ambos apunten siempre al dominio real.
const RAW_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "";

export const SITE_URL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(RAW_SITE_URL)
  ? "https://invify.online"
  : RAW_SITE_URL || "https://invify.online";

/** Construye la URL absoluta de una invitación pública (SSR / metadata). */
export function invitationUrl(slug: string): string {
  return `${SITE_URL}/i/${slug}`;
}

/** Origen en runtime (cliente): window.location.origin, fallback SITE_URL en SSR. */
export function getCurrentOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  return SITE_URL;
}

/** URL de invitación usando el origen donde se ejecuta (cliente) — cumple requisito de URL dinámica. */
export function invitationUrlRuntime(slug: string): string {
  return `${getCurrentOrigin()}/i/${slug}`;
}

/** Deep link de WhatsApp con texto preconfigurado. */
export function whatsappShareUrl(text: string, url: string): string {
  const msg = encodeURIComponent(`${text} ${url}`);
  return `https://wa.me/?text=${msg}`;
}

/** Mailto de compartir. */
export function emailShareUrl(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Metadatos base del sitio para Next.js metadata API. */
export function buildMetadata(meta: SeoMeta) {
  return {
    title: meta.title,
    description: meta.description,
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: meta.url,
      images: meta.imageUrl ? [{ url: meta.imageUrl }] : [],
      type: "website",
    },
    twitter: {
      card: "summary_large_image" as const,
      title: meta.title,
      description: meta.description,
      images: meta.imageUrl ? [meta.imageUrl] : [],
    },
    alternates: { canonical: meta.url },
  };
}

/** Organización + sitio: identidad de marca para Google y asistentes de IA. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Invify",
        url: SITE_URL,
        logo: `${SITE_URL}/logo-invify.png`,
        description:
          "Plataforma mexicana de invitaciones digitales interactivas con IA para bodas, XV años, cumpleaños, baby showers, bautizos y eventos corporativos.",
        areaServed: "MX",
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "Invify",
        url: SITE_URL,
        inLanguage: "es-MX",
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };
}

/** Migas de pan para páginas de categoría y catálogo. */
export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

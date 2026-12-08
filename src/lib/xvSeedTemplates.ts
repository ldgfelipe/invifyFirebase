// ============================================================================
// PLANTILLAS XV AÑOS INICIALES (seed)
//
// La categoría "xv" existe en el catálogo desde el merge de la vista previa,
// pero en Firestore no hay ninguna plantilla de XV: /templates/xv se ve vacía.
// Estas 3 plantillas son el arranque aprobado por Felipe (8 dic 2026) y se
// siembran en producción desde Admin → Plantillas (POST /api/admin/seed-xv),
// porque en local no hay credenciales de Firebase Admin.
//
// Mismo diseño que el fragmento de scripts/seedData.mjs (baseBuilder):
// preloader, cabecera, cuenta regresiva, misa y recepción separadas,
// padrinos, itinerario del vals y RSVP. Fecha de demo lejana (15 may 2027)
// para no repetir las demos vencidas del catálogo.
// ============================================================================
import type { BuilderConfig, Template } from "./types";

/** Plantilla lista para sembrar: createdAt se pone al escribir en Firestore. */
export type XvSeedTemplate = Omit<Template, "createdAt">;

const DEMO_DATE = "2027-05-15T18:00:00";

function xvBuilder(params: {
  primaryColor: string;
  background: string;
  subtitle: string;
  overlay: string;
}): BuilderConfig {
  return {
    theme: {
      primaryColor: params.primaryColor,
      background: params.background,
      backgroundImage: "/api/thumb/lock/1",
      fontFamily: "serif",
    },
    modules: [
      { id: "pre", type: "preloader", visible: true, text: "Mis XV años", imageUrl: "/api/thumb/lock/101" },
      {
        id: "hdr",
        type: "header",
        visible: true,
        title: "Mis XV años",
        names: "Valeria — 15.05.2027",
        date: DEMO_DATE,
        subtitle: params.subtitle,
        imageUrl: "/api/thumb/lock/2",
        style: {
          backgroundImage: "/api/thumb/lock/2",
          backgroundOverlay: params.overlay,
          padding: "56px 20px",
          borderRadius: "20px",
        },
      },
      { id: "cd", type: "countdown", visible: true, targetDate: DEMO_DATE, label: "Falta para la gran noche" },
      { id: "misa", type: "location", visible: true, venue: "Misa de Acción de Gracias", address: "Parroquia por confirmar", lat: 19.0414, lng: -98.2063, mapUrl: "" },
      { id: "rec", type: "location", visible: true, venue: "Recepción y vals", address: "Salón por confirmar", lat: 19.0414, lng: -98.2063, mapUrl: "" },
      {
        id: "pad",
        type: "text",
        visible: true,
        title: "Mis padrinos",
        content: "<p>Padrinos de honor, de vals y de anillos — nombres por confirmar.</p>",
        align: "center",
      },
      {
        id: "it",
        type: "itinerary",
        visible: true,
        items: [
          { time: "18:00", title: "Misa" },
          { time: "19:30", title: "Recepción" },
          { time: "20:30", title: "Vals con papá" },
          { time: "21:00", title: "Apertura de pista" },
        ],
      },
      { id: "rs", type: "rsvp", visible: true, title: "Confirma tu asistencia", collectEmail: true },
    ],
  };
}

// thumbnailUrl/previewUrl siguen el patrón final de scripts/seedData.mjs
// (TEMPLATES inyecta /api/thumb/{id}); las imágenes de módulos usan
// /api/thumb/lock/N como el resto del seed, hasta tener fotos reales de XV.
export const XV_SEED_TEMPLATES: XvSeedTemplate[] = [
  {
    id: "xv-rosa-dorado",
    name: "XV Rosa y Dorado Clásico",
    category: "xv",
    thumbnailUrl: "/api/thumb/xv-rosa-dorado",
    previewUrl: "/api/thumb/xv-rosa-dorado?size=lg",
    active: true,
    builderConfig: xvBuilder({
      primaryColor: "#B76E79",
      background: "#FFF8F0",
      subtitle: "Con la bendición de Dios y de mis padres",
      overlay: "rgba(255,248,240,0.72)",
    }),
  },
  {
    id: "xv-azul-rey",
    name: "XV Azul Rey",
    category: "xv",
    thumbnailUrl: "/api/thumb/xv-azul-rey",
    previewUrl: "/api/thumb/xv-azul-rey?size=lg",
    active: true,
    builderConfig: xvBuilder({
      primaryColor: "#1E3A8A",
      background: "#F0F4FF",
      subtitle: "Una noche de gala bajo las estrellas",
      overlay: "rgba(240,244,255,0.72)",
    }),
  },
  {
    id: "xv-esmeralda",
    name: "XV Esmeralda Encantada",
    category: "xv",
    thumbnailUrl: "/api/thumb/xv-esmeralda",
    previewUrl: "/api/thumb/xv-esmeralda?size=lg",
    active: true,
    builderConfig: xvBuilder({
      primaryColor: "#0E6B4A",
      background: "#F2FBF5",
      subtitle: "Jardín, familia y vals al aire libre",
      overlay: "rgba(242,251,245,0.72)",
    }),
  },
];

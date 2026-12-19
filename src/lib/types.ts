// ============================================================================
// MODELOS DE DATOS - Invify
// Tipos TypeScript que reflejan el esquema de Firestore y el JSON del editor.
// ============================================================================

// ----------------------------- Auth / Usuarios -----------------------------
export type UserRole = "cliente" | "admin";

export interface UserBilling {
  rfc?: string;
  razonSocial?: string;
  emailFiscal?: string;
  direccion?: string;
  cp?: string;
  telefono?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: number; // epoch ms
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  billing?: UserBilling;
  // Entitlements de la cuenta (plan comprado, cupos y features).
  entitlements?: UserEntitlements;
  // Cuenta creada desde el admin solo para pruebas (no es un cliente real).
  testUser?: boolean;
  createdByAdmin?: string;
}

// ----------------------------- Catálogo -------------------------------------
import type { LoaderAnimationSetting } from "@/lib/loaderAnimations";

export type { LoaderAnimationSetting, LoaderAnimationId } from "@/lib/loaderAnimations";
export type TemplateCategory = "boda" | "cumpleanos" | "xv" | "babyshower" | "bautizo" | "corporativo";

export interface Template {
  id: string;
  name: string;
  category: TemplateCategory;
  thumbnailUrl: string;
  previewUrl: string;
  // JSON del diseño: secciones/widgets (ver BuilderConfig).
  builderConfig: BuilderConfig;
  active: boolean;
  createdAt: number;
}

// ----------------------------- Invitaciones --------------------------------
export type InvitationStatus = "draft" | "published";
export type InvitationTier = "free" | "premium";

export interface InvitationStats {
  views: number;
  uniqueViews: number;
}

export interface Invitation {
  id: string;
  ownerUid: string;
  templateId: string;
  title: string;
  slug: string; // único, /i/<slug>
  themeColor: string; // hex, ej. #D4AF37
  status: InvitationStatus;
  createdAt: number;
  orderId: string | null;
  planId?: string; // plan comprado
  tier: InvitationTier; // NUEVO: 'free' | 'premium'
  tierUpdatedAt?: number; // timestamp del último cambio de tier
  // Snapshot de features del plan al crearse (gating sin lookup en render).
  features?: PlanFeatures;
  // Despublicado automático por vigencia (fecha del evento + 1 día).
  unpublishedAt?: number;
  unpublishedReason?: string;
  // Ciclo de vida: el cliente puede "conservar" la invitación para no borrarla.
  retain?: boolean;
  retainedAt?: number;
  // Momento en que el barrido podrá eliminarla (despublicación + gracia).
  deleteAfter?: number;
  // Config personalizada del cliente (copia editable del template).
  builderConfig: BuilderConfig;
  stats: InvitationStats;
  // Publicación y control de cambios: al publicar se regalan 2 cambios
  // (changesAfterPublish = 0); cada guardado publicado suma 1. Agotados,
  // el cliente debe pedir permiso a Invify (ver ChangeRequest).
  publishedAt?: number;
  changesAfterPublish?: number;
  // Metadatos SEO opcionales por invitación.
  meta?: {
    description?: string;
    imageUrl?: string;
  };
}

// --------------------- Solicitudes de cambios extra ----------------------
// Cuando una invitación publicada agota sus 2 cambios, el cliente solicita
// permiso detallando el motivo; Invify aprueba (regala 2 más) o rechaza.
export type ChangeRequestStatus = "pending" | "approved" | "rejected";

export interface ChangeRequest {
  id: string;
  invitationId: string;
  ownerUid: string;
  invitationTitle: string;
  slug: string;
  motivo: string;
  status: ChangeRequestStatus;
  createdAt: number;
  decidedAt?: number;
  decidedBy?: string;
}

/** Cambios gratuitos tras cada publicación/aprobación. */
export const FREE_CHANGES_AFTER_PUBLISH = 2;

// ----------------------------- Formularios públicos ------------------------
export interface Rsvp {
  nombre: string;
  email: string;
  personas: number; // pax
  fecha: string; // ISO
  createdAt: number;
}

export interface QuizResponse {
  fecha: string;
  datos: Record<string, string>; // map pregunta -> respuesta
  createdAt: number;
}

// ----------------------------- Planes / Pagos ------------------------------
// Features incluidas en un plan (gating de módulos y capacidades).
export interface PlanFeatures {
  rsvp: boolean;
  quiz: boolean;
  audio: boolean; // "Música"
  stats: boolean; // estadísticas de vistas
  allTemplates: boolean; // acceso a todo el catálogo de temas/plantillas
  prioritySupport: boolean;
}

// Derechos que un plan otorga a la cuenta.
export interface PlanEntitlements {
  planId: string;
  planName: string;
  // Cupo de invitaciones ACTIVAS simultáneas; "unlimited" para Premium.
  quota: number | "unlimited";
  features: PlanFeatures;
  interval: "one_time" | "day" | "week" | "month" | "year";
}

// Snapshot de entitlements guardado en el usuario al comprar.
export interface UserEntitlements extends PlanEntitlements {
  // Plantillas permitidas (plantillas compradas) o "all" en Premium.
  allowedTemplateIds: string[] | "all";
  // Elecciones de plantilla pendientes: al comprar un plan SIN plantilla
  // (Básico/Pro) se otorga una elección por invitación del cupo; al crear la
  // invitación se consume una y la plantilla elegida pasa a allowedTemplateIds.
  // Ausente en cuentas anteriores a este campo (ver pendingTemplatePicks).
  pendingTemplatePicks?: number;
  // Para suscripciones (Premium): estado y vencimiento.
  subscriptionActive?: boolean;
  subscriptionExpiresAt?: number;
  updatedAt: number;
}

export interface Plan {
  id: string;
  name: string;
  name_en?: string;
  price: number; // en centavos (base, en MXN)
  currency: string;
  features: string[];
  // Entitlements del plan (si no existe, se usa el catálogo por defecto).
  entitlement?: Partial<PlanEntitlements>;
  stripePriceId: string; // legacy
  interval?: "one_time" | "day" | "week" | "month" | "year";
  stripePriceIdTest?: string;
  stripePriceIdLive?: string;
  stripeProductId?: string; // legacy
  stripeProductIdTest?: string;
  stripeProductIdLive?: string;
  price_usd?: number; // en centavos, para modo English
  price_idr?: number; // en centavos, para modo IDR
  price_es_appears_in?: PriceLocaleScope; // dónde se muestra el precio base (MXN)
  price_usd_appears_in?: PriceLocaleScope; // dónde se muestra el precio USD
}

export type PriceLocaleScope = "es" | "en" | "both";

export interface Order {
  id: string;
  uid: string;
  planId: string;
  templateId?: string;
  invitationId: string | null;
  // "plan_only": pago de plan sin plantilla; el cupo se otorga y la
  // plantilla se elige después desde el panel. "template": pago con plantilla.
  fulfillment?: "plan_only" | "template";
  status: "pending" | "paid" | "failed" | "canceled";
  provider?: "stripe" | "paypal" | "mercadopago";
  mode?: "test" | "live";
  providerRef?: string; // payment_intent/session/orden paypal/payment mp
  stripeSessionId: string;
  stripePaymentIntentId?: string;
  amount?: number; // en centavos
  currency?: string; // ej. "mxn", "usd"
  createdAt: number;
}

// ============================================================================
// BUILDER CONFIG - Estructura JSON de una invitación
// Es un array ordenado de módulos/widgets. Cada módulo es una unión
// discriminada por la propiedad "type".
// ============================================================================

export type ModuleType =
  | "preloader"
  | "header"
  | "countdown"
  | "audio"
  | "carousel"
  | "location"
  | "dresscode"
  | "itinerary"
  | "giftTable"
  | "quiz"
  | "rsvp"
  | "text";

export interface ModuleStyle {
  background?: string; // color sólido o gradiente (ej. "#FFFBF2" o "linear-gradient(...)")
  backgroundImage?: string; // URL de imagen de fondo del módulo
  backgroundOverlay?: string; // overlay rgba sobre imagen (ej. "rgba(0,0,0,0.4)")
  textColor?: string;
  padding?: string; // ej. "40px 20px"
  borderRadius?: string; // ej. "16px"
  border?: string; // ej. "1px solid #eee"
}

interface BaseModule {
  id: string; // id estable del módulo
  type: ModuleType;
  visible: boolean;
  style?: ModuleStyle; // estilos drásticos por módulo
}

export interface PreloaderModule extends BaseModule {
  type: "preloader";
  imageUrl?: string;
  text?: string;
  /**
   * Animación de la pantalla de carga. "random" (o ausente) hace que cada
   * visita elija una al azar; ver src/lib/loaderAnimations.ts.
   */
  animation?: LoaderAnimationSetting;
}

export interface HeaderModule extends BaseModule {
  type: "header";
  title: string;
  subtitle?: string;
  names?: string;
  date?: string;
  imageUrl?: string;
}

export interface CountdownModule extends BaseModule {
  type: "countdown";
  targetDate: string; // ISO
  label?: string;
}

export interface AudioModule extends BaseModule {
  type: "audio";
  src: string; // url de audio
  autoplay?: boolean;
}

export interface CarouselImage {
  url: string;
  caption?: string;
}
export interface CarouselModule extends BaseModule {
  type: "carousel";
  images: CarouselImage[];
}

export interface LocationModule extends BaseModule {
  type: "location";
  venue: string;
  address: string;
  lat: number;
  lng: number;
  mapUrl?: string;
}

export interface DresscodeModule extends BaseModule {
  type: "dresscode";
  code: string;
  description?: string;
  imageUrl?: string;
}

export interface ItineraryItem {
  time: string;
  title: string;
  description?: string;
}
export interface ItineraryModule extends BaseModule {
  type: "itinerary";
  items: ItineraryItem[];
}

export interface GiftItem {
  name: string;
  description?: string;
  url?: string;
  imageUrl?: string;
}
export interface GiftTableModule extends BaseModule {
  type: "giftTable";
  items: GiftItem[];
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
}
export interface QuizModule extends BaseModule {
  type: "quiz";
  title: string;
  questions: QuizQuestion[];
}

export interface RsvpModule extends BaseModule {
  type: "rsvp";
  title: string;
  collectEmail: boolean;
}

export interface TextModule extends BaseModule {
  type: "text";
  title?: string; // título opcional
  content: string; // HTML/rich text del mensaje (preserva formato)
  align?: "left" | "center" | "right" | "justify";
}

export type InvitationModule =
  | PreloaderModule
  | HeaderModule
  | CountdownModule
  | AudioModule
  | CarouselModule
  | LocationModule
  | DresscodeModule
  | ItineraryModule
  | GiftTableModule
  | QuizModule
  | RsvpModule
  | TextModule;

export interface BuilderConfig {
  // Orden de render. Los módulos con visible=false se omiten.
  modules: InvitationModule[];
  // Estilos globales de la invitación.
  theme: {
    primaryColor: string;
    background: string;
    backgroundImage?: string; // imagen de fondo global de la invitación
    backgroundOverlay?: string;
    textColor?: string;
    fontFamily: "serif" | "sans";
  };
}

// ----------------------------- Credenciales de pago (PRIVADO) -----------------
// Documento /paymentConfig/default. Solo accesible con Admin SDK en servidor o
// por un usuario con rol admin. NUNCA se devuelve al navegador en claro: la API
// de admin solo informa si cada clave existe y una mascara.
export interface PaymentSecrets {
  // Stripe
  stripeTestSecretKey?: string;
  stripeTestWebhookSecret?: string;
  stripeLiveSecretKey?: string;
  stripeLiveWebhookSecret?: string;

  // PayPal
  paypalTestSecret?: string;
  paypalLiveSecret?: string;

  // Mercado Pago
  mercadopagoTestAccessToken?: string;
  mercadopagoTestWebhookSecret?: string;
  mercadopagoLiveAccessToken?: string;
  mercadopagoLiveWebhookSecret?: string;
}

/** Estado de cada credencial para el panel admin: nunca el valor en claro. */
export type PaymentSecretStatus = Record<keyof PaymentSecrets, boolean>;

// ----------------------------- Utilidades SEO -------------------------------
export interface SeoMeta {
  title: string;
  description: string;
  imageUrl?: string;
  url: string;
}

// ----------------------------- Config del sitio (admin) ----------------------
// Documento /site/config editable desde el panel admin; alimenta el hero y el
// SEO de la landing principal. IMPORTANTE: este documento es de LECTURA
// PUBLICA, asi que solo puede contener datos publicables (claves publishable,
// client IDs, flags). Las claves secretas viven en /paymentConfig.
export interface SiteSettings {
  heroTitle: string;
  heroTitle_en?: string;
  heroSubtitle: string;
  heroSubtitle_en?: string;
  heroCta: string;
  heroCta_en?: string;
  heroImage?: string;
  // Fondo del hero, editable desde el admin. Si no se define, el hero usa
  // el color sólido del tema.
  heroBackgroundImage?: string;
  heroBackgroundImage_en?: string;
  metaDescription: string;
  metaDescription_en?: string;

  // Stripe - Test
  stripeTestPublishableKey?: string;

  // Stripe - Live
  stripeLivePublishableKey?: string;

  // PayPal - Test
  paypalTestClientId?: string;
  paypalTestWebhookId?: string;

  // PayPal - Live
  paypalLiveClientId?: string;
  paypalLiveWebhookId?: string;

  // Mercado Pago - Test
  mercadopagoTestPublicKey?: string;

  // Mercado Pago - Live
  mercadopagoLivePublicKey?: string;

  // Modo activo global (para UI)
  stripeTestMode?: boolean; // true = test, false = live

  // Banner promocional ES/EN (inicio y/o planes)
  banner?: PromoBanner;

  // ---- Marketing / analítica (editables desde el admin) ----
  // ID de Google Tag Manager, formato GTM-XXXXXXX.
  gtmId?: string;
  // ID numérico de Meta Pixel.
  metaPixelId?: string;
  // HTML libre inyectado en <head> y antes de </body>. Solo admins pueden
  // escribir /site/config. No pegar aquí claves ni secretos.
  customHeadScripts?: string;
  customBodyScripts?: string;
}

// ----------------------------- Config del asistente IA -----------------------
// Documento /aiConfig/global. Se guarda FUERA de /site/config a propósito:
// la colección /site es legible por cualquier visitante, mientras que
// /aiConfig solo la leen y escriben el Admin SDK y los usuarios con rol admin.
/**
 * Proveedores de IA soportados. Casi todos hablan el protocolo OpenAI
 * (POST {baseUrl}/chat/completions); Gemini usa su propio formato, y por eso
 * va aparte. "custom" cubre proxies y self-hosted arbitrarios.
 * Catálogo y valores por defecto: src/lib/ai/providers.ts
 */
export type AiProvider =
  // OpenAI-compatible
  | "openai"
  | "openrouter"
  | "groq"
  | "xai"
  | "deepseek"
  | "mistral"
  | "together"
  | "siliconflow"
  | "fireworks"
  | "cerebras"
  | "perplexity"
  | "nvidia"
  | "novita"
  | "hyperbolic"
  | "cloudflare"
  | "ollama"
  | "lmstudio"
  | "llamacpp"
  | "custom"
  // Formato nativo
  | "gemini";
export type AiLanguageMode = "auto" | "es" | "en";
export type AiImageSource = "local" | "picsum";

export interface AiTestResult {
  ok: boolean;
  message: string;
  model?: string;
  latencyMs?: number;
  at: number;
}

export interface AiProviderConfig {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
  enabled: boolean;
  priority: number; // 0 = mayor prioridad
}

export interface AiSettings {
  // Interruptor maestro. false = el wizard siempre usa el mock determinista.
  enabled: boolean;
  provider: AiProvider;
  // Credencial. Nunca se devuelve al cliente en claro (ver maskApiKey).
  apiKey: string;
  baseUrl: string;
  model: string;

  // Lista de proveedores con prioridad y fallback. Si es no vacía,
  // callAi intenta cada proveedor en orden de priority hasta obtener
  // respuesta. Los campos single (provider/apiKey/model/baseUrl) se
  // derivan de aiProviders[0] para compatibilidad con lo existente.
  aiProviders?: AiProviderConfig[];

  // Parámetros de generación
  temperature: number;   // 0 – 2
  maxTokens: number;     // 64 – 16000
  // Instrucción de sistema: define el rol y el tono de la IA.
  systemPrompt: string;
  // Reglas de negocio extra que se anexan al prompt de cada generación.
  customInstructions: string;

  // Idioma de salida. "auto" = el idioma que eligió el usuario en el wizard.
  languageMode: AiLanguageMode;

  // Comportamiento
  fallbackToMock: boolean;      // si la IA falla, genera con el mock
  imageSource: AiImageSource;   // local = /api/thumb/lock/N, picsum = externo
  maxGenerationsPerDay: number; // 0 = sin límite

  // Nombres por defecto cuando el usuario no los escribe.
  defaultNames: string;
  defaultNamesEn: string;

  // Resultado del último test de conexión.
  lastTest?: AiTestResult;
  updatedAt?: number;
  updatedBy?: string;
}

/** Vista pública de la config: la apiKey viene enmascarada. */
export type AiSettingsPublic = Omit<AiSettings, "apiKey" | "aiProviders"> & {
  apiKeyMasked: string;
  hasApiKey: boolean;
  apiKeyFromEnv: boolean;
  // Sin apiKey en claro ni siquiera anidada: solo la máscara.
  aiProviders: Array<Omit<AiProviderConfig, "apiKey"> & { apiKeyMasked: string }>;
};

// ----------------------------- Banner promocional -----------------------------
// Banner ES/EN editable desde el admin. Se muestra en el inicio y/o en planes.
export type BannerVariant = "gold" | "dark" | "light" | "gradient";
export type BannerPages = "home" | "pricing" | "both";

export interface PromoBanner {
  enabled: boolean;
  // En qué páginas se muestra
  pages: BannerPages;

  // Contenido (ES por defecto, _en para inglés)
  title: string;
  title_en?: string;
  text: string;
  text_en?: string;
  cta: string;
  cta_en?: string;
  link: string;
  badge?: string;
  badge_en?: string;

  // Apariencia
  variant: BannerVariant;
  image?: string;
  image_en?: string;
}

export const DEFAULT_BANNER: PromoBanner = {
  enabled: false,
  pages: "both",
  title: "Crea tu invitación con IA",
  title_en: "Create your invitation with AI",
  text: "Responde 4 preguntas y mira tu vista previa gratis antes de pagar.",
  text_en: "Answer 4 questions and see your free preview before paying.",
  cta: "Crear mi vista previa",
  cta_en: "Create my preview",
  link: "/?ai=1",
  badge: "Nuevo",
  badge_en: "New",
  variant: "gold",
};

// ----------------------------- Páginas CMS -----------------------------------
// Cada página es un documento en /pages/{pageId}
export interface Page {
  id: string;
  slug: string;           // URL path, ej: "/", "/nosotros", "/servicios"
  title: string;          // Título interno
  seoTitle?: string;      // Título SEO (opcional, usa title si no)
  metaDescription?: string;
  metaImage?: string;     // Open Graph image
  builderConfig: BuilderConfig;  // Contenido visual (módulos)
  status: "draft" | "published";
  isHome: boolean;        // Solo una puede ser true (la home "/")
  createdAt: number;
  updatedAt: number;
}

// ----------------------------- Logs / Auditoría -------------------------------
export type LogAction =
  | "user.login"
  | "user.logout"
  | "user.register"
  | "user.profile_update"
  | "user.password_change"
  | "order.created"
  | "order.paid"
  | "order.failed"
  | "order.cancelled"
  | "order.refunded"
  | "invitation.created"
  | "invitation.updated"
  | "invitation.published"
  | "invitation.unpublished"
  | "invitation.retained"
  | "invitation.deleted"
  | "invitation.cloned_from_template"
  | "template.created"
  | "template.updated"
  | "template.deleted"
  | "template.activated"
  | "template.deactivated"
  | "page.created"
  | "page.updated"
  | "page.published"
  | "page.unpublished"
  | "page.deleted"
  | "page.set_as_home"
  | "settings.updated"
  | "settings.payment_keys_updated"
  | "webhook.received"
  | "webhook.processed"
  | "webhook.failed"
  | "payment.processed"
  | "payment.refunded"
  | "admin.user_created"
  | "admin.user_updated"
  | "admin.user_deleted"
  | "admin.role_changed"
  | "admin.plan_changed";

export interface LogEntry {
  id: string;
  action: LogAction;
  timestamp: number; // epoch ms
  userId?: string;        // quién realizó la acción
  userEmail?: string;
  userRole?: string;      // "cliente" | "admin"
  targetId?: string;      // ID del recurso afectado (orderId, invitationId, etc.)
  targetType?: string;    // "order" | "invitation" | "page" | "template" | "user" | "settings"
  metadata?: Record<string, any>; // datos adicionales flexibles
  ip?: string;
  userAgent?: string;
  severity: "info" | "warning" | "error";
  description: string;    // texto legible para humanos
}

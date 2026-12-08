// ============================================================================
// PAYMENTS - Configuración de claves por proveedor.
// Prioridad por campo: /paymentConfig (Firestore, PRIVADO, solo admin) >
// /site/config (solo para identificadores PUBLICOS: publishable keys,
// client IDs y public keys, que el panel ya guarda ahí) > env vars.
//
// NOTA DE SEGURIDAD: las claves secretas estuvieron hasta ahora en
// /site/config, que tiene "allow read: if true" porque el landing lo lee con el
// SDK web. Eso hacia que cualquier persona pudiera leer las claves secretas
// desde Firestore sin iniciar sesion. Ahora /site/config solo guarda contenido
// publico y las claves secretas viven en /paymentConfig, cerrado a admin.
// ============================================================================
import { adminDb } from "@/lib/firebase/admin";
import type { PaymentMode, PaymentProvider } from "./types";

export interface ProviderCredentials {
  mode: PaymentMode;
  // Stripe
  secretKey?: string;
  publishableKey?: string;
  webhookSecret?: string;
  // PayPal
  clientId?: string;
  clientSecret?: string;
  webhookId?: string;
  // Mercado Pago
  accessToken?: string;
  publicKey?: string;
  mpWebhookSecret?: string;
}

/** Colección privada de credenciales. Nunca leer con el SDK web. */
const PAYMENT_CONFIG_COLLECTION = "paymentConfig";
const PAYMENT_CONFIG_DOC = "default";

/** Rellena solo los campos que aún falten, sin sobrescribir los ya leídos. */
function fillMissing(
  target: ProviderCredentials,
  source: Partial<ProviderCredentials>
): void {
  for (const [key, value] of Object.entries(source) as Array<
    [keyof ProviderCredentials, string | undefined]
  >) {
    if (key === "mode") continue;
    if (value && !target[key]) target[key] = value as never;
  }
}

/** Lee la config de un proveedor para el modo solicitado. */
export async function getProviderCredentials(
  provider: PaymentProvider,
  mode: PaymentMode
): Promise<ProviderCredentials> {
  const [paymentConfig, siteConfig] = await Promise.all([
    loadPaymentConfig(),
    loadSiteConfig(),
  ]);

  // Camino 1: /paymentConfig (Firestore privado, secretos + públicos si están)
  const resolved: ProviderCredentials = {
    mode,
    ...pickForMode(provider, mode, paymentConfig),
  };

  // Camino 2: /site/config, solo identificadores públicos. El panel de admin
  // guarda ahí publishable keys, client IDs y public keys; antes este camino
  // no existía y el servidor los veía vacíos aunque el admin los hubiera
  // capturado (por eso Stripe/PayPal fallaban y Mercado Pago no: su Access
  // Token sí vive en /paymentConfig).
  fillMissing(resolved, pickPublicForMode(provider, mode, siteConfig));

  // Camino 3: env vars (fallback por campo, no todo o nada)
  fillMissing(resolved, pickFromEnv(provider, mode));

  return resolved;
}

/** Comprueba si ya hay credenciales suficientes para el proveedor. */
export function hasCredentials(provider: PaymentProvider, creds: ProviderCredentials): boolean {
  switch (provider) {
    case "stripe":
      return Boolean(creds.secretKey);
    case "paypal":
      return Boolean(creds.clientId && creds.clientSecret);
    case "mercadopago":
      return Boolean(creds.accessToken);
  }
}

/**
 * Lee las credenciales desde Firestore con el Admin SDK, que ignora las reglas.
 * El navegador nunca debe leer este documento.
 */
async function loadPaymentConfig(): Promise<Record<string, any>> {
  try {
    const snap = await adminDb.collection(PAYMENT_CONFIG_COLLECTION).doc(PAYMENT_CONFIG_DOC).get();
    return snap.exists ? (snap.data() as Record<string, any>) : {};
  } catch {
    return {};
  }
}

/** Lee /site/config (documento público, solo identificadores no secretos). */
async function loadSiteConfig(): Promise<Record<string, any>> {
  try {
    const snap = await adminDb.collection("site").doc("config").get();
    return snap.exists ? (snap.data() as Record<string, any>) : {};
  } catch {
    return {};
  }
}

/** Identificadores públicos (no secretos) que el panel guarda en /site/config. */
export const PUBLIC_IDENTIFIER_FIELDS = [
  "stripeTestPublishableKey",
  "stripeLivePublishableKey",
  "paypalTestClientId",
  "paypalLiveClientId",
  "paypalTestWebhookId",
  "paypalLiveWebhookId",
  "mercadopagoTestPublicKey",
  "mercadopagoLivePublicKey",
] as const;

export type PublicIdentifierField = (typeof PUBLIC_IDENTIFIER_FIELDS)[number];

/** "pk_test_51ABC...lTN" -> nunca el valor completo. */
export function maskCredential(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) return "";
  return `${value.slice(0, 10)}${"*".repeat(8)}${value.slice(-4)}`;
}

/** Estado {set, masked} de los identificadores públicos en /site/config. */
export async function getPublicIdentifierStatus(): Promise<
  Record<PublicIdentifierField, { set: boolean; masked: string }>
> {
  const site = await loadSiteConfig();
  const out = {} as Record<PublicIdentifierField, { set: boolean; masked: string }>;
  for (const field of PUBLIC_IDENTIFIER_FIELDS) {
    const raw = site[field];
    const set = typeof raw === "string" && raw.length > 0;
    out[field] = { set, masked: set ? maskCredential(raw) : "" };
  }
  return out;
}

/** Extrae los identificadores públicos de /site/config para (provider, modo). */
function pickPublicForMode(
  provider: PaymentProvider,
  mode: PaymentMode,
  s: Record<string, any>
): Partial<ProviderCredentials> {
  const t = mode === "test" ? "Test" : "Live";
  switch (provider) {
    case "stripe":
      return { publishableKey: s[`stripe${t}PublishableKey`] };
    case "paypal":
      return {
        clientId: s[`paypal${t}ClientId`],
        webhookId: s[`paypal${t}WebhookId`],
      };
    case "mercadopago":
      return { publicKey: s[`mercadopago${t}PublicKey`] };
  }
}

/** Extrae las claves del SiteSettings correspondientes al (provider, modo). */
function pickForMode(
  provider: PaymentProvider,
  mode: PaymentMode,
  s: Record<string, any>
): Partial<ProviderCredentials> {
  const t = mode === "test" ? "Test" : "Live";
  switch (provider) {
    case "stripe":
      return {
        secretKey: s[`stripe${t}SecretKey`],
        publishableKey: s[`stripe${t}PublishableKey`],
        webhookSecret: s[`stripe${t}WebhookSecret`],
      };
    case "paypal":
      return {
        clientId: s[`paypal${t}ClientId`],
        clientSecret: s[`paypal${t}Secret`],
        webhookId: s[`paypal${t}WebhookId`],
      };
    case "mercadopago":
      return {
        accessToken: s[`mercadopago${t}AccessToken`],
        publicKey: s[`mercadopago${t}PublicKey`],
        mpWebhookSecret: s[`mercadopago${t}WebhookSecret`],
      };
  }
}

/** Fallback a variables de entorno. */
function pickFromEnv(
  provider: PaymentProvider,
  mode: PaymentMode
): Partial<ProviderCredentials> {
  switch (provider) {
    case "stripe": {
      const secret = process.env.STRIPE_SECRET_KEY ?? "";
      const isLive = secret.startsWith("sk_live");
      const matches = (mode === "live") === isLive;
      return matches
        ? {
            secretKey: secret,
            publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
            webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
          }
        : {};
    }
    case "paypal": {
      const clientId = process.env.PAYPAL_CLIENT_ID ?? "";
      const live = Boolean(process.env.PAYPAL_ENV === "live");
      return clientId
        ? {
            clientId,
            clientSecret: process.env.PAYPAL_CLIENT_SECRET,
            webhookId: process.env.PAYPAL_WEBHOOK_ID,
            mode: mode === "live" ? (live ? "live" : "test") : mode,
          }
        : {};
    }
    case "mercadopago":
      return {
        accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN,
        publicKey: process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY,
        mpWebhookSecret: process.env.MERCADOPAGO_WEBHOOK_SECRET,
      };
  }
}
// ============================================================================
// API /api/admin/payment-config/verify (POST)
// Verifica las credenciales de un proveedor SIN cobrar nada:
//   - stripe:      balance.retrieve() con la Secret Key;
//   - paypal:      obtención de token OAuth (sandbox o live);
//   - mercadopago: GET /users/me con el Access Token.
// Solo admin. Devuelve { ok, provider, mode, detail } sin exponer secretos y
// registra el intento en /logs.
// ============================================================================
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { adminDb, adminAuth } from "@/lib/firebase/admin";
import { getProviderCredentials } from "@/lib/payments/config";
import type { PaymentMode, PaymentProvider } from "@/lib/payments/types";

export const runtime = "nodejs";

const PROVIDERS: PaymentProvider[] = ["stripe", "paypal", "mercadopago"];

async function verifyAdmin(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  const idToken = authHeader.replace("Bearer ", "");
  if (!idToken) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const uid = decoded.uid;
    const userSnap = await adminDb.collection("users").doc(uid).get();
    if (!userSnap.exists || (userSnap.data() as { role?: string }).role !== "admin") return null;
    return uid;
  } catch {
    return null;
  }
}

async function verifyStripe(mode: PaymentMode): Promise<string> {
  const creds = await getProviderCredentials("stripe", mode);
  if (!creds.secretKey) throw new Error("No hay Secret Key de Stripe configurada para este modo");
  const stripe = new Stripe(creds.secretKey, { apiVersion: "2023-10-16" });
  const balance = await stripe.balance.retrieve();
  const currencies = (balance.available ?? []).map((b) => b.currency.toUpperCase()).join(", ");
  return currencies
    ? `Credenciales válidas. Saldo disponible en: ${currencies}.`
    : "Credenciales válidas (sin saldo disponible).";
}

async function verifyPaypal(mode: PaymentMode): Promise<string> {
  const creds = await getProviderCredentials("paypal", mode);
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error("No hay Client ID y Secret de PayPal configurados para este modo");
  }
  const base = mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  const auth = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`PayPal rechazó las credenciales (${res.status}) ${detail.slice(0, 120)}`);
  }
  return "Credenciales válidas. Token de acceso obtenido.";
}

async function verifyMercadoPago(mode: PaymentMode): Promise<string> {
  const creds = await getProviderCredentials("mercadopago", mode);
  if (!creds.accessToken) {
    throw new Error("No hay Access Token de Mercado Pago configurado para este modo");
  }
  const res = await fetch("https://api.mercadopago.com/users/me", {
    headers: { Authorization: `Bearer ${creds.accessToken}` },
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Mercado Pago rechazó el token (${res.status}) ${detail.slice(0, 120)}`);
  }
  const data = (await res.json()) as { nickname?: string; id?: number };
  return data.nickname
    ? `Token válido. Cuenta: ${data.nickname}.`
    : "Token válido.";
}

export async function POST(req: NextRequest) {
  const uid = await verifyAdmin(req);
  if (!uid) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  let body: { provider?: string; mode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  const provider = body.provider as PaymentProvider | undefined;
  const mode: PaymentMode = body.mode === "live" ? "live" : "test";
  if (!provider || !PROVIDERS.includes(provider)) {
    return NextResponse.json({ error: "Proveedor no soportado" }, { status: 400 });
  }

  let detail: string;
  try {
    detail =
      provider === "stripe"
        ? await verifyStripe(mode)
        : provider === "paypal"
          ? await verifyPaypal(mode)
          : await verifyMercadoPago(mode);
  } catch (err: any) {
    await adminDb.collection("logs").add({
      action: "payment_config.verified",
      userId: uid,
      targetId: `paymentConfig/${provider}/${mode}`,
      targetType: "settings",
      metadata: { provider, mode, ok: false },
      description: `Verificación de ${provider} (${mode}) falló: ${err?.message ?? "error"}`,
      severity: "error",
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: false, provider, mode, error: err?.message ?? "Verificación fallida" }, { status: 400 });
  }

  await adminDb.collection("logs").add({
    action: "payment_config.verified",
    userId: uid,
    targetId: `paymentConfig/${provider}/${mode}`,
    targetType: "settings",
    metadata: { provider, mode, ok: true },
    description: `Verificación de ${provider} (${mode}) correcta`,
    severity: "info",
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, provider, mode, detail });
}

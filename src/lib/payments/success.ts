// ============================================================================
// PAYMENTS - Finalización de pago exitoso (compartido por los 3 proveedores).
// Dos modalidades:
//   - con plantilla: clona la plantilla seleccionada, marca la invitación
//     como premium y la orden como pagada;
//   - sin plantilla ("plan_only"): NO clona nada; otorga el cupo y las
//     features del plan a la cuenta, marca la orden como pagada con
//     invitationId null y fulfillment "plan_only", para que el cliente elija
//     cualquier plantilla permitida después desde su panel.
// Es idempotente (si la orden ya está pagada, no repite).
// ============================================================================
import { adminDb } from "@/lib/firebase/admin";
import { cloneTemplateToInvitation } from "@/lib/firestore";
import { generateUniqueSlug } from "@/lib/slug";
import { LogHelper, log } from "@/lib/logging";
import {
  resolvePlanEntitlements,
  mergeEntitlements,
} from "@/lib/plans";
import type { UserEntitlements } from "@/lib/types";

export async function processPaymentSuccess(params: {
  orderId: string;
  uid: string;
  /** Null cuando se compra solo el plan, sin plantilla elegida todavía. */
  templateId?: string | null;
  provider?: string;
  providerRef?: string;
}) {
  const orderRef = adminDb.collection("orders").doc(params.orderId);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) {
    await log({
      action: "webhook.failed",
      targetId: params.orderId,
      targetType: "order",
      severity: "error",
      metadata: { reason: "order-not-found", provider: params.provider },
      description: "Orden no encontrada al procesar pago",
    });
    throw new Error("Orden no encontrada");
  }

  const order = orderSnap.data() as any;
  if (order.status === "paid") {
    await log({
      action: "webhook.processed",
      targetId: params.orderId,
      targetType: "order",
      metadata: { reason: "duplicate" },
      description: "Order ya procesado (duplicado)",
    });
    return;
  }

  const templateId = params.templateId ?? null;

  // Entitlements efectivos del plan comprado (catálogo + override en /plans).
  const planSnap = await adminDb.collection("plans").doc(order.planId ?? "").get();
  const planData = planSnap.exists ? (planSnap.data() as any) : null;
  const planEnt = resolvePlanEntitlements(order.planId, planData);

  // ---- Pago de plan sin plantilla: solo otorga el cupo ----------------------
  if (!templateId) {
    if (planEnt) {
      const userRef = adminDb.collection("users").doc(params.uid);
      const userSnap = await userRef.get();
      const current = (userSnap.data() as any)?.entitlements as
        | UserEntitlements
        | undefined;
      const merged = mergeEntitlements({
        current: current ?? null,
        plan: planEnt,
      });
      await userRef.set({ entitlements: merged }, { merge: true });
    }

    await orderRef.update({
      status: "paid",
      invitationId: null,
      fulfillment: "plan_only",
      ...(params.provider ? { provider: params.provider } : {}),
      ...(params.providerRef ? { providerRef: params.providerRef } : {}),
      paidAt: Date.now(),
    });

    await log({
      action: "order.paid",
      targetId: params.orderId,
      targetType: "order",
      userId: params.uid,
      metadata: { fulfillment: "plan_only", provider: params.provider },
      description: `Pago completado (solo plan, sin plantilla): cupo otorgado a ${params.uid}`,
    });
    return;
  }

  const tplSnap = await adminDb.collection("templates").doc(templateId).get();
  if (!tplSnap.exists) {
    await log({
      action: "webhook.failed",
      targetId: params.orderId,
      targetType: "order",
      severity: "error",
      metadata: { reason: "template-not-found", templateId },
      description: "Plantilla no existe en Firestore",
    });
    throw new Error("Plantilla no encontrada");
  }
  const tplName = (tplSnap.data() as any).name ?? "mi-invitacion";

  const slug = await generateUniqueSlug(tplName, async (candidate) => {
    const snap = await adminDb
      .collection("invitations")
      .where("slug", "==", candidate)
      .limit(1)
      .get();
    return !snap.empty;
  });

  const invitationId = await cloneTemplateToInvitation({
    ownerUid: params.uid,
    templateId,
    slug,
    planId: order.planId ?? "",
    orderId: params.orderId,
    features: planEnt?.features,
  });

  await adminDb.collection("invitations").doc(invitationId).update({
    tier: "premium",
    tierUpdatedAt: Date.now(),
  });

  // Otorga/actualiza los entitlements de la cuenta (cupo + features + temas).
  if (planEnt) {
    const userRef = adminDb.collection("users").doc(params.uid);
    const userSnap = await userRef.get();
    const current = (userSnap.data() as any)?.entitlements as
      | UserEntitlements
      | undefined;
    const merged = mergeEntitlements({
      current: current ?? null,
      plan: planEnt,
      templateId,
    });
    await userRef.set({ entitlements: merged }, { merge: true });
  }

  await orderRef.update({
    status: "paid",
    invitationId,
    fulfillment: "template",
    ...(params.provider ? { provider: params.provider } : {}),
    ...(params.providerRef ? { providerRef: params.providerRef } : {}),
    paidAt: Date.now(),
  });

  await LogHelper.orderPaid(params.orderId, invitationId, params.uid);
  await LogHelper.invitationCloned(invitationId, templateId, params.uid);
}

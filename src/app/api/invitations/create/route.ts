// ============================================================================
// API /api/invitations/create
// Crea una invitación consumiendo el cupo del plan de la cuenta (sin pago).
// Valida: sesión, plan con cupo disponible y acceso a la plantilla.
// ============================================================================
import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import {
  getAccountUsage,
  entitlementAllowsTemplate,
} from "@/lib/entitlements";
import { canUseTemplate, pendingTemplatePicks } from "@/lib/plans";
import type { UserEntitlements } from "@/lib/types";
import { cloneTemplateToInvitation } from "@/lib/firestore";
import { generateUniqueSlug } from "@/lib/slug";
import { LogHelper } from "@/lib/logging";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const idToken = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
  if (!idToken) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  let uid: string;
  try {
    uid = (await adminAuth.verifyIdToken(idToken)).uid;
  } catch {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }

  let body: { templateId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }
  const templateId = body.templateId;
  if (!templateId) {
    return NextResponse.json({ error: "templateId requerido" }, { status: 400 });
  }

  const usage = await getAccountUsage(uid);
  if (!usage.entitlements) {
    return NextResponse.json(
      { error: "No tienes un plan con invitaciones disponibles. Compra un plan para crear." },
      { status: 402 }
    );
  }
  // Plantilla ya permitida, o elección pendiente de un plan comprado sin
  // plantilla (se consume al crear; ver pendingTemplatePicks en lib/plans).
  const yaPermitida = entitlementAllowsTemplate(usage.entitlements, templateId);
  if (!yaPermitida && pendingTemplatePicks(usage.entitlements) <= 0) {
    return NextResponse.json(
      { error: "Tu plan no incluye esta plantilla. Mejora a Premium para todo el catálogo." },
      { status: 403 }
    );
  }
  if (!usage.canCreateMore) {
    return NextResponse.json(
      { error: "Alcanzaste el límite de invitaciones activas de tu plan." },
      { status: 409 }
    );
  }

  const tplSnap = await adminDb.collection("templates").doc(templateId).get();
  if (!tplSnap.exists || (tplSnap.data() as any).active === false) {
    return NextResponse.json({ error: "Plantilla no disponible" }, { status: 404 });
  }
  const tplName = (tplSnap.data() as any).name ?? "mi-invitacion";

  // Consumir la elección pendiente en una transacción (relee entitlements
  // para que dos creaciones simultáneas no gasten la misma elección) y dejar
  // la plantilla elegida como permitida para reutilizarla en el cupo.
  let eleccionConsumida = false;
  if (!yaPermitida) {
    const userRef = adminDb.collection("users").doc(uid);
    try {
      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        const ent = (snap.data() as any)?.entitlements as
          | UserEntitlements
          | undefined;
        if (!ent) throw new Error("sin-plan");
        if (canUseTemplate(ent, templateId)) return; // ya permitida: no gastar
        const picks = pendingTemplatePicks(ent);
        if (picks <= 0) throw new Error("sin-elecciones");
        tx.set(
          userRef,
          {
            entitlements: {
              ...ent,
              allowedTemplateIds: Array.from(
                new Set([
                  ...(Array.isArray(ent.allowedTemplateIds)
                    ? ent.allowedTemplateIds
                    : []),
                  templateId,
                ])
              ),
              pendingTemplatePicks: picks - 1,
              updatedAt: Date.now(),
            },
          },
          { merge: true }
        );
        eleccionConsumida = true;
      });
    } catch (err: any) {
      if (err?.message === "sin-elecciones" || err?.message === "sin-plan") {
        return NextResponse.json(
          { error: "Tu plan no incluye esta plantilla. Mejora a Premium para todo el catálogo." },
          { status: 403 }
        );
      }
      throw err;
    }
  }

  const slug = await generateUniqueSlug(tplName, async (candidate) => {
    const snap = await adminDb
      .collection("invitations")
      .where("slug", "==", candidate)
      .limit(1)
      .get();
    return !snap.empty;
  });

  try {
    const invitationId = await cloneTemplateToInvitation({
      ownerUid: uid,
      templateId,
      slug,
      planId: usage.entitlements.planId,
      orderId: null,
      features: usage.entitlements.features,
    });
    await LogHelper.invitationCloned(invitationId, templateId, uid);
    return NextResponse.json({ invitationId, slug });
  } catch (err: any) {
    // Si la clonación falló, devolver la elección consumida para que el
    // cliente no pierda lo que pagó por un error nuestro.
    if (eleccionConsumida) {
      const userRef = adminDb.collection("users").doc(uid);
      await adminDb
        .runTransaction(async (tx) => {
          const snap = await tx.get(userRef);
          const ent = (snap.data() as any)?.entitlements as
            | UserEntitlements
            | undefined;
          if (!ent || ent.features.allTemplates) return;
          tx.set(
            userRef,
            {
              entitlements: {
                ...ent,
                allowedTemplateIds: Array.isArray(ent.allowedTemplateIds)
                  ? ent.allowedTemplateIds.filter((id) => id !== templateId)
                  : ent.allowedTemplateIds,
                pendingTemplatePicks:
                  (typeof ent.pendingTemplatePicks === "number"
                    ? ent.pendingTemplatePicks
                    : 0) + 1,
                updatedAt: Date.now(),
              },
            },
            { merge: true }
          );
        })
        .catch((e) => console.error("[create] rollback elección", e));
    }
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

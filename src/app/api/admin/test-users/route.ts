// ============================================================================
// API /api/admin/test-users
// Crea y elimina usuarios de PRUEBA desde el admin, sin que el admin tenga
// que registrarse con otro correo ni pasar por el checkout.
//
// POST   -> crea el usuario en Firebase Auth + /users/{uid} (role cliente,
//           testUser: true) con el plan asignado y, opcionalmente, un pedido
//           manual pagado (provider "manual", como /api/admin/user-plan).
// DELETE -> ?uid=... solo si el doc tiene testUser: true; borra el usuario
//           Auth y el doc /users. Las invitaciones quedan intactas.
//
// La contraseña temporal la define el admin en el formulario; debe
// cambiarse o eliminarse la cuenta al terminar las pruebas.
// ============================================================================
import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { resolvePlanEntitlements, replaceEntitlements } from "@/lib/plans";
import { log } from "@/lib/logging";

export const runtime = "nodejs";

async function requireAdmin(req: NextRequest) {
  const raw = (req.headers.get("authorization") ?? "").replace("Bearer ", "").trim();
  if (!raw) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(raw);
    const snap = await adminDb.collection("users").doc(decoded.uid).get();
    if (!snap.exists || snap.data()?.role !== "admin") return null;
    return { uid: decoded.uid, email: decoded.email ?? null };
  } catch {
    return null;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  let body: {
    email?: string;
    name?: string;
    password?: string;
    planId?: string;
    charge?: boolean;
    reason?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const name = (body.name ?? "").trim();
  const password = body.password ?? "";
  const planId = (body.planId ?? "").trim();
  const charge = Boolean(body.charge);
  const reason = (body.reason ?? "").trim();

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Correo inválido" }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "La contraseña debe tener al menos 6 caracteres" }, { status: 400 });
  }
  if (!planId) {
    return NextResponse.json({ error: "Falta planId" }, { status: 400 });
  }
  if (!reason) {
    return NextResponse.json(
      { error: "Es obligatorio indicar el motivo: queda registrado en el log de auditoría." },
      { status: 400 }
    );
  }

  const planSnap = await adminDb.collection("plans").doc(planId).get();
  if (!planSnap.exists) {
    return NextResponse.json({ error: `El plan "${planId}" no existe` }, { status: 404 });
  }
  const planData = planSnap.data() as any;
  const resolved = resolvePlanEntitlements(planId, planData);
  if (!resolved) {
    return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
  }
  const entitlements = replaceEntitlements({ current: null, plan: resolved });

  let created: { uid: string } | null = null;
  try {
    created = await adminAuth.createUser({
      email,
      password,
      displayName: name || undefined,
    });
    const uid = created.uid;

    await adminDb.collection("users").doc(uid).set({
      uid,
      email,
      displayName: name,
      role: "cliente",
      testUser: true,
      createdByAdmin: admin.email ?? admin.uid,
      createdAt: Date.now(),
      entitlements,
    });

    let orderId: string | null = null;
    if (charge) {
      const orderRef = adminDb.collection("orders").doc();
      orderId = orderRef.id;
      await orderRef.set({
        id: orderRef.id,
        uid,
        planId,
        invitationId: null,
        status: "paid",
        provider: "manual",
        stripeSessionId: `admin_${orderRef.id}`,
        amount: planData?.price ?? 0,
        currency: planData?.currency ?? "mxn",
        createdAt: Date.now(),
        paidAt: Date.now(),
        appliedBy: admin.email ?? admin.uid,
        note: reason,
        test: true,
      });
    }

    await log({
      action: "admin.user_created",
      userId: admin.uid,
      userEmail: admin.email ?? admin.uid,
      targetId: uid,
      targetType: "user",
      severity: "info",
      description: `Admin creó usuario de prueba ${email} con plan ${entitlements.planName}`,
      metadata: { planId, orderId, charged: charge, reason, por: admin.email ?? admin.uid },
    });

    return NextResponse.json({
      ok: true,
      uid,
      email,
      planName: entitlements.planName,
      orderId,
    });
  } catch (err: any) {
    // Si Firestore falló tras crear el usuario en Auth, no dejarlo huérfano.
    if (created) {
      try {
        await adminAuth.deleteUser(created.uid);
      } catch {
        // Si tampoco se pudo borrar, el log del error basta: el admin puede
        // eliminarlo desde /admin/users (solo cuentas testUser).
      }
    }
    const code = err?.code as string | undefined;
    if (code === "auth/email-already-exists") {
      return NextResponse.json({ error: "Ese correo ya está registrado" }, { status: 409 });
    }
    return NextResponse.json({ error: err?.message ?? "No se pudo crear el usuario" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const uid = (req.nextUrl.searchParams.get("uid") ?? "").trim();
  if (!uid) return NextResponse.json({ error: "Falta uid" }, { status: 400 });

  const userRef = adminDb.collection("users").doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  }
  const data = snap.data() as any;
  if (!data.testUser) {
    return NextResponse.json(
      { error: "Solo se pueden eliminar usuarios de prueba (testUser)" },
      { status: 403 }
    );
  }

  // Borra Auth aunque el doc ya no existiera en Auth: el doc es la fuente.
  try {
    await adminAuth.deleteUser(uid);
  } catch (err: any) {
    if (err?.code !== "auth/user-not-found") {
      return NextResponse.json({ error: err?.message ?? "No se pudo eliminar el usuario" }, { status: 500 });
    }
  }
  await userRef.delete();

  await log({
    action: "admin.user_deleted",
    userId: admin.uid,
    userEmail: admin.email ?? admin.uid,
    targetId: uid,
    targetType: "user",
    severity: "warning",
    description: `Admin eliminó usuario de prueba ${data.email ?? uid}. Las invitaciones quedan intactas.`,
    metadata: { email: data.email ?? null, por: admin.email ?? admin.uid },
  });

  return NextResponse.json({
    ok: true,
    uid,
    invitationsKept: true,
    message: "Usuario de prueba eliminado. Sus invitaciones quedan intactas.",
  });
}

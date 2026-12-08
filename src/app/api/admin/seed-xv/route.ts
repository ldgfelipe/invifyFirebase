// ============================================================================
// API /api/admin/seed-xv
// Siembra las 3 plantillas iniciales de XV años en /templates desde el
// sistema desplegado (en local no hay credenciales de Firebase Admin).
//
// POST { overwrite?: boolean }
//   - Idempotente: si el documento ya existe y no viene overwrite, se omite
//     (así un doble clic o una plantilla ya editada en admin no se pisa).
//   - createdAt = ahora + índice, para que el orden del catálogo sea estable.
// Devuelve { ok, created: [ids], skipped: [ids] }.
// ============================================================================
import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { XV_SEED_TEMPLATES } from "@/lib/xvSeedTemplates";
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

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  // Body opcional: sin body (o vacío) se siembra sin sobrescribir.
  let overwrite = false;
  try {
    const body = await req.json().catch(() => null);
    overwrite = Boolean(body?.overwrite);
  } catch {
    overwrite = false;
  }

  const created: string[] = [];
  const skipped: string[] = [];
  const now = Date.now();

  try {
    for (const [index, template] of XV_SEED_TEMPLATES.entries()) {
      const ref = adminDb.collection("templates").doc(template.id);
      const snap = await ref.get();
      if (snap.exists && !overwrite) {
        skipped.push(template.id);
        continue;
      }
      await ref.set({ ...template, createdAt: now + index });
      created.push(template.id);
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "No se pudieron sembrar las plantillas XV", created, skipped },
      { status: 500 }
    );
  }

  await log({
    action: "template.created",
    userId: admin.uid,
    userEmail: admin.email ?? admin.uid,
    userRole: "admin",
    targetId: "xv-seed",
    targetType: "template",
    severity: "info",
    description: `Admin sembró plantillas XV: creadas [${created.join(", ")}], omitidas [${skipped.join(", ")}]`,
    metadata: { created, skipped, overwrite, por: admin.email ?? admin.uid },
  });

  return NextResponse.json({ ok: true, created, skipped });
}

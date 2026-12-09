"use client";

// ============================================================================
// GESTOR DE USUARIOS (/admin/users)
// Administrar permisos (rol), datos fiscales, y ver compras/facturación.
// ============================================================================
import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/client";
import {
  collection,
  query,
  orderBy,
  getDocs,
  doc,
  updateDoc,
} from "firebase/firestore";
import type { UserProfile, UserBilling, Order, Plan, Invitation } from "@/lib/types";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/currency";
import { isOwnerAdminEmail } from "@/lib/config";
import InvoiceModal from "@/components/admin/InvoiceModal";
import { formatQuota, resolvePlanEntitlements } from "@/lib/plans";

const ORDER_STATUS: Record<string, { label: string; cls: string }> = {
  paid: { label: "Pagado", cls: "bg-green-100 text-green-700" },
  pending: { label: "Pendiente", cls: "bg-amber-100 text-amber-700" },
  failed: { label: "Fallido", cls: "bg-red-100 text-red-700" },
  canceled: { label: "Cancelado", cls: "bg-ink/10 text-ink/60" },
};

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [billingUser, setBillingUser] = useState<UserProfile | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [planUser, setPlanUser] = useState<UserProfile | null>(null);
  const [onlyTest, setOnlyTest] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [testName, setTestName] = useState("");
  const [testPassword, setTestPassword] = useState("");
  const [testPlanId, setTestPlanId] = useState("");
  const [testCharge, setTestCharge] = useState(false);
  const [testReason, setTestReason] = useState("");
  const [creatingTest, setCreatingTest] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testErr, setTestErr] = useState<string | null>(null);

  async function createTestUser() {
    if (!user) return;
    setTestMsg(null);
    setTestErr(null);
    setCreatingTest(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/test-users", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          email: testEmail,
          name: testName,
          password: testPassword,
          planId: testPlanId,
          charge: testCharge,
          reason: testReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo crear el usuario");
      setTestMsg(
        `Usuario de prueba creado: ${data.email} · plan ${data.planName}` +
          (data.orderId ? ` · pedido ${data.orderId.slice(0, 12)}…` : "")
      );
      setTestEmail("");
      setTestName("");
      setTestPassword("");
      setTestReason("");
      loadAll();
    } catch (err: any) {
      setTestErr(err.message);
    } finally {
      setCreatingTest(false);
    }
  }

  async function deleteTestUser(u: UserProfile) {
    if (!user) return;
    if (!confirm(`¿Eliminar el usuario de prueba ${u.email}? Sus invitaciones quedan intactas.`)) return;
    setSavingUid(u.uid);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/admin/test-users?uid=${encodeURIComponent(u.uid)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo eliminar");
      alert(data.message ?? "Usuario de prueba eliminado.");
      loadAll();
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setSavingUid(null);
    }
  }

  useEffect(() => {
    if (!user) return;
    loadAll();
  }, [user]);

  async function loadAll() {
    try {
      const [usersSnap, ordersSnap, plansSnap, invSnap] = await Promise.all([
        getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"))),
        getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc"))),
        getDocs(collection(db, "plans")),
        getDocs(collection(db, "invitations")),
      ]);
      setUsers(usersSnap.docs.map((d) => d.data() as UserProfile));
      setOrders(ordersSnap.docs.map((d) => d.data() as Order));
      setPlans(plansSnap.docs.map((d) => d.data() as Plan));
      setInvitations(invSnap.docs.map((d) => d.data() as Invitation));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function changeRole(u: UserProfile, role: "admin" | "cliente") {
    if (u.role === role) return;
    if (!confirm(`¿Cambiar rol de ${u.email} a "${role}"?`)) return;
    setSavingUid(u.uid);
    try {
      await updateDoc(doc(db, "users", u.uid), { role });
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, role } : x)));
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setSavingUid(null);
    }
  }

  async function saveBilling(uid: string, billing: UserProfile["billing"]) {
    setSavingUid(uid);
    try {
      await updateDoc(doc(db, "users", uid), { billing });
      setUsers((prev) => prev.map((x) => (x.uid === uid ? { ...x, billing } : x)));
      setBillingUser(null);
      alert("Datos fiscales guardados.");
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setSavingUid(null);
    }
  }

  const planMap = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);

  const filtered = useMemo(() => {
    const base = onlyTest ? users.filter((u) => u.testUser) : users;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.displayName || "").toLowerCase().includes(q) ||
        (u.billing?.rfc || "").toLowerCase().includes(q) ||
        (u.billing?.razonSocial || "").toLowerCase().includes(q)
    );
  }, [users, search, onlyTest]);

  if (loading) return <div className="text-center py-20 text-ink/60">Cargando usuarios…</div>;

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      <h1 className="section-title mb-6">Usuarios</h1>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <input
          className="input max-w-sm"
          placeholder="Buscar por email, nombre, RFC…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-ink/70">
          <input
            type="checkbox"
            checked={onlyTest}
            onChange={(e) => setOnlyTest(e.target.checked)}
          />
          Solo pruebas
        </label>
        <span className="text-sm text-ink/50">{filtered.length} usuarios</span>
      </div>

      <div className="card p-6 mb-6">
        <h2 className="font-serif text-lg text-ink mb-1">Crear usuario de prueba</h2>
        <p className="text-sm text-ink/50 mb-4">
          Crea la cuenta con plan asignado para simular compras y edición, sin pasar por el
          registro ni el checkout. Usa una contraseña temporal y elimina la cuenta al terminar.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            className="input"
            type="email"
            placeholder="Correo de prueba"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
          />
          <input
            className="input"
            placeholder="Nombre"
            value={testName}
            onChange={(e) => setTestName(e.target.value)}
          />
          <input
            className="input"
            type="password"
            placeholder="Contraseña temporal (mín. 6)"
            value={testPassword}
            onChange={(e) => setTestPassword(e.target.value)}
            autoComplete="new-password"
          />
          <select
            className="input"
            value={testPlanId}
            onChange={(e) => setTestPlanId(e.target.value)}
          >
            <option value="">— Elige un plan —</option>
            {plans.map((p) => {
              const ent = resolvePlanEntitlements(p.id, p);
              return (
                <option key={p.id} value={p.id}>
                  {p.name?.trim()} · {formatQuota(ent?.quota)}
                </option>
              );
            })}
          </select>
          <input
            className="input sm:col-span-2"
            placeholder="Motivo (obligatorio, queda en el log)"
            value={testReason}
            onChange={(e) => setTestReason(e.target.value)}
          />
        </div>
        <label className="flex items-start gap-2 mt-3">
          <input
            type="checkbox"
            checked={testCharge}
            disabled={!testPlanId}
            onChange={(e) => setTestCharge(e.target.checked)}
            className="mt-1"
          />
          <span className="text-sm text-ink/70">
            Registrar como cobro
            <span className="block text-xs text-ink/50">
              Crea un pedido manual pagado para que la venta aparezca en el panel. No es un cobro real.
            </span>
          </span>
        </label>
        {testErr && <p className="text-red-600 text-sm mt-3">{testErr}</p>}
        {testMsg && <p className="text-green-600 text-sm mt-3">{testMsg}</p>}
        <button
          onClick={createTestUser}
          disabled={creatingTest || !testEmail.trim() || testPassword.length < 6 || !testPlanId || !testReason.trim()}
          className="btn-primary px-4 py-2 text-sm mt-4 disabled:opacity-50"
        >
          {creatingTest ? "Creando…" : "Crear usuario de prueba"}
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink/60 border-b border-ink/10">
              <th className="py-3 px-4">Usuario</th>
              <th>Rol</th>
              <th>Datos fiscales</th>
              <th>Compras</th>
              <th>Gasto total</th>
              <th>Registro</th>
              <th className="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const uOrders = orders.filter((o) => o.uid === u.uid);
              const uInvoices = invitations.filter((i) => i.ownerUid === u.uid);
              const paid = uOrders.filter((o) => o.status === "paid");
              const totalSpent = paid.reduce((s, o) => s + (o.amount || 0), 0);
              const isExpanded = expandedUid === u.uid;
              const isOwner = isOwnerAdminEmail(u.email);
              return (
                <Fragment key={u.uid}>
                  <tr className="border-b border-ink/5 hover:bg-ink/5">
                    <td className="py-3 px-4">
                      <p className="font-medium text-ink">
                        {u.displayName || "Sin nombre"}{" "}
                        {u.testUser && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                            Prueba
                          </span>
                        )}
                      </p>
                      <a href={`mailto:${u.email}`} className="text-blue-600 hover:underline text-xs">
                        {u.email}
                      </a>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={cn(
                          "text-xs px-2 py-1 rounded-full",
                          u.role === "admin"
                            ? "bg-gold-100 text-gold-700"
                            : "bg-ink/10 text-ink/60"
                        )}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {u.billing?.rfc ? (
                        <span>
                          {u.billing.rfc}
                          {u.billing.razonSocial ? <> · {u.billing.razonSocial}</> : null}
                        </span>
                      ) : (
                        <span className="text-ink/40">Sin datos</span>
                      )}
                    </td>
                    <td className="py-3 px-4">{uOrders.length} ({paid.length} pagadas)</td>
                    <td className="py-3 px-4 font-medium">{formatPrice(totalSpent, "mxn")}</td>
                    <td className="py-3 px-4 text-ink/60">
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString("es-ES") : "—"}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => setExpandedUid(isExpanded ? null : u.uid)}
                        className="btn-outline text-sm px-3 py-1 mr-1"
                      >
                        {isExpanded ? "Ocultar" : "Compras"}
                      </button>
                      <button
                        onClick={() => setBillingUser(u)}
                        className="btn-outline text-sm px-3 py-1 mr-1"
                      >
                        Facturación
                      </button>
                      <button
                        onClick={() => setPlanUser(u)}
                        className="btn-outline text-sm px-3 py-1 mr-1"
                        title="Cambiar el plan de la cuenta"
                      >
                        Plan
                        {u.entitlements?.planName ? `: ${u.entitlements.planName}` : ""}
                      </button>
                      {!isOwner && (
                        <button
                          onClick={() => changeRole(u, u.role === "admin" ? "cliente" : "admin")}
                          disabled={savingUid === u.uid}
                          className={cn(
                            "btn-outline text-sm px-3 py-1 mr-1",
                            u.role === "admin"
                              ? "text-red-600 hover:bg-red-50"
                              : "text-green-600 hover:bg-green-50"
                          )}
                        >
                          {savingUid === u.uid
                            ? "…"
                            : u.role === "admin"
                            ? "Quitar admin"
                            : "Hacer admin"}
                        </button>
                      )}
                      {u.testUser && (
                        <button
                          onClick={() => deleteTestUser(u)}
                          disabled={savingUid === u.uid}
                          className="btn-outline text-sm px-3 py-1 text-red-600 hover:bg-red-50"
                          title="Eliminar usuario de prueba (las invitaciones quedan intactas)"
                        >
                          Eliminar prueba
                        </button>
                      )}
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr>
                      <td colSpan={7} className="py-3 px-4 bg-ink/5">
                        <UserOrders
                          uid={u.uid}
                          uOrders={uOrders}
                          invitations={uInvoices}
                          planMap={planMap}
                          onInvoice={(o) => setInvoiceOrder(o)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {billingUser && (
        <BillingModal
          user={billingUser}
          saving={savingUid === billingUser.uid}
          onClose={() => setBillingUser(null)}
          onSave={(b) => saveBilling(billingUser.uid, b)}
        />
      )}

      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          user={invoiceOrder.uid ? users.find((u) => u.uid === invoiceOrder.uid) : null}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {planUser && (
        <PlanModal
          user={planUser}
          plans={plans}
          saving={savingUid === planUser.uid}
          onClose={() => setPlanUser(null)}
          onSave={async (payload) => {
            const uidObjetivo = planUser!.uid;
            setSavingUid(uidObjetivo);
            try {
              const token = await user!.getIdToken();
              const res = await fetch("/api/admin/user-plan", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ uid: uidObjetivo, ...payload }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error ?? "Error al cambiar el plan");

              setPlanUser(null);
              alert(
                `Plan cambiado a ${data.planName}.\n` +
                  `Invitaciones actualizadas: ${data.invitacionesActualizadas}` +
                  (data.orderId ? `\nPedido creado: ${data.orderId.slice(0, 12)}…` : "")
              );
              // Se recarga en vez de parchear la fila a mano: los entitlements
              // tienen cupos, features y suscripción, y un merge parcial aquí
              // dejaría el objeto incompleto en el estado de la página.
              loadAll();
            } catch (err: any) {
              alert("Error: " + err.message);
            } finally {
              setSavingUid(null);
            }
          }}
        />
      )}
    </div>
  );
}

function UserOrders({
  uid,
  uOrders,
  invitations,
  planMap,
  onInvoice,
}: {
  uid: string;
  uOrders: Order[];
  invitations: Invitation[];
  planMap: Map<string, Plan>;
  onInvoice: (o: Order) => void;
}) {
  const uInviteIds = new Map(invitations.map((i: any) => [i.id, i]));
  if (uOrders.length === 0) {
    return <p className="text-sm text-ink/50 py-2">Este usuario no tiene compras.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-ink/60 border-b border-ink/10">
            <th className="py-2 px-3">Pedido</th>
            <th>Plan</th>
            <th>Invitación</th>
            <th>Monto</th>
            <th>Estado</th>
            <th>Fecha</th>
            <th className="text-right">Factura</th>
          </tr>
        </thead>
        <tbody>
          {uOrders.map((o) => {
            const st = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
            const plan = planMap.get(o.planId);
            const inv = o.invitationId ? uInviteIds.get(o.invitationId) : null;
            return (
              <tr key={o.id} className="border-b border-ink/5">
                <td className="py-2 px-3 font-mono text-ink/70">{o.id.slice(0, 12)}…</td>
                <td className="py-2 px-3">{plan?.name || o.planId}</td>
                <td className="py-2 px-3">{inv ? inv.title : o.invitationId ? o.invitationId.slice(0, 8) + "…" : "—"}</td>
                <td className="py-2 px-3">{formatPrice(o.amount || 0, (o.currency as any) || "mxn")}</td>
                <td className="py-2 px-3">
                  <span className={cn("text-xs px-2 py-0.5 rounded-full", st.cls)}>{st.label}</span>
                </td>
                <td className="py-2 px-3 text-ink/60">{new Date(o.createdAt).toLocaleString()}</td>
                <td className="py-2 px-3 text-right">
                  <button
                    onClick={() => onInvoice(o)}
                    className="text-gold-600 hover:underline"
                  >
                    Ver factura
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BillingModal({
  user,
  saving,
  onClose,
  onSave,
}: {
  user: UserProfile;
  saving: boolean;
  onClose: () => void;
  onSave: (billing: UserProfile["billing"]) => void;
}) {
  const [form, setForm] = useState<UserBilling>(user.billing || {});
  const set = (k: keyof UserBilling, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-serif text-xl text-ink mb-1">Datos de facturación</h2>
        <p className="text-sm text-ink/50 mb-4">{user.email}</p>
        <div className="space-y-3">
          <Field label="RFC" value={form.rfc || ""} onChange={(v) => set("rfc", v)} />
          <Field label="Razón social / Nombre" value={form.razonSocial || ""} onChange={(v) => set("razonSocial", v)} />
          <Field label="Email fiscal" value={form.emailFiscal || ""} onChange={(v) => set("emailFiscal", v)} />
          <Field label="Dirección" value={form.direccion || ""} onChange={(v) => set("direccion", v)} />
          <Field label="C.P." value={form.cp || ""} onChange={(v) => set("cp", v)} />
          <Field label="Teléfono" value={form.telefono || ""} onChange={(v) => set("telefono", v)} />
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="btn-outline px-4 py-2 text-sm">Cancelar</button>
          <button
            onClick={() => onSave(form)}
            disabled={saving}
            className="btn-primary px-4 py-2 text-sm"
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PlanModal({
  user,
  plans,
  saving,
  onClose,
  onSave,
}: {
  user: UserProfile;
  plans: Plan[];
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    planId: string | null;
    applyToInvitations: boolean;
    charge: boolean;
    reason: string;
  }) => void;
}) {
  const actual = user.entitlements?.planId ?? "";
  const [planId, setPlanId] = useState<string>(actual);
  const [applyToInvitations, setApplyToInvitations] = useState(true);
  const [charge, setCharge] = useState(false);
  const [reason, setReason] = useState("");

  const docDe = (id: string) => plans.find((p) => p.id === id) ?? null;
  const destino = docDe(planId);
  const sinPlan = planId === "";

  // Lo que se va a aplicar de verdad, no lo que dice la etiqueta del plan.
  // resolvePlanEntitlements es la misma funcion que usa la ruta del servidor, asi
  // que lo que se ve aqui es exactamente lo que se guarda.
  const entDestino = destino ? resolvePlanEntitlements(destino.id, destino) : null;
  const entActual = actual ? resolvePlanEntitlements(actual, docDe(actual)) : null;

  /**
   * Un plan sin campo `entitlement` y con id que no esta en PLAN_CATALOG (los ids
   * que crea Stripe) cae al fallback permisivo: ilimitadas y todas las features.
   * Sin avisar, Basic y Premium serian indistinguibles y las pruebas de alcance no
   * probarian nada, asi que se muestra como advertencia.
   */
  const fallbackPermisivo = Boolean(destino) && !destino!.entitlement && !entDestino?.planId.startsWith("plan_");

  const bajando =
    Boolean(actual) && Boolean(entDestino) && formatQuota(entActual?.quota as any) !== formatQuota(entDestino?.quota as any);

  const listo = reason.trim().length > 0 && (actual !== planId || applyToInvitations);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-serif text-xl text-ink mb-1">Cambiar plan</h2>
        <p className="text-sm text-ink/50 mb-4">{user.email}</p>

        <label className="block mb-4">
          <span className="text-xs text-ink/60">Plan de la cuenta</span>
          <select className="input mt-1" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">— Sin plan (gratuito) —</option>
            {plans.map((p) => {
              const ent = resolvePlanEntitlements(p.id, p);
              return (
                <option key={p.id} value={p.id}>
                  {p.name?.trim()} · {formatQuota(ent?.quota)}{" "}
                  {ent?.features.rsvp ? "· RSVP/Quiz/Música" : "· sin RSVP"}
                </option>
              );
            })}
          </select>
        </label>

        {destino && (
          <div className="text-xs text-ink/60 mb-4 space-y-1">
            <div>
              Precio de referencia: {formatPrice(destino.price ?? 0, (destino.currency as any) || "mxn")}
            </div>
            <div>Cupo que se aplicará: {formatQuota(entDestino?.quota)} invitaciones</div>
            <div className="flex flex-wrap gap-1.5">
              {(["rsvp", "quiz", "audio", "stats", "allTemplates"] as const).map((f) => (
                <span
                  key={f}
                  className={cn(
                    "px-1.5 py-0.5 rounded",
                    entDestino?.features[f]
                      ? "bg-green-100 text-green-700"
                      : "bg-ink/10 text-ink/40"
                  )}
                >
                  {f === "allTemplates" ? "todo el catálogo" : f === "audio" ? "música" : f}
                </span>
              ))}
            </div>
          </div>
        )}

        {fallbackPermisivo && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 mb-3">
            ⚠️ Este plan no tiene campo <code>entitlement</code> y su id no está en el catálogo, así que
            se le aplican <strong>todas las capacidades</strong> (cupo ilimitado, RSVP, quiz, música y
            todo el catálogo). Por eso ahora <strong>Básico y Premium se comportan igual</strong>. Para que
            las pruebas de alcance sirvan, define <code>entitlement</code> en{" "}
            <Link href="/admin/plans" className="underline">Admin › Planes</Link>.
          </div>
        )}

        <label className="flex items-start gap-2 mb-3">
          <input
            type="checkbox"
            checked={applyToInvitations}
            onChange={(e) => setApplyToInvitations(e.target.checked)}
            className="mt-1"
          />
          <span className="text-sm text-ink/70">
            Aplicar también a las invitaciones ya creadas
            <span className="block text-xs text-ink/50">
              Cada invitación guarda una copia de las features del plan. Sin esto, cambiar el plan de
              la cuenta no desbloquea nada en las invitaciones que ya existen.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-2 mb-3">
          <input
            type="checkbox"
            checked={charge}
            disabled={sinPlan}
            onChange={(e) => setCharge(e.target.checked)}
            className="mt-1"
          />
          <span className="text-sm text-ink/70">
            Registrar como cobro
            <span className="block text-xs text-ink/50">
              Crea un pedido pagado para que la venta aparezca en el panel de ventas y en el total
              gastado del usuario. Si es una prueba o una cortesía, déjalo apagado.
            </span>
          </span>
        </label>

        {bajando && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 mb-3">
            ⚠️ Estás bajando de plan. Las capacidades que no incluya el plan nuevo dejarán de
            mostrarse en las invitaciones (RSVP, quiz o música). Los datos ya recogidos —las
            confirmaciones y respuestas— <strong>no se borran</strong>.
          </div>
        )}

        <label className="block mb-4">
          <span className="text-xs text-ink/60">Motivo (obligatorio, queda en el log de auditoría)</span>
          <input
            className="input mt-1"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Prueba del plan Pro, cortesía, corrección de cobro…"
          />
        </label>

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="btn-outline px-4 py-2 text-sm">
            Cancelar
          </button>
          <button
            onClick={() => onSave({ planId: sinPlan ? null : planId, applyToInvitations, charge, reason })}
            disabled={saving || !listo}
            className="btn-primary px-4 py-2 text-sm disabled:opacity-50"
          >
            {saving ? "Aplicando…" : "Aplicar cambio"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-xs text-ink/60">{label}</span>
      <input className="input mt-1" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
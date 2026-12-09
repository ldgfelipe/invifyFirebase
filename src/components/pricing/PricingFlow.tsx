"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/lib/i18n/provider";
import type { Plan } from "@/lib/types";
import { cn } from "@/lib/cn";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { getPlanDisplayPrice, isPlanVisible } from "@/lib/pricing";
import type { PaymentProvider } from "@/lib/payments/types";

type CheckoutResult =
  | { type: "embedded"; provider: "stripe"; clientSecret: string; publishableKey?: string }
  | { type: "redirect"; provider: PaymentProvider; url: string };

const PROVIDERS: Array<{ id: PaymentProvider; label: string; desc: string }> = [
  { id: "stripe", label: "💳 Tarjeta (Stripe)", desc: "Visa, Mastercard, Amex" },
  { id: "paypal", label: "🅿️ PayPal", desc: "Cuenta PayPal" },
  { id: "mercadopago", label: "💚 Mercado Pago", desc: "Tarjetas, OXXO, SPEI" },
];

// Los planes viven en Firestore y alguno quedó con features en inglés.
// Se traducen las conocidas para que la página en español no mezcle idiomas.
const FEATURE_ES: Record<string, string> = {
  "1 active invitation": "1 invitación activa",
  "Custom /i/slug URL": "URL personalizada /i/tu-evento",
  "Support for 1 theme": "1 tema a elegir",
  "5 active invitations": "5 invitaciones activas",
  "Unlimited invitations": "Invitaciones ilimitadas",
  "Full theme catalog": "Todo el catálogo de temas",
  "Priority support": "Soporte prioritario",
};

function planFeatures(plan: Plan, locale: string): string[] {
  const base = (plan.features ?? []).map((f) =>
    locale === "es" ? FEATURE_ES[f] ?? f : f
  );
  // Lo que el plan realmente desbloquea según su entitlement explícito.
  // Premium incluía RSVP/quiz/música y estadísticas, pero su lista pública
  // no lo decía y parecía ofrecer menos que Pro.
  const ent = plan.entitlement?.features;
  if (ent?.rsvp && ent?.quiz && ent?.audio) {
    const label = locale === "en" ? "RSVP + Quiz + Music" : "RSVP + Quiz + Música";
    if (!base.some((f) => f.toLowerCase().includes("rsvp"))) base.push(label);
  }
  if (ent?.stats) {
    const label = locale === "en" ? "View statistics" : "Estadísticas de vistas";
    if (!base.some((f) => f.toLowerCase().includes("estad") || f.toLowerCase().includes("statistic"))) {
      base.push(label);
    }
  }
  return base;
}

function getStripePromise(publishableKey?: string) {
  const key = publishableKey || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  return key ? loadStripe(key) : null;
}

function EmbeddedCheckout({
  clientSecret,
  onSuccess,
  onError,
}: {
  clientSecret: string;
  onSuccess: (orderId?: string) => void;
  onError: (msg: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements || processing) return;

    setProcessing(true);
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/thanks?provider=stripe`,
      },
    });

    const error = result.error;
    const paymentIntent = (result as any).paymentIntent;

    if (error) {
      console.error("[Stripe] Error:", error);
      setProcessing(false);
      onError(error.message ?? "Error en el pago");
    } else if (paymentIntent?.status === "succeeded" || paymentIntent?.status === "requires_capture") {
      console.log("[Stripe] Pago exitoso:", paymentIntent.id);
      onSuccess(paymentIntent?.metadata?.orderId ?? undefined);
    } else {
      console.log("[Stripe] Estado:", paymentIntent?.status);
      setProcessing(false);
      onSuccess(paymentIntent?.metadata?.orderId ?? undefined);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      <button type="submit" disabled={!stripe || processing} className="btn-primary w-full py-3">
        {processing ? "Procesando…" : "Pagar"}
      </button>
    </form>
  );
}

export function PricingFlow({
  plans,
  templateId,
  paypalOrder,
  mpOrder,
}: {
  plans: Plan[];
  templateId?: string;
  paypalOrder?: string;
  mpOrder?: string;
}) {
  const { user } = useAuth();
  const { locale } = useLanguage();
  const router = useRouter();
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [step, setStep] = useState<"plan" | "pay">("plan");
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>("stripe");
  const [stripePromise, setStripePromise] = useState<ReturnType<typeof loadStripe> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showEmbedded, setShowEmbedded] = useState(false);
  const [isTestMode, setIsTestMode] = useState<boolean>(true);

  // Fuente autoritativa de modo test/live: Firestore via API, no localStorage
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/site/settings", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setIsTestMode(data.stripeTestMode !== false);
        }
      } catch {
        // mantiene default test (seguro) si falla
      }
      // Limpia localStorage obsoleto para evitar confusión
      try { localStorage.removeItem("stripeTestMode"); } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  const handleRedirectReturn = useCallback(() => {
    const paypal = paypalOrder;
    const mp = mpOrder;
    const provider = paypal ? "paypal" : mp ? "mercadopago" : null;
    if (provider && user) {
      setBusyPlan("__verify__");
      (async () => {
        try {
          const token = await user.getIdToken();
          const orderId = paypal ?? mp;
          const res = await fetch("/api/payments/verify", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ provider, orderId, mode: isTestMode ? "test" : "live" }),
          });
          const data = await res.json();
          if (data.success) {
            router.replace("/dashboard");
          } else if (data.error && !data.pending) {
            setError(data.error);
          } else {
            // pending: el webhook confirmará
            setTimeout(() => router.replace("/dashboard"), 1500);
          }
        } catch (err: any) {
          setError(err.message);
        } finally {
          setBusyPlan(null);
        }
      })();
    }
  }, [paypalOrder, mpOrder, user, router, isTestMode]);

  useEffect(() => {
    handleRedirectReturn();
  }, [handleRedirectReturn]);

  // La lista de planes se muestra siempre, con o sin sesión. Antes el componente
  // devolvía "Cargando…" mientras useAuth resuelvía y, si no había usuario,
  // redirigía a /login: la página de precios quedaba vacía en el HTML del
  // servidor (Google no veía ni un h1 ni los planes) y además obligaba a
  // registrarse para conocer los precios. El login se pide al elegir plan.

  const visiblePlans = plans.filter((p) => isPlanVisible(p, locale));

  const displayFor = (plan: Plan | null) =>
    plan ? getPlanDisplayPrice(plan, locale) : null;

  function getIntervalLabel(plan: Plan) {
    if (!plan.interval || plan.interval === "one_time") {
      return locale === "en" ? "one-time payment" : "pago único";
    }
    const label =
      plan.interval === "month"
        ? locale === "en" ? "month" : "mes"
        : plan.interval === "year"
          ? locale === "en" ? "year" : "año"
          : plan.interval === "week"
            ? locale === "en" ? "week" : "semana"
            : plan.interval;
    return locale === "en" ? `per ${label}` : `al ${label}`;
  }

  function selectPlan(plan: Plan) {
    const w = window as any;
    w.dataLayer?.push({
      event: "select_plan",
      planId: plan.id,
      planName: plan.name,
      templateId: templateId ?? null,
      value: (displayFor(plan)?.cents ?? 0) / 100,
      currency: (displayFor(plan)?.currency ?? "mxn").toUpperCase(),
    });
    // El pago exige sesión, pero pedirla aquí y no al entrar: cualquiera puede
    // ver los precios antes de decidir registrarse.
    if (!user) {
      const q = templateId ? `?redirect=/pricing&template=${templateId}` : "?redirect=/pricing";
      router.push(`/login${q}`);
      return;
    }
    setSelectedPlan(plan);
    setError(null);
    setStep("pay");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function choosePlan(plan: Plan) {
    setBusyPlan(plan.id);
    setError(null);
    try {
      const token = await user!.getIdToken();

      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: plan.id,
          provider: selectedProvider,
          templateId,
          locale,
          mode: isTestMode ? "test" : "live",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo iniciar el pago");

      const result: CheckoutResult = data.result;
      setSelectedPlan(plan);

      if (result.type === "redirect") {
        // Además, registrar la orden para verificación al regresar.
        window.location.href = result.url;
        return;
      }

      setStripePromise(getStripePromise(result.publishableKey));
      setClientSecret(result.clientSecret);
      setShowEmbedded(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyPlan(null);
    }
  }

  function handlePaymentSuccess(orderId?: string) {
    setShowEmbedded(false);
    setClientSecret(null);
    setSelectedPlan(null);
    const q = orderId ? `?provider=stripe&orderId=${orderId}` : "?provider=stripe";
    router.push(`/thanks${q}`);
  }

  if (showEmbedded && clientSecret && selectedPlan) {
    return (
      <div className="max-w-md mx-auto card p-8">
        <h2 className="font-serif text-xl text-center mb-6">Completar pago</h2>
        <p className="text-center text-sm text-ink/60 mb-4">
          {selectedPlan.name} · {displayFor(selectedPlan)?.label ?? selectedPlan.name}
        </p>
        <Elements stripe={stripePromise} options={{ clientSecret }}>
          <EmbeddedCheckout
            clientSecret={clientSecret}
            onSuccess={handlePaymentSuccess}
            onError={(msg) => { setError(msg); setShowEmbedded(false); setClientSecret(null); }}
          />
        </Elements>
        {error && <p className="text-center text-red-600 mt-4">{error}</p>}
        <button
          onClick={() => { setShowEmbedded(false); setClientSecret(null); }}
          className="btn-outline w-full mt-4"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-16">
      {/* Stepper */}
      <div className="flex items-center justify-center gap-3 mb-10 text-sm">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center font-medium",
              step === "pay" ? "bg-green-500 text-white" : "bg-gold-500 text-white"
            )}
          >
            {step === "pay" ? "✓" : "1"}
          </span>
          <span className={step === "plan" ? "text-ink font-medium" : "text-ink/50"}>Plan</span>
        </div>
        <span className="w-10 h-px bg-ink/15" />
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center font-medium",
              step === "pay" ? "bg-gold-500 text-white" : "bg-ink/10 text-ink/50"
            )}
          >
            2
          </span>
          <span className={step === "pay" ? "text-ink font-medium" : "text-ink/50"}>Método de pago</span>
        </div>
      </div>

      {step === "plan" ? (
        <>
          <h1 className="section-title text-center">Elige tu plan</h1>
          <p className="text-center text-ink/60 mb-10">
            {templateId
              ? locale === "en"
                ? "You already saw your preview. Choose a plan to activate and customize it."
                : "Ya viste tu vista previa. Elige un plan para activarla y personalizarla."
              : locale === "en"
                ? "Select a plan to get started."
                : "Selecciona un plan para empezar."}
          </p>

          {!templateId && (
            <p className="text-center text-sm text-ink/70 bg-gold-50 border border-gold-200 rounded-xl px-4 py-3 mb-8">
              {locale === "en"
                ? "No template chosen yet: you buy the plan now and pick your template later from your dashboard."
                : "Aún no elegiste plantilla: compras el plan ahora y eliges la plantilla después en tu panel."}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {visiblePlans.map((plan, i) => (
              <div
                key={plan.id}
                className={cn(
                  "card p-8 flex flex-col",
                  i === 1 && "ring-2 ring-gold-300 scale-[1.03]"
                )}
              >
                {i === 1 && (
                  <span className="self-start text-xs uppercase tracking-widest bg-gold-100 text-gold-500 px-3 py-1 rounded-full mb-3">
                    Popular
                  </span>
                )}
                <h2 className="font-serif text-2xl text-ink">
              {locale === "en" && plan.name_en ? plan.name_en : plan.name}
            </h2>
                <p className="text-3xl font-serif text-gold-500 my-4">
                  {displayFor(plan)?.label}{" "}
                  <span className="text-base text-ink/60">
                    {(displayFor(plan)?.currency ?? "mxn").toUpperCase()}
                  </span>
                  <span className="block text-sm text-ink/60 mt-1">
                    {getIntervalLabel(plan)}
                  </span>
                </p>
                <ul className="space-y-2 text-sm text-ink/70 flex-1">
                  {planFeatures(plan, locale).map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="text-gold-500">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => selectPlan(plan)}
                  className="btn-primary w-full mt-6"
                >
                  Seleccionar
                </button>
              </div>
            ))}
          </div>

          {visiblePlans.length === 0 && (
            <p className="text-center text-ink/50 py-10">
              {locale === "en" ? "No plans available." : "No hay planes disponibles."}
            </p>
          )}

          <p className="text-center text-xs text-ink/50 mt-8 leading-relaxed">
            {locale === "en" ? (
              <>
                Secure payment by card, PayPal or Mercado Pago. Prices in the
                currency shown on each plan. See our{" "}
                <Link href="/terminos" className="underline">terms</Link> and{" "}
                <Link href="/aviso-privacidad" className="underline">privacy notice</Link>.
              </>
            ) : (
              <>
                Pago seguro con tarjeta, PayPal o Mercado Pago. Precios en la
                moneda indicada en cada plan. Consulta los{" "}
                <Link href="/terminos" className="underline">términos</Link> y el{" "}
                <Link href="/aviso-privacidad" className="underline">aviso de privacidad</Link>.
              </>
            )}
          </p>

          {busyPlan === "__verify__" && (
            <p className="text-center text-ink/60 py-6" role="status" aria-live="polite">
              {locale === "en" ? "Verifying your payment…" : "Verificando tu pago…"}
            </p>
          )}
        </>
      ) : (
        <>
          <h1 className="section-title text-center">Elige tu método de pago</h1>
          <p className="text-center text-ink/60 mb-8">
            Plan seleccionado:{" "}
            <strong className="text-ink">{selectedPlan?.name}</strong>
            {selectedPlan && (
              <>
                · {displayFor(selectedPlan)?.label}</>
            )}
          </p>

          <div className="max-w-md mx-auto space-y-3">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProvider(p.id)}
                className={cn(
                  "w-full flex items-center gap-3 rounded-xl border p-4 text-left transition",
                  selectedProvider === p.id
                    ? "border-gold-300 bg-gold-50 ring-1 ring-gold-300"
                    : "border-ink/10 hover:border-ink/20"
                )}
              >
                <span
                  className={cn(
                    "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0",
                    selectedProvider === p.id ? "border-gold-500" : "border-ink/20"
                  )}
                >
                  {selectedProvider === p.id && <span className="w-2.5 h-2.5 rounded-full bg-gold-500" />}
                </span>
                <span className="flex-1">
                  <span className="block font-medium text-ink">{p.label}</span>
                  <span className="block text-xs text-ink/50">{p.desc}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="max-w-md mx-auto mt-8 space-y-3">
            <button
              onClick={() => selectedPlan && choosePlan(selectedPlan)}
              disabled={!!busyPlan}
              className={cn("btn-primary w-full py-3", busyPlan && "opacity-60")}
            >
              {busyPlan
                ? "Preparando…"
                : selectedPlan
                  ? `Pagar ${displayFor(selectedPlan)?.label ?? ""}`
                  : "Pagar"}
            </button>
            <button
              onClick={() => { setStep("plan"); setError(null); }}
              disabled={!!busyPlan}
              className="btn-outline w-full"
            >
              ← Volver a planes
            </button>
          </div>
        </>
      )}

      {error && <p className="text-center text-red-600 mt-6">{error}</p>}
    </div>
  );
}
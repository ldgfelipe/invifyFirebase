// ============================================================================
// DEMO BAR (cliente) - Barra flotante del demo de plantilla, ES/EN.
// En la vista previa generada con IA también captura el lead: correo para
// guardar el enlace de esta vista previa antes de pedir el pago.
// ============================================================================
"use client";

import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/provider";

export function DemoBar({
  templateId,
  templateName,
  isAiDemo = false,
}: {
  templateId: string;
  templateName: string;
  isAiDemo?: boolean;
}) {
  const { t, locale } = useLanguage();
  const isEn = locale === "en";
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"idle" | "enviando" | "ok" | "error">("idle");
  const [mensaje, setMensaje] = useState("");

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (estado === "enviando") return;
    setEstado("enviando");
    setMensaje("");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          source: "ai_preview",
          templateId,
          previewPath: `/templates/demo/${templateId}?ai=1`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo guardar");
      const w = window as any;
      w.dataLayer?.push({ event: "lead_captured", source: "ai_preview", templateId });
      setEstado("ok");
      setMensaje(
        data.emailed
          ? isEn
            ? "Saved. We emailed you this preview link."
            : "Guardada. Te enviamos el enlace a tu correo."
          : isEn
            ? "Saved with your email."
            : "Quedó guardada con tu correo."
      );
      setEmail("");
    } catch (err: any) {
      setEstado("error");
      setMensaje(
        err?.message ??
          (isEn ? "Could not save it. Try again." : "No se pudo guardar. Inténtalo de nuevo.")
      );
    }
  }

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,560px)]">
      <div className="card p-4 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-serif text-lg text-ink leading-tight truncate">
              {templateName}
            </p>
            <p className="text-xs text-ink/60">
              {isAiDemo
                ? isEn
                  ? "Free preview. Pay only if you love it."
                  : "Vista previa gratis. Pagas solo si te encanta."
                : t.catalog.preview}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Link href={`/pricing?template=${templateId}`} className="btn-primary text-sm">
              {isAiDemo
                ? isEn
                  ? "Activate it"
                  : "Activarla"
                : t.catalog.choose}
            </Link>
          </div>
        </div>

        {isAiDemo && (
          <form onSubmit={guardar} noValidate className="mt-3">
            <label htmlFor="preview-email" className="sr-only">
              {isEn ? "Your email" : "Tu correo electrónico"}
            </label>
            <div className="flex gap-2">
              <input
                id="preview-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isEn ? "Email to save this preview" : "Correo para guardar esta vista previa"}
                className="input flex-1 min-w-0 text-sm"
              />
              <button
                type="submit"
                disabled={estado === "enviando"}
                className="btn-outline text-sm px-4 whitespace-nowrap disabled:opacity-60"
              >
                {estado === "enviando"
                  ? isEn
                    ? "Saving…"
                    : "Guardando…"
                  : isEn
                    ? "Save"
                    : "Guardar"}
              </button>
            </div>
            {mensaje && (
              <p
                role="status"
                className={`text-xs mt-2 ${estado === "ok" ? "text-green-700" : "text-red-600"}`}
              >
                {mensaje}
              </p>
            )}
            <p className="text-[11px] text-ink/45 mt-2 leading-relaxed">
              {isEn ? (
                <>
                  We only use it to save your preview and send Invify news. See our{" "}
                  <Link href="/aviso-privacidad" className="underline">
                    privacy notice
                  </Link>
                  .
                </>
              ) : (
                <>
                  Solo lo usamos para guardar tu vista previa y enviarte novedades de
                  Invify. Consulta el{" "}
                  <Link href="/aviso-privacidad" className="underline">
                    aviso de privacidad
                  </Link>
                  .
                </>
              )}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

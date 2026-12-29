// ============================================================================
// AD BANNER - Bloque de anuncios A-Ads (unidad 2467648), pedido por Felipe.
// Va al final de todo el sitio, incluidas las invitaciones públicas (/i/[slug]),
// de forma no invasiva: estático al pie, sin flotantes ni popups, con carga
// diferida (lazy) y altura reservada para que no empuje el contenido (CLS).
// ============================================================================

export function AdBanner() {
  return (
    <aside aria-label="Publicidad" className="w-full bg-cream">
      <div className="mx-auto w-full max-w-3xl px-4 py-4">
        <p className="mb-1 text-center text-[10px] uppercase tracking-widest text-ink/35">
          Publicidad
        </p>
        {/* BEGIN AADS AD UNIT 2467648 */}
        <div
          id="frame"
          style={{ width: "100%", margin: "auto", position: "relative", zIndex: 99998 }}
        >
          <iframe
            data-aa="2467648"
            src="//acceptable.a-ads.com/2467648/?size=Adaptive"
            title="Publicidad"
            loading="lazy"
            style={{
              border: 0,
              padding: 0,
              width: "70%",
              height: "auto",
              minHeight: 90,
              overflow: "hidden",
              display: "block",
              margin: "auto",
            }}
          />
        </div>
        {/* END AADS AD UNIT 2467648 */}
      </div>
    </aside>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Términos y condiciones | Invify",
  description:
    "Términos y condiciones de Invify: planes, precios, vigencia, pagos y uso del servicio de invitaciones digitales.",
  alternates: { canonical: "/terminos" },
};

export default function TerminosPage() {
  const year = new Date().getFullYear();
  return (
    <div className="max-w-3xl mx-auto px-6 py-14">
      <h1 className="section-title">Términos y condiciones</h1>
      <p className="text-sm text-ink/50 mb-6">Última actualización: {year}</p>
      <div className="card p-6 prose prose-sm max-w-none text-ink/80 space-y-4">
        <p>
          Al usar <strong>Invify</strong> (invify.online) aceptas estos términos.
          Si tienes dudas, escríbenos a{" "}
          <a href="mailto:contacto@invify.online" className="text-gold-500 hover:underline">
            contacto@invify.online
          </a>
          .
        </p>

        <h3 className="font-serif text-lg text-ink">1. Servicio</h3>
        <p>
          Invify ofrece invitaciones digitales interactivas para compartir por
          enlace, WhatsApp, redes sociales o código QR. Puedes ver una vista
          previa de tu diseño antes de pagar; el pago activa la invitación para
          personalizarla y publicarla según el plan elegido.
        </p>

        <h3 className="font-serif text-lg text-ink">2. Planes, precios y vigencia</h3>
        <p>
          Cada plan muestra su precio, moneda y si es pago único o suscripción
          en la página de planes antes de pagar. Los planes de pago único
          activan el número de invitaciones indicado en el plan. La invitación
          publicada se mantiene activa hasta el día del evento y se despublica
          al día siguiente; después se conserva un periodo de gracia antes de
          su eliminación, salvo que la conserves desde tu panel. Los planes de
          suscripción se renuevan por el periodo contratado hasta su
          cancelación.
        </p>

        <h3 className="font-serif text-lg text-ink">3. Pagos</h3>
        <p>
          Los pagos se procesan con proveedores externos como Stripe, PayPal o
          Mercado Pago, según el método que elijas. Invify no almacena los
          datos completos de tu tarjeta. El acceso del plan se activa cuando el
          proveedor confirma el pago.
        </p>

        <h3 className="font-serif text-lg text-ink">4. Tu contenido</h3>
        <p>
          Eres responsable de los textos, fotos, música y datos que subas, y de
          tener derecho a usarlos. Podemos retirar contenido ilegal o que
          infrinja derechos de terceros.
        </p>

        <h3 className="font-serif text-lg text-ink">5. Datos de invitados</h3>
        <p>
          Las confirmaciones de asistencia y respuestas que recibas pertenecen
          a tu evento. Solo las usamos para prestar el servicio, conforme al{" "}
          <Link href="/aviso-privacidad" className="text-gold-500 hover:underline">
            aviso de privacidad
          </Link>
          .
        </p>

        <h3 className="font-serif text-lg text-ink">6. Cancelaciones y cargos</h3>
        <p>
          Puedes cancelar una suscripción para que no se renueve en el
          siguiente periodo. Si detectas un cargo que no reconoces o un error
          atribuible a Invify, escríbenos a contacto@invify.online con tu
          correo de compra para revisarlo.
        </p>

        <h3 className="font-serif text-lg text-ink">7. Disponibilidad</h3>
        <p>
          Procuramos mantener el servicio disponible, pero pueden existir
          interrupciones por mantenimiento o fallas de proveedores. Si una
          falla prolongada atribuible a Invify afecta tu evento, contáctanos
          para buscar una solución.
        </p>

        <h3 className="font-serif text-lg text-ink">8. Publicidad</h3>
        <p>
          El sitio puede mostrar al pie de sus páginas, incluidas las
          invitaciones públicas, anuncios de terceros identificados con la
          etiqueta &quot;Publicidad&quot;. Esos anuncios son responsabilidad de
          cada anunciante; mostrarlos no significa que Invify los respalde. Al
          hacer clic en un anuncio sales de Invify y aplican los términos y el
          aviso de privacidad del sitio de destino.
        </p>

        <h3 className="font-serif text-lg text-ink">9. Cambios</h3>
        <p>
          Podemos actualizar estos términos y publicaremos la versión vigente
          en esta misma URL.
        </p>

        <p className="pt-4">
          <Link href="/contacto" className="text-gold-500 hover:underline">
            ¿Dudas? Contáctanos
          </Link>
        </p>
      </div>
    </div>
  );
}

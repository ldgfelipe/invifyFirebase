// ============================================================================
// ENVÍO DE INVITADO (RSVP / quiz) - POST con salida siempre.
//
// Antes el fetch no tenía timeout ni toleraba una respuesta no-JSON: si la
// red o el servidor se quedaban colgados, el botón se quedaba en
// "Enviando..." para siempre, sin éxito ni error, y el invitado no sabía si
// su confirmación llegó. Ahora a los 15 s se aborta y se avisa, y un 404
// (invitación en borrador o despublicada) se explica en vez de mostrar el
// error genérico del servidor.
// ============================================================================

export async function postGuestForm(path: string, body: unknown): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (res.ok) return;
    if (res.status === 404) {
      throw new Error("Esta invitación aún no está publicada, así que todavía no recibe respuestas.");
    }
    throw new Error(data?.error ?? "No pudimos enviar tu respuesta. Inténtalo de nuevo.");
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("La conexión tardó demasiado. Revisa tu internet e inténtalo de nuevo.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

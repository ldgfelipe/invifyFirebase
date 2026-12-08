// ============================================================================
// FECHA DEL EVENTO - Parseo local de fechas guardadas por el editor.
//
// El editor guarda la fecha con un <input type="date">, o sea "2027-11-14"
// sin hora ni zona. `new Date("2027-11-14")` la interpreta como medianoche
// UTC, y en México (UTC-6) eso se muestra como el 13 de noviembre a las
// 18:00: la invitación anunciaba el día anterior al elegido.
//
// Las plantillas sí pueden traer hora ("2026-12-12T18:00:00", sin zona): esa
// hora es la del evento en hora local, así que también se parsea por
// componentes en vez de delegar a Date, que con sufijo Z la movería.
// ============================================================================

export interface EventDateParts {
  date: Date;
  /** true solo si el valor guardado traía una hora distinta de 00:00. */
  hasTime: boolean;
}

export function parseEventDate(raw: string | undefined | null): EventDateParts | null {
  if (!raw || !raw.trim()) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(raw.trim());
  if (!match) {
    const fallback = new Date(raw);
    if (Number.isNaN(fallback.getTime())) return null;
    return { date: fallback, hasTime: fallback.getHours() !== 0 || fallback.getMinutes() !== 0 };
  }
  const [, y, mo, d, hh, mm, ss] = match;
  const hour = hh ? Number(hh) : 0;
  const minute = mm ? Number(mm) : 0;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), hour, minute, ss ? Number(ss) : 0);
  if (Number.isNaN(date.getTime())) return null;
  return { date, hasTime: hour !== 0 || minute !== 0 };
}

// ============================================================================
// FECHAS DE DEMO DEL CATÁLOGO - Una plantilla demo nunca debe verse vencida.
//
// Las plantillas del catálogo traen una fecha de ejemplo fija (p. ej.
// "2026-11-14"). Cuando esa fecha pasa, la demo pública muestra la fecha en
// el pasado y la cuenta regresiva clavada en 00/00/00/00, justo en la página
// que debe vender. Actualizar las fechas a mano en Firestore solo pospone el
// problema un año.
//
// En vez de eso, al mostrar una demo DEL CATÁLOGO se rueda su fecha de
// ejemplo años completos hacia el futuro hasta que vuelva a estar por venir.
// Solo aplica a demos de plantilla: nunca a invitaciones reales de clientes
// ni a la vista previa IA (esa lleva la fecha que el cliente escribió).
// ============================================================================
import { parseEventDate } from "@/lib/eventDate";
import type { BuilderConfig, InvitationModule } from "@/lib/types";

export interface RolledDemo {
  config: BuilderConfig;
  /** Años sumados a la fecha de ejemplo (0 si ya estaba en el futuro). */
  yearShift: number;
  /** Año original de la fecha de ejemplo, si hubo corrimiento. */
  fromYear: number | null;
  /** Año resultante tras el corrimiento. */
  toYear: number | null;
}

/** Suma años a "YYYY-MM-DD[THH:MM[:SS]]" conservando el formato guardado. */
function shiftYear(raw: string, years: number): string {
  const match = /^(\d{4})(-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?)/.exec(raw.trim());
  if (!match) return raw;
  return `${Number(match[1]) + years}${match[2]}`;
}

/** Reemplaza el año viejo en textos de ejemplo ("Ana & Luis — 14.11.2026"). */
function shiftYearInText(text: string | undefined, from: number, to: number): string | undefined {
  if (!text) return text;
  return text.replace(new RegExp(`\\b${from}\\b`, "g"), String(to));
}

/**
 * Rueda la fecha de ejemplo de una demo de catálogo al futuro.
 * La fecha del evento se toma del módulo countdown (o del header si no hay
 * countdown). Si ya está en el futuro, devuelve la config intacta.
 */
export function rollDemoConfig(config: BuilderConfig, now: Date = new Date()): RolledDemo {
  const modules = config.modules ?? [];
  const countdown = modules.find((m) => m.type === "countdown");
  const header = modules.find((m) => m.type === "header");
  const rawEventDate =
    (countdown?.type === "countdown" ? countdown.targetDate : undefined) ??
    (header?.type === "header" ? header.date : undefined);
  const parsed = parseEventDate(rawEventDate);
  if (!parsed || parsed.date.getTime() > now.getTime()) {
    return { config, yearShift: 0, fromYear: null, toYear: null };
  }

  // Años completos hasta que la fecha vuelva a estar por venir. Sumar años
  // (y no meses) conserva el día y la temporada que el diseño sugiere.
  let yearShift = 1;
  const candidate = new Date(parsed.date);
  candidate.setFullYear(candidate.getFullYear() + yearShift);
  while (candidate.getTime() <= now.getTime()) {
    yearShift += 1;
    candidate.setFullYear(candidate.getFullYear() + 1);
  }
  const fromYear = parsed.date.getFullYear();
  const toYear = fromYear + yearShift;

  const rolledModules: InvitationModule[] = modules.map((m) => {
    if (m.type === "countdown") {
      return {
        ...m,
        targetDate: shiftYear(m.targetDate, yearShift),
        label: shiftYearInText(m.label, fromYear, toYear),
      };
    }
    if (m.type === "header") {
      return {
        ...m,
        date: m.date ? shiftYear(m.date, yearShift) : m.date,
        title: shiftYearInText(m.title, fromYear, toYear) ?? m.title,
        names: shiftYearInText(m.names, fromYear, toYear),
        subtitle: shiftYearInText(m.subtitle, fromYear, toYear),
      };
    }
    return m;
  });

  return {
    config: { ...config, modules: rolledModules },
    yearShift,
    fromYear,
    toYear,
  };
}

/** Ajusta el año en el nombre visible de la plantilla ("Tech Summit 2026"). */
export function rollDemoName(name: string, rolled: RolledDemo): string {
  if (!rolled.fromYear || !rolled.toYear) return name;
  return shiftYearInText(name, rolled.fromYear, rolled.toYear) ?? name;
}

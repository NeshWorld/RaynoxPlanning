// Règles d'affichage SIMPLIFIÉES, partagées par la simulation et par l'édition à l'écran.
// Ce ne sont pas les règles officielles (regles-metier.md) : elles iront dans packages/rules-ts,
// et c'est le backend Python qui fait foi à la sauvegarde.

import type { Alert } from '../api/types';
import { timeToMinutes } from './durations';

export interface TimedEntry {
  date: string;
  start: string;
  end: string;
  counted: boolean;
}

/** Repos quotidien entre deux jours consécutifs travaillés (simplifié : semaine seule). */
export function restAlerts(employeeId: string, entries: TimedEntry[], dates: string[], minRestMinutes: number): Alert[] {
  const alerts: Alert[] = [];
  const bounds = dates.map((date) => {
    const day = entries.filter((e) => e.date === date);
    if (day.length === 0) return null;
    return {
      first: Math.min(...day.map((e) => timeToMinutes(e.start))),
      last: Math.max(...day.map((e) => timeToMinutes(e.end))),
      firstStart: day.reduce((a, b) => (a.start <= b.start ? a : b)).start,
      lastEnd: day.reduce((a, b) => (a.end >= b.end ? a : b)).end,
    };
  });
  for (let i = 1; i < dates.length; i++) {
    const prev = bounds[i - 1];
    const next = bounds[i];
    if (!prev || !next) continue;
    const rest = next.first + 1440 - prev.last;
    if (rest < minRestMinutes) {
      alerts.push({
        code: 'DAILY_REST_SHORT', severity: 'WARNING', employeeId, date: dates[i]!,
        details: {
          restMinutes: rest, thresholdMinutes: minRestMinutes,
          fromShift: { workDate: dates[i - 1], end: prev.lastEnd },
          toShift: { workDate: dates[i], start: next.firstStart },
        },
      });
    }
  }
  return alerts;
}

/** Alerte d'écart au contrat de la semaine (aucune quand l'écart est nul). */
export function contractAlert(employeeId: string, weekStartDate: string, deltaMinutes: number, contractMinutes: number): Alert | null {
  if (deltaMinutes === 0) return null;
  return {
    code: deltaMinutes > 0 ? 'CONTRACT_OVER' : 'CONTRACT_UNDER', severity: deltaMinutes > 0 ? 'WARNING' : 'INFO',
    employeeId, date: weekStartDate, details: { deltaMinutes, contractMinutes },
  };
}

/** Shift ids grouped by work date: ONE alert per day, even with a split shift (two slots). */
export function shiftIdsByDay(shifts: { id: string; workDate: string }[]): Map<string, string[]> {
  const days = new Map<string, string[]>();
  for (const s of shifts) days.set(s.workDate, [...(days.get(s.workDate) ?? []), s.id]);
  return days;
}

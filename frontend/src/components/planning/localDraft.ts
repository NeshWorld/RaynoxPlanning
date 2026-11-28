// Modifications locales du brouillon (L08 §4) : elles s'affichent tout de suite, puis partent
// au serveur par lot avec « Sauvegarder » (contrats §3.4). Le serveur recalcule tout et fait foi.

import type { Alert, DraftSaveRequest, Shift, WeekView } from '../../api';
import { daysBetween } from '../../lib/dates';
import { shiftMinutes } from '../../lib/durations';
import type { TimeRange } from '../../lib/quickEntry';
import { contractAlert, restAlerts, shiftIdsByDay, type TimedEntry } from '../../lib/rules';

let tmpCount = 0;
/** Les créneaux pas encore sauvegardés ont un identifiant provisoire « tmp-… » (le `ref` du contrat). */
export const newTempId = () => `tmp-${++tmpCount}`;
const isTemporary = (id: string) => id.startsWith('tmp-');

export const dayKey = (employeeId: string, date: string) => `${employeeId}|${date}`;

export function makeShift(id: string, employeeId: string, workDate: string, range: TimeRange): Shift {
  return {
    id, employeeId, workDate, start: range.start, end: range.end, endsNextDay: false,
    workedMinutes: shiftMinutes(range.start, range.end, false), neutralized: false,
  };
}

/**
 * Remplace la journée d'un salarié par `ranges`. Les créneaux existants sont réutilisés dans
 * l'ordre (une modification plutôt qu'une suppression + création), le surplus est créé ou supprimé.
 */
export function replaceDay(shifts: Shift[], employeeId: string, date: string, ranges: TimeRange[]): Shift[] {
  const mine = shifts.filter((s) => s.employeeId === employeeId && s.workDate === date)
    .sort((a, b) => a.start.localeCompare(b.start));
  const others = shifts.filter((s) => !(s.employeeId === employeeId && s.workDate === date));
  const next = ranges.map((r, i) => makeShift(mine[i]?.id ?? newTempId(), employeeId, date, r));
  return [...others, ...next];
}

/**
 * Glisser-déposer (L08 §4) : déplace le créneau vers un autre jour ou un autre salarié (il garde
 * son identifiant : c'est une modification), ou en pose une copie (un nouveau créneau).
 */
export function moveShift(shifts: Shift[], shiftId: string, employeeId: string, date: string, copy: boolean): Shift[] {
  const shift = shifts.find((s) => s.id === shiftId);
  if (!shift || (!copy && shift.employeeId === employeeId && shift.workDate === date)) return shifts;
  const placed = makeShift(copy ? newTempId() : shift.id, employeeId, date, shift);
  return copy ? [...shifts, placed] : shifts.map((s) => (s.id === shiftId ? placed : s));
}

/** Ce qui a changé entre le brouillon du serveur et l'écran, au format du contrat §3.4.1. */
export function diffChanges(server: Shift[], local: Shift[]): DraftSaveRequest['changes'] {
  const before = new Map(server.map((s) => [s.id, s]));
  const localIds = new Set(local.map((s) => s.id));
  const input = (s: Shift) => ({ employeeId: s.employeeId, workDate: s.workDate, start: s.start, end: s.end, endsNextDay: s.endsNextDay });
  return {
    create: local.filter((s) => isTemporary(s.id)).map((s) => ({ ref: s.id, ...input(s) })),
    update: local
      .filter((s) => !isTemporary(s.id))
      .filter((s) => {
        const old = before.get(s.id);
        return old && (old.start !== s.start || old.end !== s.end || old.employeeId !== s.employeeId || old.workDate !== s.workDate);
      })
      .map((s) => ({ id: s.id, ...input(s) })),
    delete: server.filter((s) => !localIds.has(s.id)).map((s) => s.id),
  };
}

/** Journées touchées par des modifications non sauvegardées (« salarié|date »). */
export function unsavedDays(server: Shift[], local: Shift[]): Set<string> {
  const changes = diffChanges(server, local);
  // Un créneau déplacé touche deux journées : celle qu'il quitte et celle où il arrive.
  const left = server.filter((s) => changes.delete.includes(s.id) || changes.update.some((u) => u.id === s.id));
  return new Set([...changes.create, ...changes.update, ...left].map((s) => dayKey(s.employeeId, s.workDate)));
}

/** Alertes que l'écran sait recalculer seul (L08 §4 « Recalcul immédiat ») ; les autres attendent le serveur. */
const RECOMPUTED = new Set<Alert['code']>(['DAILY_REST_SHORT', 'CONTRACT_OVER', 'CONTRACT_UNDER', 'SHIFT_DURING_ABSENCE', 'HOLIDAY_WORKED']);

function localAlerts(week: WeekView, shifts: Shift[], employees: WeekView['employees']): Alert[] {
  const dates = week.week.days.map((d) => d.date);
  const holidays = new Map(week.week.days.filter((d) => d.holiday).map((d) => [d.date, d.holiday!.label]));
  const alerts = week.alerts.filter((a) => !RECOMPUTED.has(a.code));

  for (const e of employees) {
    const mine = shifts.filter((s) => s.employeeId === e.id);
    const entries: TimedEntry[] = [
      ...mine.map((s) => ({ date: s.workDate, start: s.start, end: s.end, counted: !s.neutralized })),
      ...week.externalShifts.filter((x) => x.employeeId === e.id).map((x) => ({ date: x.workDate, start: x.start, end: x.end, counted: true })),
    ];
    alerts.push(...restAlerts(e.id, entries, dates, week.settings.minDailyRestMinutes));
    shiftIdsByDay(mine.filter((s) => s.neutralized)).forEach((ids, date) =>
      alerts.push({ code: 'SHIFT_DURING_ABSENCE', severity: 'WARNING', employeeId: e.id, date, shiftIds: ids, details: {} }));
    shiftIdsByDay(mine.filter((s) => holidays.has(s.workDate))).forEach((ids, date) =>
      alerts.push({ code: 'HOLIDAY_WORKED', severity: 'INFO', employeeId: e.id, date, shiftIds: ids, details: { label: holidays.get(date) } }));
    if (e.membership === 'MEMBER' && e.weeklyContractMinutes !== undefined && e.totals.contractDeltaMinutes !== undefined) {
      const alert = contractAlert(e.id, dates[0]!, e.totals.contractDeltaMinutes, e.weeklyContractMinutes);
      if (alert) alerts.push(alert);
    }
  }

  // D-022 : une journée modifiée à l'écran, à moins de N jours, déclenche l'alerte tout de suite.
  const today = week.settings.today;
  const already = new Set(alerts.filter((a) => a.code === 'SHORT_NOTICE_CHANGE').map((a) => dayKey(a.employeeId, a.date)));
  for (const key of unsavedDays(week.shifts, shifts)) {
    const [employeeId, date] = key.split('|') as [string, string];
    const daysAhead = daysBetween(today, date);
    if (daysAhead >= week.settings.shortNoticeDays || already.has(key)) continue;
    alerts.push({
      code: 'SHORT_NOTICE_CHANGE', severity: 'WARNING', employeeId, date,
      details: { daysAhead, shortNoticeDays: week.settings.shortNoticeDays, change: 'MODIFIED' },
    });
  }
  return alerts;
}

/**
 * La vue semaine avec les créneaux de l'écran : heures du jour, pauses, totaux et alertes simples
 * recalculés tout de suite (règles simplifiées, comme la simulation). Le serveur recalcule tout
 * à la sauvegarde et fait foi.
 */
export function withLocalShifts(week: WeekView, local: Shift[]): WeekView {
  const absent = (employeeId: string, date: string) =>
    week.absences.some((a) => a.employeeId === employeeId && a.startDate <= date && date <= a.endDate);
  const shifts = local.map((s) => ({ ...s, neutralized: absent(s.employeeId, s.workDate) }));
  const breakFor = (minutes: number) => Math.floor(minutes / 60) * week.settings.breakMinutesPerHour;

  const employees = week.employees.map((e) => {
    const days = e.days.map((d) => {
      const worked = shifts
        .filter((s) => s.employeeId === e.id && s.workDate === d.date && !s.neutralized)
        .reduce((sum, s) => sum + s.workedMinutes, 0);
      return { ...d, workedMinutes: worked, breakMinutes: breakFor(worked) };
    });
    const sum = (list: typeof days, field: 'workedMinutes' | 'breakMinutes') => list.reduce((t, d) => t + d[field], 0);
    const workedDiff = sum(days, 'workedMinutes') - sum(e.days, 'workedMinutes');
    const breakDiff = sum(days, 'breakMinutes') - sum(e.days, 'breakMinutes');
    const totals = { ...e.totals, workedMinutesThisDepartment: sum(days, 'workedMinutes'), breakMinutes: e.totals.breakMinutes + breakDiff };
    // Champs absents (droits, D-015) : on ne les fait pas apparaître.
    if (totals.workedMinutes !== undefined) totals.workedMinutes += workedDiff;
    if (totals.contractDeltaMinutes !== undefined) totals.contractDeltaMinutes += workedDiff;
    return { ...e, days, totals };
  });

  return {
    ...week,
    shifts,
    employees,
    alerts: localAlerts(week, shifts, employees),
    departmentTotals: {
      ...week.departmentTotals,
      workedMinutesInDepartment: shifts.filter((s) => !s.neutralized).reduce((t, s) => t + s.workedMinutes, 0),
    },
  };
}

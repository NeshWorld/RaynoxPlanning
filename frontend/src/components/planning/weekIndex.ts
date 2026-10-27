import type { Absence, Alert, DepartmentAccess, ExternalShift, Shift, WeekView } from '../../api';

const key = (employeeId: string, date: string) => `${employeeId}|${date}`;

function group<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = keyOf(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}

/** Index « salarié × jour » de la réponse de la vue semaine, pour un rendu sans recherche répétée. */
export function indexWeek(week: WeekView, departments: DepartmentAccess[]) {
  const shifts = group(week.shifts, (s) => key(s.employeeId, s.workDate));
  const external = group(week.externalShifts, (s) => key(s.employeeId, s.workDate));
  const alerts = group(week.alerts, (a) => key(a.employeeId, a.date));
  const alertsByEmployee = group(week.alerts, (a) => a.employeeId);
  const changed = new Set((week.planning.unpublishedChanges?.changedDays ?? []).map((c) => key(c.employeeId, c.date)));
  const departmentById = new Map(departments.map((d) => [d.id, d]));
  const employeeName = new Map(week.employees.map((e) => [e.id, e.displayName]));

  const absenceOn = (employeeId: string, date: string): Absence | undefined =>
    week.absences.find((a) => a.employeeId === employeeId && a.startDate <= date && date <= a.endDate);

  const byStart = (a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start);

  return {
    shiftsOn: (employeeId: string, date: string): Shift[] => (shifts.get(key(employeeId, date)) ?? []).sort(byStart),
    externalOn: (employeeId: string, date: string): ExternalShift[] => (external.get(key(employeeId, date)) ?? []).sort(byStart),
    alertsOn: (employeeId: string, date: string): Alert[] => alerts.get(key(employeeId, date)) ?? [],
    alertsOf: (employeeId: string): Alert[] => alertsByEmployee.get(employeeId) ?? [],
    isChanged: (employeeId: string, date: string) => changed.has(key(employeeId, date)),
    absenceOn,
    department: (id: string) => departmentById.get(id),
    nameOf: (employeeId: string) => employeeName.get(employeeId) ?? 'Salarié',
    notesOn: (date: string) => week.notes.filter((n) => n.date === date),
  };
}

export type WeekIndex = ReturnType<typeof indexWeek>;

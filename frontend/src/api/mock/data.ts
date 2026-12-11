// DONNÉES FICTIVES de la simulation. Aucune personne réelle (D-021).
// Les horaires sont des « modèles » hebdomadaires, rejoués pour chaque semaine.

import type { AbsenceKind, GlobalRole, Level } from '../types';

export interface MockDepartment {
  id: string;
  name: string;
  paletteColor: string;
  sortOrder: number;
}

export interface MockEmployee {
  id: string;
  firstName: string;
  lastName: string;
  homeDepartmentId: string;
  weeklyContractMinutes: number;
}

export interface MockUser {
  id: string;
  username: string;
  displayName: string;
  globalRole: GlobalRole;
  employeeId: string | null;
  levels: Record<string, Level>; // rayon -> niveau (D-015)
}

/** [début, fin] pour un jour ; un jour peut avoir plusieurs créneaux (journée coupée). */
type DayTemplate = [string, string][];
/** Lundi … dimanche */
type WeekTemplate = [DayTemplate, DayTemplate, DayTemplate, DayTemplate, DayTemplate, DayTemplate, DayTemplate];

export const departments: MockDepartment[] = [
  { id: 'd-cai', name: 'Caisses', paletteColor: 'blue', sortOrder: 1 },
  { id: 'd-fl', name: 'Fruits et légumes', paletteColor: 'green', sortOrder: 2 },
  { id: 'd-bou', name: 'Boucherie', paletteColor: 'plum', sortOrder: 3 },
];

export const employees: MockEmployee[] = [
  { id: 'e-noe', firstName: 'Noé', lastName: 'Garnier', homeDepartmentId: 'd-cai', weeklyContractMinutes: 2100 },
  { id: 'e-theo', firstName: 'Théo', lastName: 'Bellanger', homeDepartmentId: 'd-cai', weeklyContractMinutes: 1440 },
  { id: 'e-ines', firstName: 'Inès', lastName: 'Valadier', homeDepartmentId: 'd-cai', weeklyContractMinutes: 2100 },
  { id: 'e-yas', firstName: 'Yasmine', lastName: 'Corbière', homeDepartmentId: 'd-cai', weeklyContractMinutes: 1800 },
  { id: 'e-sarah', firstName: 'Sarah', lastName: 'Lemonnier', homeDepartmentId: 'd-cai', weeklyContractMinutes: 1680 },
  { id: 'e-karim', firstName: 'Karim', lastName: 'Lebrec', homeDepartmentId: 'd-fl', weeklyContractMinutes: 2100 },
  { id: 'e-lina', firstName: 'Lina', lastName: 'Roussel', homeDepartmentId: 'd-fl', weeklyContractMinutes: 1440 },
  { id: 'e-hugo', firstName: 'Hugo', lastName: 'Perrin', homeDepartmentId: 'd-bou', weeklyContractMinutes: 2100 },
  { id: 'e-manon', firstName: 'Manon', lastName: 'Diallo', homeDepartmentId: 'd-bou', weeklyContractMinutes: 1200 },
];

/** Comptes de test de la simulation : n'importe quel mot de passe non vide est accepté. */
export const users: MockUser[] = [
  {
    id: 'u-admin', username: 'admin', displayName: 'Propriétaire', globalRole: 'SUPER_ADMIN',
    employeeId: null, levels: {},
  },
  {
    id: 'u-camille', username: 'c.rolland', displayName: 'Camille Rolland', globalRole: 'STANDARD',
    employeeId: null, levels: { 'd-cai': 'EDIT', 'd-fl': 'READ' },
  },
  {
    id: 'u-theo', username: 't.bellanger', displayName: 'Théo Bellanger', globalRole: 'STANDARD',
    employeeId: 'e-theo', levels: { 'd-cai': 'READ' },
  },
];

const off: DayTemplate = [];
const d = (...slots: string[]): DayTemplate => slots.map((s) => s.split('-') as [string, string]);

/** Modèle par rayon, puis par salarié (un renfort apparaît dans le modèle du rayon qui l'accueille). */
export const templates: Record<string, Record<string, WeekTemplate>> = {
  'd-cai': {
    'e-noe': [d('13:00-20:00'), off, d('13:00-20:00'), d('13:00-20:00'), d('14:00-21:00'), d('13:00-20:00'), off],
    'e-theo': [off, d('09:00-12:00', '16:00-20:00'), off, d('09:00-12:00', '16:00-20:00'), off, d('12:00-18:00'), d('08:30-12:30')],
    'e-ines': [d('08:00-15:00'), d('08:00-15:00'), d('08:00-15:00'), d('08:00-15:00'), d('08:00-15:00'), off, off],
    'e-yas': [d('10:00-17:00'), off, d('10:00-17:00'), d('10:00-14:00'), d('10:00-17:00'), d('15:00-17:00'), off],
    'e-sarah': [d('06:00-13:00'), off, d('06:00-13:00'), off, d('06:00-13:00'), d('06:00-13:00'), off],
  },
  'd-fl': {
    'e-karim': [d('06:00-13:00'), d('06:00-13:00'), d('06:00-13:00'), d('06:00-13:00'), d('06:00-13:00'), off, off],
    'e-lina': [off, off, d('13:00-19:00'), d('13:00-19:00'), off, d('08:00-14:00'), d('08:00-14:00')],
    'e-yas': [off, off, off, d('07:00-10:00'), off, off, off],
  },
  'd-bou': {
    'e-hugo': [off, d('07:00-14:00'), d('07:00-14:00'), d('07:00-14:00'), d('07:00-14:00'), d('07:00-14:00'), off],
    'e-manon': [off, off, off, d('14:00-19:00'), d('14:00-19:00'), d('09:00-14:00'), d('09:00-14:00')],
  },
};

/**
 * Modifications du BROUILLON par rapport au modèle (donc non publiées), par rayon et semaine.
 * Clé : « salarié|date » ; valeur : créneaux du jour dans le brouillon.
 */
export const draftOverrides: Record<string, Record<string, Record<string, DayTemplate>>> = {
  'd-cai': {
    '2026-W44': {
      'e-noe|2026-10-31': d('06:00-13:00'), // repos de 9 h après vendredi 21:00
      'e-yas|2026-10-28': d('10:00-18:00'), // +1 h au-dessus du contrat
    },
  },
};

/** Dernière semaine publiée par rayon (les semaines suivantes ne sont pas publiées). */
export const lastPublishedWeek: Record<string, string> = {
  'd-cai': '2026-W44',
  'd-fl': '2026-W44',
  'd-bou': '2026-W44',
};
/** Dernière semaine qui a un brouillon sauvegardé (au-delà : NEVER_SAVED). */
export const lastSavedWeek: Record<string, string> = {
  'd-cai': '2026-W45',
  'd-fl': '2026-W45',
  'd-bou': '2026-W44',
};

export const absences: { id: string; employeeId: string; kind: AbsenceKind; startDate: string; endDate: string }[] = [
  { id: 'a-1', employeeId: 'e-ines', kind: 'LEAVE', startDate: '2026-10-26', endDate: '2026-10-31' },
  { id: 'a-2', employeeId: 'e-karim', kind: 'ABSENT', startDate: '2026-10-27', endDate: '2026-10-27' },
  { id: 'a-3', employeeId: 'e-theo', kind: 'ABSENT', startDate: '2026-11-03', endDate: '2026-11-04' },
];

export const notes: { id: string; date: string; departmentId: string | null; body: string }[] = [
  { id: 'n-1', date: '2026-10-29', departmentId: 'd-cai', body: 'Livraison exceptionnelle à 6 h' },
  { id: 'n-2', date: '2026-10-31', departmentId: null, body: 'Inventaire après la fermeture' },
];

export const holidays: Record<string, string> = {
  '2026-11-01': 'Toussaint',
  '2026-11-11': 'Armistice',
  '2026-12-25': 'Noël',
};

export const SETTINGS = {
  timeZone: 'Europe/Paris',
  breakMinutesPerHour: 3,
  breakRule: 'PER_DAY_FLOOR' as const,
  minDailyRestMinutes: 660,
  snapMinutes: 15,
  contractToleranceMinutes: 0,
  shortNoticeDays: 7,
  rulesVersion: 1,
};

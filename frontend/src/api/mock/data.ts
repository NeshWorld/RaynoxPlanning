// DONNÉES FICTIVES de la simulation. Aucune personne réelle (D-021).
// Les horaires sont des « modèles » hebdomadaires, rejoués pour chaque semaine.

import type { AbsenceKind, DepartmentIconName, GlobalRole, Level } from '../types';
import { addDays, daysBetween, isoWeekOf, shiftIsoWeek, todayInParis, weekStart } from '../../lib/dates';
import { exerciceAbsences, exerciceEmployees, exerciceNotes } from './data-exercice';

// Les exemples ont été écrits pour la semaine 2026-W44. Ils sont DÉCALÉS pour tomber toujours
// sur la semaine en cours : pas besoin de remonter le calendrier pour voir les données.
const WRITTEN_FOR = '2026-W44';
/** La semaine en cours : c'est elle qui porte les exemples (brouillon modifié, publication…). */
export const BASE_WEEK = isoWeekOf(todayInParis());
const offsetDays = daysBetween(weekStart(WRITTEN_FOR), weekStart(BASE_WEEK));
/** Une date des exemples d'origine, ramenée dans la semaine en cours (ou ses voisines). */
const at = (writtenDate: string) => addDays(writtenDate, offsetDays);
/** La semaine en cours (0), la suivante (1)… */
const week = (n: number) => shiftIsoWeek(BASE_WEEK, n);

/** Build « exercice » (VITE_EQUIPE=exercice) : autre équipe, planning vide (data-exercice.ts). */
const EXERCICE = import.meta.env.VITE_EQUIPE === 'exercice';
/** Build « surcharge » (VITE_SCENARIO=surcharge) : erreurs métier volontaires dans les brouillons. */
const SURCHARGE = import.meta.env.VITE_SCENARIO === 'surcharge';
/** Jour i (0 = lundi) de la semaine n (0 = semaine en cours). */
const dayOf = (n: number, i: number) => addDays(weekStart(week(n)), i);

export interface MockDepartment {
  id: string;
  name: string;
  paletteColor: string;
  icon: DepartmentIconName;
  sortOrder: number;
}

export interface MockEmployee {
  id: string;
  firstName: string;
  lastName: string;
  homeDepartmentId: string;
  weeklyContractMinutes: number;
  /** Simulated administration: false once deactivated (absent = active). */
  isActive?: boolean;
  contractValidFrom?: string;
  contractValidTo?: string;
}

export interface MockUser {
  id: string;
  username: string;
  displayName: string;
  globalRole: GlobalRole;
  employeeId: string | null;
  levels: Record<string, Level>; // rayon -> niveau (D-015)
  /** Droit « gérer les permanences » : UNE seule personne en plus du propriétaire (L11 F-8). */
  manageOnCall?: true;
  // Simulated administration (absent = the default value).
  isActive?: boolean;
  mfaEnrolled?: boolean;
  mustChangePassword?: boolean;
  lastLogin?: string;
  // Simulation only, in memory: the real server stores an Argon2 hash, never the text.
  temporaryPassword?: string;
  temporaryPasswordExpiresAt?: number;
  password?: string;
}

/** [début, fin] pour un jour ; un jour peut avoir plusieurs créneaux (journée coupée). */
type DayTemplate = [string, string][];
/** Lundi … dimanche */
type WeekTemplate = [DayTemplate, DayTemplate, DayTemplate, DayTemplate, DayTemplate, DayTemplate, DayTemplate];

export const departments: MockDepartment[] = [
  { id: 'd-cai', name: 'Caisses', paletteColor: 'blue', icon: 'coins', sortOrder: 1 },
  { id: 'd-fl', name: 'Fruits et légumes', paletteColor: 'green', icon: 'banana', sortOrder: 2 },
  { id: 'd-bou', name: 'Boucherie', paletteColor: 'plum', icon: 'cow', sortOrder: 3 },
  { id: 'd-cou', name: 'Coupe (charcuterie, fromage)', paletteColor: 'olive', icon: 'cheese', sortOrder: 4 },
  // Rayon ajouté le 2026-11-11. Icône définitive à choisir sur Flaticon : en attendant, un cercle vide.
  { id: 'd-fra', name: 'Frais', paletteColor: 'sky', icon: 'fresh', sortOrder: 5 },
  { id: 'd-poi', name: 'Poissonnerie', paletteColor: 'teal', icon: 'shrimp', sortOrder: 6 },
  { id: 'd-bla', name: 'Boulangerie', paletteColor: 'brown', icon: 'croissant', sortOrder: 7 },
  { id: 'd-epi', name: 'Épicerie / sec', paletteColor: 'violet', icon: 'coffee', sortOrder: 8 },
  { id: 'd-liq', name: 'Liquides', paletteColor: 'indigo', icon: 'bottle', sortOrder: 9 },
  { id: 'd-baz', name: 'Bazar', paletteColor: 'rose', icon: 'book', sortOrder: 10 },
  { id: 'd-dph', name: 'DPH (hygiène)', paletteColor: 'slate', icon: 'soap', sortOrder: 11 },
];

const demoEmployees: MockEmployee[] = [
  { id: 'e-noe', firstName: 'Noé', lastName: 'Garnier', homeDepartmentId: 'd-cai', weeklyContractMinutes: 2100 },
  { id: 'e-theo', firstName: 'Théo', lastName: 'Bellanger', homeDepartmentId: 'd-cai', weeklyContractMinutes: 1440 },
  { id: 'e-ines', firstName: 'Inès', lastName: 'Valadier', homeDepartmentId: 'd-cai', weeklyContractMinutes: 2100 },
  { id: 'e-yas', firstName: 'Yasmine', lastName: 'Corbière', homeDepartmentId: 'd-cai', weeklyContractMinutes: 1800 },
  { id: 'e-sarah', firstName: 'Sarah', lastName: 'Lemonnier', homeDepartmentId: 'd-cai', weeklyContractMinutes: 1680 },
  { id: 'e-karim', firstName: 'Karim', lastName: 'Lebrec', homeDepartmentId: 'd-fl', weeklyContractMinutes: 2100 },
  { id: 'e-lina', firstName: 'Lina', lastName: 'Roussel', homeDepartmentId: 'd-fl', weeklyContractMinutes: 1440 },
  { id: 'e-hugo', firstName: 'Hugo', lastName: 'Perrin', homeDepartmentId: 'd-bou', weeklyContractMinutes: 2100 },
  { id: 'e-manon', firstName: 'Manon', lastName: 'Diallo', homeDepartmentId: 'd-bou', weeklyContractMinutes: 1200 },
  { id: 'e-louis', firstName: 'Louis', lastName: 'Fabre', homeDepartmentId: 'd-cou', weeklyContractMinutes: 2100 },
  { id: 'e-amel', firstName: 'Amel', lastName: 'Haddad', homeDepartmentId: 'd-cou', weeklyContractMinutes: 1440 },
  { id: 'e-gael', firstName: 'Gaël', lastName: 'Robin', homeDepartmentId: 'd-fra', weeklyContractMinutes: 2100 },
  { id: 'e-ana', firstName: 'Ana', lastName: 'Lopes', homeDepartmentId: 'd-fra', weeklyContractMinutes: 1440 },
  { id: 'e-yann', firstName: 'Yann', lastName: 'Le Goff', homeDepartmentId: 'd-poi', weeklyContractMinutes: 2100 },
  { id: 'e-chloe', firstName: 'Chloé', lastName: 'Marchand', homeDepartmentId: 'd-poi', weeklyContractMinutes: 1440 },
  { id: 'e-paul', firstName: 'Paul', lastName: 'Besnard', homeDepartmentId: 'd-bla', weeklyContractMinutes: 2100 },
  { id: 'e-lea', firstName: 'Léa', lastName: 'Vasseur', homeDepartmentId: 'd-bla', weeklyContractMinutes: 1440 },
  { id: 'e-mehdi', firstName: 'Mehdi', lastName: 'Benali', homeDepartmentId: 'd-epi', weeklyContractMinutes: 2100 },
  { id: 'e-julie', firstName: 'Julie', lastName: 'Carré', homeDepartmentId: 'd-epi', weeklyContractMinutes: 1440 },
  { id: 'e-tom', firstName: 'Tom', lastName: 'Lefebvre', homeDepartmentId: 'd-liq', weeklyContractMinutes: 2100 },
  { id: 'e-nora', firstName: 'Nora', lastName: 'Aubert', homeDepartmentId: 'd-liq', weeklyContractMinutes: 1440 },
  { id: 'e-adam', firstName: 'Adam', lastName: 'Gauthier', homeDepartmentId: 'd-baz', weeklyContractMinutes: 2100 },
  { id: 'e-emma', firstName: 'Emma', lastName: 'Royer', homeDepartmentId: 'd-baz', weeklyContractMinutes: 1440 },
  { id: 'e-sami', firstName: 'Sami', lastName: 'Mercier', homeDepartmentId: 'd-dph', weeklyContractMinutes: 2100 },
  { id: 'e-zoe', firstName: 'Zoé', lastName: 'Henry', homeDepartmentId: 'd-dph', weeklyContractMinutes: 1440 },
];
export const employees: MockEmployee[] = EXERCICE ? exerciceEmployees : demoEmployees;

/** Comptes de test de la simulation : n'importe quel mot de passe non vide est accepté. */
export const users: MockUser[] = [
  {
    id: 'u-admin', username: 'admin', displayName: 'Propriétaire', globalRole: 'SUPER_ADMIN',
    employeeId: null, levels: {},
  },
  {
    id: 'u-camille', username: 'c.rolland', displayName: 'Camille Rolland', globalRole: 'STANDARD',
    employeeId: null, levels: { 'd-cai': 'EDIT', 'd-fl': 'READ' }, manageOnCall: true,
  },
  {
    id: 'u-hugo', username: 'h.perrin', displayName: 'Hugo Perrin', globalRole: 'STANDARD',
    employeeId: EXERCICE ? null : 'e-hugo', levels: { 'd-bou': 'EDIT' },
  },
  {
    id: 'u-paul', username: 'p.besnard', displayName: 'Paul Besnard', globalRole: 'STANDARD',
    employeeId: EXERCICE ? null : 'e-paul', levels: { 'd-bla': 'EDIT' },
  },
  {
    id: 'u-theo', username: 't.bellanger', displayName: 'Théo Bellanger', globalRole: 'STANDARD',
    employeeId: EXERCICE ? null : 'e-theo', levels: { 'd-cai': 'READ' },
  },
];

const off: DayTemplate = [];
const d = (...slots: string[]): DayTemplate => slots.map((s) => s.split('-') as [string, string]);

/** Modèle par rayon, puis par salarié (un renfort apparaît dans le modèle du rayon qui l'accueille). */
export const templates: Record<string, Record<string, WeekTemplate>> = EXERCICE ? {} : {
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
  // Rayons ajoutés pour faire apparaître toutes les icônes : un temps plein (35 h) et un temps partiel (24 h).
  ...Object.fromEntries(([
    ['d-cou', 'e-louis', 'e-amel', '08:00-15:00', '14:00-20:00'],
    ['d-fra', 'e-gael', 'e-ana', '06:00-13:00', '13:00-19:00'],
    ['d-poi', 'e-yann', 'e-chloe', '06:30-13:30', '13:00-19:00'],
    ['d-bla', 'e-paul', 'e-lea', '05:00-12:00', '07:00-13:00'],
    ['d-epi', 'e-mehdi', 'e-julie', '06:00-13:00', '14:00-20:00'],
    ['d-liq', 'e-tom', 'e-nora', '07:00-14:00', '13:00-19:00'],
    ['d-baz', 'e-adam', 'e-emma', '09:00-16:00', '14:00-20:00'],
    ['d-dph', 'e-sami', 'e-zoe', '07:00-14:00', '13:00-19:00'],
  ] as const).map(([dept, full, part, fullDay, partDay]): [string, Record<string, WeekTemplate>] => [dept, {
    [full]: [d(fullDay), d(fullDay), off, d(fullDay), d(fullDay), d(fullDay), off],
    [part]: [off, off, d(partDay), d(partDay), off, d(partDay), d(partDay)],
  }])),
};

/**
 * Modifications du BROUILLON par rapport au modèle (donc non publiées), par rayon et semaine.
 * Clé : « salarié|date » ; valeur : créneaux du jour dans le brouillon.
 */
export const draftOverrides: Record<string, Record<string, Record<string, DayTemplate>>> = EXERCICE ? {} : {
  'd-cai': {
    [week(0)]: {
      [`e-noe|${at('2026-10-31')}`]: d('06:00-13:00'), // samedi : repos de 9 h après vendredi 21:00
      [`e-yas|${at('2026-10-28')}`]: d('10:00-18:00'), // mercredi : +1 h au-dessus du contrat
    },
    ...(SURCHARGE ? surchargeOverrides() : {}),
  },
};

/** Scénario « surcharge » : une faute de planning MÉTIER de chaque sorte, sur les semaines à venir. */
function surchargeOverrides(): Record<string, Record<string, DayTemplate>> {
  return {
    [week(1)]: {
      [`e-noe|${dayOf(1, 5)}`]: d('06:00-13:00'),            // samedi 6 h après vendredi 21 h : repos trop court
      [`e-theo|${dayOf(1, 0)}`]: d('08:00-20:00'),           // lundi 12 h d'affilée : contrat dépassé
      [`e-theo|${dayOf(1, 2)}`]: d('08:00-20:00'),
      [`e-yas|${dayOf(1, 3)}`]: d('08:00-14:00'),            // chevauche son renfort Fruits et légumes (7 h-10 h)
      [`e-sarah|${dayOf(1, 0)}`]: off,                       // deux jours retirés : sous le contrat
      [`e-sarah|${dayOf(1, 2)}`]: off,
    },
    [week(2)]: {
      [`e-noe|${dayOf(2, 1)}`]: d('05:00-12:00'),            // mardi 5 h après lundi 20 h : repos trop court
      [`e-yas|${dayOf(2, 5)}`]: d('06:00-22:00'),            // samedi 16 h dans la journée
      [`e-theo|${dayOf(2, 3)}`]: d('09:00-12:00', '11:00-20:00'), // deux créneaux qui se chevauchent
    },
    [week(3)]: {
      [`e-ines|${dayOf(3, 5)}`]: d('08:00-15:00'),           // travaille le samedi aussi : 6 jours d'affilée
      [`e-ines|${dayOf(3, 6)}`]: d('08:00-15:00'),           // et le dimanche : 7 jours sans repos
      [`e-sarah|${dayOf(3, 4)}`]: d('06:00-21:00'),          // vendredi 15 h
    },
    [week(4)]: Object.fromEntries(['e-noe', 'e-theo', 'e-ines', 'e-yas', 'e-sarah'].flatMap((id) =>
      [0, 1, 2, 3, 4].map((i) => [`${id}|${dayOf(4, i)}`, d('07:00-19:00')]))), // toute l'équipe à 60 h
  };
}

/** La plus tardive de deux semaines « YYYY-Www » (elles se comparent comme des chaînes). */
const later = (a: string, b: string) => (a > b ? a : b);
const ALL_DEPARTMENTS = ['d-cai', 'd-fl', 'd-bou', 'd-cou', 'd-fra', 'd-poi', 'd-bla', 'd-epi', 'd-liq', 'd-baz', 'd-dph'];

/**
 * Dernière semaine publiée par rayon : toute l'année 2026 est publiée (démo en ligne, 2026-11-14),
 * et au moins la semaine en cours si on consulte la démo plus tard.
 */
export const lastPublishedWeek: Record<string, string> = EXERCICE ? {} : Object.fromEntries(
  ALL_DEPARTMENTS.map((id) => [id, later(week(0), '2026-W53')]),
);
/** Dernière semaine qui a un brouillon sauvegardé (au-delà : NEVER_SAVED). La Boucherie n'a rien préparé ensuite. */
export const lastSavedWeek: Record<string, string> = EXERCICE ? {} : Object.fromEntries(
  ALL_DEPARTMENTS.map((id) => [id, id === 'd-bou' ? later(week(0), '2026-W53') : later(week(1), '2027-W01')]),
);

/**
 * Temps partiels dont la semaine « tourne » d'un jour les semaines impaires :
 * le planning ne se répète pas à l'identique d'une semaine sur l'autre.
 */
export const rotatingEmployees = new Set(['e-lina', 'e-amel', 'e-ana', 'e-chloe', 'e-lea', 'e-julie', 'e-nora', 'e-emma', 'e-zoe']);

export const absences: { id: string; employeeId: string; kind: AbsenceKind; startDate: string; endDate: string }[] = EXERCICE ? exerciceAbsences : [
  { id: 'a-1', employeeId: 'e-ines', kind: 'LEAVE', startDate: at('2026-10-26'), endDate: at('2026-10-31') },
  { id: 'a-2', employeeId: 'e-karim', kind: 'ABSENT', startDate: at('2026-10-27'), endDate: at('2026-10-27') },
  { id: 'a-3', employeeId: 'e-theo', kind: 'ABSENT', startDate: at('2026-11-03'), endDate: at('2026-11-04') },
  // Deux responsables, pour la colonne « Responsables absents » des permanences (L11 F-8).
  { id: 'a-4', employeeId: 'e-hugo', kind: 'LEAVE', startDate: at('2026-10-28'), endDate: at('2026-11-06') },
  { id: 'a-5', employeeId: 'e-paul', kind: 'ABSENT', startDate: at('2026-10-30'), endDate: at('2026-10-30') },
  // Décembre 2026 : vraies dates du calendrier (congés de fin d'année), non décalées.
  { id: 'a-6', employeeId: 'e-noe', kind: 'LEAVE', startDate: '2026-12-21', endDate: '2026-12-27' },
  { id: 'a-7', employeeId: 'e-karim', kind: 'LEAVE', startDate: '2026-12-28', endDate: '2027-01-03' },
  { id: 'a-8', employeeId: 'e-louis', kind: 'LEAVE', startDate: '2026-12-07', endDate: '2026-12-12' },
  { id: 'a-9', employeeId: 'e-lina', kind: 'ABSENT', startDate: '2026-12-09', endDate: '2026-12-09' },
  // Scénario « surcharge » : absences imprévues sur des jours planifiés (créneau neutralisé + alerte).
  ...(SURCHARGE ? [
    { id: 'a-s1', employeeId: 'e-ines', kind: 'ABSENT' as AbsenceKind, startDate: dayOf(2, 1), endDate: dayOf(2, 2) },
    { id: 'a-s2', employeeId: 'e-yas', kind: 'ABSENT' as AbsenceKind, startDate: dayOf(1, 0), endDate: dayOf(1, 0) },
  ] : []),
];

export const notes: { id: string; date: string; departmentId: string | null; body: string }[] = EXERCICE ? exerciceNotes : [
  { id: 'n-1', date: at('2026-10-29'), departmentId: 'd-cai', body: 'Livraison exceptionnelle à 6 h' },
  { id: 'n-2', date: at('2026-10-31'), departmentId: null, body: 'Inventaire après la fermeture' },
  { id: 'n-3', date: '2026-12-24', departmentId: null, body: 'Veille de Noël : fermeture à 19 h' },
  { id: 'n-4', date: '2026-12-31', departmentId: null, body: 'Saint-Sylvestre : fermeture à 18 h' },
  { id: 'n-5', date: '2026-12-19', departmentId: 'd-cou', body: 'Plateaux de fromages : commandes à préparer' },
];

// Les jours fériés, eux, sont de vraies dates du calendrier : ils ne sont pas décalés.

export const holidays: Record<string, string> = {
  '2026-11-01': 'Toussaint',
  '2026-11-11': 'Armistice',
  '2026-12-25': 'Noël',
  '2027-01-01': 'Jour de l’an',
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

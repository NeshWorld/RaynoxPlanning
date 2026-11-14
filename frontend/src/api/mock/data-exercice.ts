// DONNÉES FICTIVES — exercice « je suis le directeur » (2026-11-14). Aucune personne réelle (D-021).
// Activé seulement au build avec VITE_EQUIPE=exercice : planning VIDE, équipe ci-dessous à placer
// sur la semaine prochaine. Consignes complètes : docs/exercices/semaine-directeur.md.

import type { AbsenceKind } from '../types';
import { addDays, isoWeekOf, todayInParis, weekStart } from '../../lib/dates';
import type { MockEmployee } from './data';

/** Lundi de la semaine prochaine, recalculé à chaque ouverture. */
const nextMonday = addDays(weekStart(isoWeekOf(todayInParis())), 7);
/** 0 = lundi prochain … 6 = dimanche prochain. */
const day = (n: number) => addDays(nextMonday, n);

const h = (hours: number) => hours * 60;

export const exerciceEmployees: MockEmployee[] = [
  // Caisses (5)
  { id: 'x-margaux', firstName: 'Margaux', lastName: 'Delorme', homeDepartmentId: 'd-cai', weeklyContractMinutes: h(35) },
  { id: 'x-bilal', firstName: 'Bilal', lastName: 'Saïdi', homeDepartmentId: 'd-cai', weeklyContractMinutes: h(30) },
  { id: 'x-fatou', firstName: 'Fatou', lastName: 'Ndiaye', homeDepartmentId: 'd-cai', weeklyContractMinutes: h(28) },
  { id: 'x-camille', firstName: 'Camille', lastName: 'Tessier', homeDepartmentId: 'd-cai', weeklyContractMinutes: h(24) },
  { id: 'x-lucas', firstName: 'Lucas', lastName: 'Morvan', homeDepartmentId: 'd-cai', weeklyContractMinutes: h(12) },
  // Fruits et légumes (2)
  { id: 'x-antoine', firstName: 'Antoine', lastName: 'Rivière', homeDepartmentId: 'd-fl', weeklyContractMinutes: h(35) },
  { id: 'x-jade', firstName: 'Jade', lastName: 'Moreau', homeDepartmentId: 'd-fl', weeklyContractMinutes: h(24) },
  // Boucherie (2)
  { id: 'x-damien', firstName: 'Damien', lastName: 'Courtois', homeDepartmentId: 'd-bou', weeklyContractMinutes: h(35) },
  { id: 'x-elodie', firstName: 'Élodie', lastName: 'Faure', homeDepartmentId: 'd-bou', weeklyContractMinutes: h(30) },
  // Coupe (2)
  { id: 'x-remi', firstName: 'Rémi', lastName: 'Chauvet', homeDepartmentId: 'd-cou', weeklyContractMinutes: h(35) },
  { id: 'x-sofia', firstName: 'Sofia', lastName: 'Martins', homeDepartmentId: 'd-cou', weeklyContractMinutes: h(20) },
  // Frais (2)
  { id: 'x-kevin', firstName: 'Kevin', lastName: 'Lambert', homeDepartmentId: 'd-fra', weeklyContractMinutes: h(35) },
  { id: 'x-aurelie', firstName: 'Aurélie', lastName: 'Pons', homeDepartmentId: 'd-fra', weeklyContractMinutes: h(24) },
  // Poissonnerie (1)
  { id: 'x-erwan', firstName: 'Erwan', lastName: 'Kerjean', homeDepartmentId: 'd-poi', weeklyContractMinutes: h(35) },
  // Boulangerie (2)
  { id: 'x-mathis', firstName: 'Mathis', lastName: 'Poulain', homeDepartmentId: 'd-bla', weeklyContractMinutes: h(35) },
  { id: 'x-clara', firstName: 'Clara', lastName: 'Benoît', homeDepartmentId: 'd-bla', weeklyContractMinutes: h(24) },
  // Épicerie / sec (3)
  { id: 'x-nathalie', firstName: 'Nathalie', lastName: 'Girard', homeDepartmentId: 'd-epi', weeklyContractMinutes: h(35) },
  { id: 'x-youssef', firstName: 'Youssef', lastName: 'Amrani', homeDepartmentId: 'd-epi', weeklyContractMinutes: h(30) },
  { id: 'x-laura', firstName: 'Laura', lastName: 'Petit', homeDepartmentId: 'd-epi', weeklyContractMinutes: h(10) },
  // Liquides (1)
  { id: 'x-bastien', firstName: 'Bastien', lastName: 'Leroy', homeDepartmentId: 'd-liq', weeklyContractMinutes: h(35) },
  // Bazar (1)
  { id: 'x-oceane', firstName: 'Océane', lastName: 'Dumas', homeDepartmentId: 'd-baz', weeklyContractMinutes: h(28) },
  // DPH (2)
  { id: 'x-victor', firstName: 'Victor', lastName: 'Hamel', homeDepartmentId: 'd-dph', weeklyContractMinutes: h(35) },
  { id: 'x-salome', firstName: 'Salomé', lastName: 'Brun', homeDepartmentId: 'd-dph', weeklyContractMinutes: h(24) },
];

/** Congés déjà posés pour la semaine prochaine. */
export const exerciceAbsences: { id: string; employeeId: string; kind: AbsenceKind; startDate: string; endDate: string }[] = [
  { id: 'xa-1', employeeId: 'x-elodie', kind: 'LEAVE', startDate: day(0), endDate: day(2) },
  { id: 'xa-2', employeeId: 'x-bastien', kind: 'LEAVE', startDate: day(0), endDate: day(6) },
];

/** Notes du magasin pour la semaine prochaine. */
export const exerciceNotes: { id: string; date: string; departmentId: string | null; body: string }[] = [
  { id: 'xn-1', date: day(1), departmentId: 'd-liq', body: 'Grosse livraison de boissons à 6 h' },
  { id: 'xn-2', date: day(5), departmentId: 'd-cou', body: 'Dégustation de fromages 10 h – 13 h' },
];

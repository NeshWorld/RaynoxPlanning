// Le serveur envoie un CODE et des chiffres ; c'est l'interface qui rédige le texte
// (contrats §3.3.3, L08 §6) : toujours un chiffre et une référence, jamais un code brut.

import type { Alert } from '../api';
import { formatDayLong, formatDayShort } from './dates';
import { formatDuration } from './durations';

const num = (v: unknown) => (typeof v === 'number' ? v : 0);

/** Libellé court, dans la cellule : « Repos 9 h », « Court terme · dans 4 j ». */
export function alertShort(alert: Alert): string {
  const d = alert.details;
  switch (alert.code) {
    case 'DAILY_REST_SHORT':
      return `Repos ${formatDuration(num(d.restMinutes))}`;
    case 'CONTRACT_OVER':
    case 'CONTRACT_UNDER':
      return `${num(d.deltaMinutes) > 0 ? '+' : ''}${formatDuration(num(d.deltaMinutes))}`;
    case 'ABSENCE_IN_WEEK':
      return 'Congés / absence cette semaine';
    case 'SHIFT_DURING_ABSENCE':
      return 'Créneau pendant une absence';
    case 'HOLIDAY_WORKED':
      return 'Férié travaillé';
    case 'SHORT_NOTICE_CHANGE': {
      const days = num(d.daysAhead);
      return days < 0 ? 'Jour passé' : `Court terme · dans ${days} j`;
    }
    case 'SHIFT_OVERLAP_OTHER_DEPARTMENT':
      return `Chevauchement ${formatDuration(num(d.overlapMinutes))}`;
    case 'EMPLOYEE_INACTIVE_SHIFT':
      return 'Salarié désactivé';
    case 'HOLIDAY_IN_WEEK':
      return 'Férié dans la semaine';
  }
}

/** Texte complet (barre récapitulative, infobulle, lecteur d'écran). */
export function alertLong(alert: Alert, employeeName: string): string {
  const d = alert.details;
  switch (alert.code) {
    case 'DAILY_REST_SHORT': {
      const from = d.fromShift as { workDate: string; end: string } | undefined;
      const to = d.toShift as { workDate: string; start: string } | undefined;
      return `${employeeName} : ${formatDuration(num(d.restMinutes))} de repos entre ${from ? `${formatDayShort(from.workDate)} ${from.end}` : '?'} et ${to ? `${formatDayShort(to.workDate)} ${to.start}` : '?'} (référence ${formatDuration(num(d.thresholdMinutes))}).`;
    }
    case 'CONTRACT_OVER':
      return `${employeeName} : ${formatDuration(num(d.deltaMinutes))} au-dessus du contrat.`;
    case 'CONTRACT_UNDER':
      return `${employeeName} : ${formatDuration(-num(d.deltaMinutes))} en dessous du contrat.`;
    case 'SHORT_NOTICE_CHANGE': {
      const days = num(d.daysAhead);
      return days < 0
        ? `Modification d’un jour passé : ${formatDayLong(alert.date)}.`
        : `Modification à moins de ${num(d.shortNoticeDays)} jours : ${formatDayLong(alert.date)} (dans ${days} jour${days > 1 ? 's' : ''}). Pensez à prévenir ${employeeName}.`;
    }
    default:
      return `${employeeName} : ${alertShort(alert)} (${formatDayShort(alert.date)}).`;
  }
}

/**
 * Détail affiché quand on clique sur une alerte : pourquoi elle apparaît, et quoi faire.
 * Toujours rappeler qu'elle n'empêche rien (D-022 : avertir, jamais bloquer).
 */
export function alertExplain(alert: Alert): { why: string; todo: string } {
  const d = alert.details;
  switch (alert.code) {
    case 'DAILY_REST_SHORT':
      return {
        why: `Il faut au moins ${formatDuration(num(d.thresholdMinutes))} de repos d’affilée entre la fin d’une journée et le début de la suivante. Ici, il n’y en a que ${formatDuration(num(d.restMinutes))}.`,
        todo: 'Finir plus tôt la veille, ou commencer plus tard ce jour-là.',
      };
    case 'SHORT_NOTICE_CHANGE':
      return num(d.daysAhead) < 0
        ? {
            why: 'Ce jour est déjà passé : la modification change ce qui a réellement été prévu.',
            todo: 'À faire seulement pour corriger le planning après coup (heures réellement faites).',
          }
        : {
            why: `Ce jour arrive dans moins de ${num(d.shortNoticeDays)} jours : le salarié risque de ne pas être prévenu à temps.`,
            todo: 'Prévenir la personne directement, en plus de la publication.',
          };
    case 'SHIFT_DURING_ABSENCE':
      return {
        why: 'Le salarié est déclaré absent ou en congés ce jour-là : le créneau reste affiché mais n’est pas compté.',
        todo: 'Supprimer le créneau, ou corriger l’absence si elle est fausse.',
      };
    case 'HOLIDAY_WORKED':
      return {
        why: 'Ce jour est férié.',
        todo: 'Vérifier que le travail ce jour-là est bien prévu (règles du magasin).',
      };
    case 'SHIFT_OVERLAP_OTHER_DEPARTMENT':
      return {
        why: 'Le salarié est aussi planifié dans un autre rayon à la même heure.',
        todo: 'Se mettre d’accord avec le responsable de l’autre rayon.',
      };
    default:
      return { why: alertShort(alert), todo: 'À vérifier.' };
  }
}

/** Les alertes « de cellule » (un jour précis), par opposition à celles de la ligne salarié. */
export const isCellAlert = (a: Alert) =>
  !['CONTRACT_OVER', 'CONTRACT_UNDER', 'ABSENCE_IN_WEEK', 'HOLIDAY_IN_WEEK', 'EMPLOYEE_INACTIVE_SHIFT'].includes(a.code);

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

/** Les alertes « de cellule » (un jour précis), par opposition à celles de la ligne salarié. */
export const isCellAlert = (a: Alert) =>
  !['CONTRACT_OVER', 'CONTRACT_UNDER', 'ABSENCE_IN_WEEK', 'HOLIDAY_IN_WEEK', 'EMPLOYEE_INACTIVE_SHIFT'].includes(a.code);

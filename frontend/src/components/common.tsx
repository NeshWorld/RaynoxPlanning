import type { ReactNode } from 'react';
import { ApiError, ServerGaveUpError, type DepartmentRef, type WeekView } from '../api';
import { formatDuration, formatDurationSpoken } from '../lib/durations';
import { formatTimestamp } from '../lib/dates';

/** Durée affichée « 7 h 30 », lue « 7 heures 30 minutes » (L08 §13). */
export function Duration({ minutes }: { minutes: number }) {
  return (
    <>
      <span aria-hidden="true">{formatDuration(minutes)}</span>
      <span className="sr-only">{formatDurationSpoken(minutes)}</span>
    </>
  );
}

/** Pastille de couleur + NOM du rayon : jamais la couleur seule (L08 §7). */
export function DepartmentTag({ department, label }: { department: DepartmentRef; label?: string }) {
  return (
    <span className={`dept-tag palette-${department.paletteColor}`}>
      <span className="dot" aria-hidden="true" />
      {label ?? department.name}
    </span>
  );
}

/** Indicateur d'état du planning (L08 §5.1). */
export function PlanningStatus({ week }: { week: WeekView }) {
  const { state, lastPublication, unpublishedChanges } = week.planning;
  const published = lastPublication && formatTimestamp(lastPublication.publishedAt);
  switch (state) {
    case 'NEVER_SAVED':
      return <span className="status status-draft">Aucun créneau</span>;
    case 'DRAFT_ONLY':
      return (
        <span className="status-group">
          <span className="status status-draft">Brouillon</span>
          <span className="muted small">non visible des salariés</span>
        </span>
      );
    case 'PUBLISHED':
      return (
        <span className="status-group">
          <span className="status status-published">✓ Publié</span>
          {published && <span className="muted small">le {published} par {lastPublication.publishedBy.displayName}</span>}
        </span>
      );
    case 'PUBLISHED_WITH_CHANGES':
      return (
        <span className="status-group">
          <span className="status status-published">✓ Publié</span>
          <span className="status status-changes">
            {unpublishedChanges?.changedShiftCount ?? ''} modification{(unpublishedChanges?.changedShiftCount ?? 0) > 1 ? 's' : ''} non publiée{(unpublishedChanges?.changedShiftCount ?? 0) > 1 ? 's' : ''}
          </span>
          {published && <span className="muted small">L’équipe voit encore la version du {published}</span>}
        </span>
      );
    case 'NOT_PUBLISHED':
      return <span className="status status-draft">Pas encore publié</span>;
  }
}

/** Messages d'erreur sans trace technique (L08 §12). */
export function ErrorState({ error, onRetry, children }: { error: unknown; onRetry?: () => void; children?: ReactNode }) {
  let message = 'Impossible de charger les données. Vérifiez votre connexion.';
  if (error instanceof ServerGaveUpError) message = 'Le serveur ne répond pas.';
  else if (error instanceof ApiError) {
    if (error.code === 'FORBIDDEN_DEPARTMENT') message = 'Vous n’avez pas accès au planning de ce rayon.';
    else if (error.code === 'FORBIDDEN') message = 'Cette vue est réservée aux personnes qui ont l’Édition sur ce rayon.';
    else if (error.status === 404) message = 'Cette semaine ou ce rayon n’existe pas.';
    else if (error.status === 422) message = 'Adresse invalide (semaine inconnue).';
    else message = error.message;
  }
  return (
    <div className="empty-state" role="alert">
      <p>{message}</p>
      {error instanceof ApiError && error.requestId && <p className="small muted">Code d’incident : {error.requestId}</p>}
      <div className="row">
        {onRetry && !(error instanceof ApiError && error.status < 500) && (
          <button className="btn" onClick={onRetry}>Réessayer</button>
        )}
        {children}
      </div>
    </div>
  );
}

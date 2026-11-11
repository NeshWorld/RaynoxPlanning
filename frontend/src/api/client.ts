import type {
  DraftSaveRequest, DraftSaveResponse, Me, MySchedule, OnCallMonth, OnCallSlot, WeekMode, WeekView,
} from './types';

/**
 * Tout ce que l'interface peut demander au serveur. Les écrans ne connaissent QUE cette
 * interface : la simulation (mock/) et, plus tard, la vraie API (http.ts) l'implémentent.
 *
 * Écritures : seule la sauvegarde du brouillon existe pour l'instant. La publication et les
 * absences s'ajouteront ensuite, elles aussi avec leur clé d'idempotence (contrats §4.3).
 */
export interface ApiClient {
  /** GET /api/v1/health : réveille Render, ne touche pas la base. */
  health(): Promise<void>;
  /** GET /api/v1/health/db : réveille Neon (SELECT 1). */
  healthDb(): Promise<void>;
  /** GET /api/v1/me : 401 (ApiError UNAUTHENTICATED) si personne n'est connecté. */
  me(): Promise<Me>;
  /** allauth POST /auth/login. Jamais réessayée automatiquement. */
  login(username: string, password: string): Promise<void>;
  /** allauth DELETE /auth/session */
  logout(): Promise<void>;
  /** GET /api/v1/departments/{id}/weeks/{isoWeek}?mode= */
  getWeek(departmentId: string, isoWeek: string, mode?: WeekMode): Promise<WeekView>;
  /** GET /api/v1/me/schedule?week= */
  getMySchedule(isoWeek: string): Promise<MySchedule>;
  /**
   * POST /api/v1/departments/{id}/weeks/{isoWeek}/draft/save (contrats §3.4).
   * `idempotencyKey` : la même clé pour un réessai de la MÊME sauvegarde, une nouvelle sinon.
   * Jamais réessayée automatiquement.
   */
  saveDraft(departmentId: string, isoWeek: string, body: DraftSaveRequest, idempotencyKey: string): Promise<DraftSaveResponse>;
  /** GET /api/v1/on-call/{YYYY-MM} : les permanences du mois, pour tout utilisateur connecté. */
  getOnCallMonth(month: string): Promise<OnCallMonth>;
  /**
   * PUT /api/v1/on-call/{date}/{slot} : `userId` null = « à pourvoir ». Renvoie le mois recalculé.
   * 403 sans le droit « gérer les permanences ». Pas de clé d'idempotence : un PUT envoie la valeur
   * FINALE (« Claire le matin du 12 »), le rejouer donne le même résultat.
   */
  setOnCall(date: string, slot: OnCallSlot, userId: string | null): Promise<OnCallMonth>;
}

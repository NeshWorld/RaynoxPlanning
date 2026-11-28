// Types des réponses de l'API, recopiés de docs/conception/contrats-api.md (v1.1).
// Plus tard, ils seront GÉNÉRÉS depuis l'OpenAPI de Django Ninja (contrats §0) : en cas
// d'écart entre ce fichier et les contrats, ce sont les contrats qui font foi.
//
// Rappel (§1.2) : un champ non autorisé pour l'utilisateur est ABSENT de la réponse,
// d'où les nombreux champs facultatifs (`?`). `null` veut dire « autorisé mais inconnu ».

export type Level = 'READ' | 'EDIT';
export type GlobalRole = 'SUPER_ADMIN' | 'STANDARD';
export type PaletteColor = string; // identifiant de palette (« blue », « plum »…), jamais un code couleur

/** Icône du rayon (liste fermée, comme la palette). Ajout du 2026-11-10, à reporter dans les contrats. */
export type DepartmentIconName =
  | 'coins' | 'banana' | 'cow' | 'cheese' | 'fresh' | 'shrimp' | 'croissant' | 'coffee' | 'bottle' | 'book' | 'soap';

export interface DepartmentRef {
  id: string;
  name: string;
  paletteColor: PaletteColor;
  icon?: DepartmentIconName;
}

// ---------- §2.3 GET /api/v1/me ----------

export interface DepartmentAccess extends DepartmentRef {
  sortOrder: number;
  level: Level | null;
  can: {
    readPublished: boolean;
    readDraft?: boolean;
    edit?: boolean;
    publish?: boolean;
    manageAbsences?: boolean;
    manageNotes?: boolean;
    seeContracts?: boolean;
  };
}

export interface Me {
  user: {
    id: string;
    username: string;
    displayName: string;
    globalRole: GlobalRole;
    employeeId: string | null;
    mustChangePassword: boolean;
  };
  security: {
    mfaRequired: boolean;
    mfaEnrolled: boolean;
    mfaVerified: boolean;
    recentlyReauthenticatedUntil: string | null;
    session: { idleTimeoutSeconds: number; absoluteExpiresAt: string };
  };
  departments: DepartmentAccess[];
  capabilities: {
    isSuperAdmin: boolean;
    searchEmployees: boolean;
    administration: boolean;
    preview: boolean;
  };
  preview: null | {
    actorDisplayName: string;
    targetUserId: string;
    targetDisplayName: string;
    startedAt: string;
    expiresAt: string;
  };
}

// ---------- §3.3 GET /api/v1/departments/{id}/weeks/{isoWeek} ----------

export type WeekMode = 'draft' | 'published';
export type PlanningState =
  | 'NEVER_SAVED'
  | 'DRAFT_ONLY'
  | 'PUBLISHED'
  | 'PUBLISHED_WITH_CHANGES'
  | 'NOT_PUBLISHED'; // ce dernier : seulement pour un lecteur

export interface WeekDay {
  date: string;
  isoWeekday: number;
  holiday: { label: string } | null;
  dstChange: null | { type: 'SPRING_FORWARD' | 'FALL_BACK'; dayLengthMinutes: number };
}

export interface Shift {
  id: string;
  employeeId: string;
  workDate: string;
  start: string;
  end: string;
  endsNextDay: boolean;
  workedMinutes: number;
  neutralized: boolean;
}

export interface ExternalShift {
  employeeId: string;
  workDate: string;
  start: string;
  end: string;
  endsNextDay: boolean;
  departmentId: string;
  kind: 'OUTGOING_REINFORCEMENT' | 'OTHER';
}

export type Membership = 'MEMBER' | 'TEMPORARY_ASSIGNMENT' | 'REINFORCEMENT_ONLY';

export interface WeekEmployee {
  id: string;
  firstName: string;
  lastName: string;
  displayName: string;
  homeDepartmentId: string;
  membership: Membership;
  weeklyContractMinutes?: number;
  totals: {
    workedMinutes?: number; // tous rayons : absent pour un collègue vu en Lecture
    breakMinutes: number;
    contractDeltaMinutes?: number;
    contractDeltaStatus?: 'COMPUTED' | 'NOT_COMPUTED_ABSENCE';
    workedMinutesThisDepartment: number;
  };
  days: { date: string; workedMinutes: number; breakMinutes: number }[];
}

export type AbsenceKind = 'ABSENT' | 'LEAVE';

export interface Absence {
  id: string;
  employeeId: string;
  kind: AbsenceKind;
  startDate: string;
  endDate: string;
}

/** POST /absences body (contracts §3.7). No reason field, ever (L04 §3.3). */
export interface AbsenceCreateInput {
  employeeId: string;
  kind: AbsenceKind;
  startDate: string;
  endDate: string;
}

export interface DayNote {
  id: string;
  date: string;
  scope: 'DEPARTMENT' | 'STORE';
  body: string;
}

// Codes : regles-metier.md §10
export type AlertCode =
  | 'DAILY_REST_SHORT'
  | 'CONTRACT_OVER'
  | 'CONTRACT_UNDER'
  | 'ABSENCE_IN_WEEK'
  | 'HOLIDAY_IN_WEEK'
  | 'SHIFT_OVERLAP_OTHER_DEPARTMENT'
  | 'SHIFT_DURING_ABSENCE'
  | 'HOLIDAY_WORKED'
  | 'EMPLOYEE_INACTIVE_SHIFT'
  | 'SHORT_NOTICE_CHANGE';

export interface Alert {
  code: AlertCode;
  severity: 'WARNING' | 'INFO';
  employeeId: string;
  date: string;
  shiftIds?: string[];
  details: Record<string, unknown>;
}

export interface WeekView {
  mode: 'DRAFT' | 'PUBLISHED';
  week: { isoWeek: string; startDate: string; endDate: string; days: WeekDay[] };
  department: DepartmentRef;
  planning: {
    exists: boolean;
    state: PlanningState;
    draftVersion?: number;
    notesVersion?: number;
    draftUpdatedAt?: string;
    draftUpdatedBy?: { displayName: string };
    lastPublication?: {
      number: number;
      publishedAt: string;
      publishedBy: { displayName: string };
      sourceDraftVersion?: number;
      sourceNotesVersion?: number;
    };
    unpublishedChanges?: {
      changedShiftCount: number;
      affectedEmployeeIds: string[];
      changedDays: { employeeId: string; date: string }[];
      notesChanged: boolean;
      publishedWorkedMinutesInDepartment: number;
    };
  };
  permissions: {
    level: Level;
    canEdit: boolean;
    canPublish: boolean;
    canManageAbsences: boolean;
    canManageNotes: boolean;
    canSeeContracts: boolean;
  };
  settings: {
    timeZone: string;
    breakMinutesPerHour: number;
    breakRule: 'PER_DAY_FLOOR';
    minDailyRestMinutes: number;
    snapMinutes: number;
    contractToleranceMinutes: number;
    shortNoticeDays: number;
    today: string;
    rulesVersion: number;
  };
  departmentTotals: { workedMinutesInDepartment: number; teamWorkedMinutesAllDepartments?: number };
  employees: WeekEmployee[];
  shifts: Shift[];
  externalShifts: ExternalShift[];
  neighbors: { previous: ExternalShift[]; next: ExternalShift[] };
  absences: Absence[];
  notes: DayNote[];
  alerts: Alert[];
}

// ---------- §3.4 POST …/weeks/{isoWeek}/draft/save ----------

export interface ShiftInput {
  employeeId: string;
  workDate: string;
  start: string;
  end: string;
  endsNextDay: boolean;
}

export interface DraftSaveRequest {
  expectedDraftVersion: number;
  // `transfer` (changer un créneau de rayon) : pas encore utilisé par l'interface.
  changes: {
    create: (ShiftInput & { ref: string })[];
    update: (ShiftInput & { id: string })[];
    delete: string[];
  };
}

export interface DraftSaveResponse {
  draftVersion: number;
  replayed: boolean;
  createdIds: Record<string, string>;
  week: WeekView;
}

// ---------- §3.6 GET /api/v1/me/schedule ----------

export interface MyScheduleWeek {
  isoWeek: string;
  startDate: string;
  endDate: string;
  days: {
    date: string;
    holiday: { label: string } | null;
    dstChange: WeekDay['dstChange'];
    workedMinutes: number;
    breakMinutes: number;
    changedInLatestPublication: boolean;
  }[];
  publicationStatus: { departmentId: string; published: boolean; publishedAt?: string }[];
  shifts: {
    id: string;
    workDate: string;
    start: string;
    end: string;
    endsNextDay: boolean;
    workedMinutes: number;
    department: DepartmentRef;
    isReinforcement: boolean;
    neutralized: boolean;
  }[];
  absences: Omit<Absence, 'employeeId'>[];
  notes: { date: string; scope: 'DEPARTMENT' | 'STORE'; departmentId?: string; body: string }[];
  totals: {
    workedMinutes: number;
    breakMinutes: number;
    weeklyContractMinutes?: number;
    contractDeltaMinutes?: number;
    contractDeltaStatus?: 'COMPUTED' | 'NOT_COMPUTED_ABSENCE';
  };
  alerts: Alert[];
}

export interface MySchedule {
  hasEmployeeProfile: boolean;
  employee?: { id: string; displayName: string; homeDepartment: DepartmentRef };
  weeks: MyScheduleWeek[];
}

// ---------- §3.9 Administration (SUPER_ADMIN only) ----------

export interface AdminEmployee {
  id: string;
  firstName: string;
  lastName: string;
  homeDepartmentId: string;
  isActive: boolean;
  hasAccount: boolean;
  /** null: the employee record exists but no contract was entered yet. */
  currentContract: { weeklyMinutes: number; validFrom: string; validTo: string | null } | null;
}

export interface EmployeeCreateInput {
  firstName: string;
  lastName: string;
  homeDepartmentId: string;
}

export interface ContractCreateInput {
  /** Between 60 and 2,880 minutes (CHECK in L03 §2.7). */
  weeklyMinutes: number;
  validFrom: string;
  /** Last day INCLUDED (fixed-term contract); absent or null = no end date. Never before validFrom. */
  validTo?: string | null;
}

export interface AdminUser {
  id: string;
  username: string;
  displayName: string;
  employeeId: string | null;
  globalRole: GlobalRole;
  isActive: boolean;
  mfaEnrolled: boolean;
  lastLogin: string | null;
  mustChangePassword: boolean;
}

/** "None" = no row in the database (L03 §2.6): NONE only exists in requests. */
export type GrantLevel = Level | 'NONE';

export interface Grant {
  departmentId: string;
  level: Level;
}

export interface AdminPermissions {
  users: { id: string; displayName: string }[];
  departments: DepartmentRef[];
  grants: (Grant & { userId: string; grantedAt: string })[];
}

export interface UserCreateInput {
  username: string;
  displayName?: string;
  employeeId?: string;
  permissions?: Grant[];
}

/** Temporary passphrase: shown ONCE, valid for 72 h (L05 §4.8 bis). */
export interface TemporaryPassword {
  temporaryPassword: string;
  expiresAt: string;
}

export interface UserCreated extends TemporaryPassword {
  user: AdminUser;
}

/** A day the store might close (public holiday). Closed: no hours. Open: hours "HH:MM", opensAt < closesAt. */
export interface StoreOpeningDay {
  date: string;
  label: string;
  open: boolean;
  opensAt: string | null;
  closesAt: string | null;
}

export interface AdminDepartment extends DepartmentRef {
  sortOrder: number;
  isActive: boolean;
}

// ---------- Permanences du magasin (L11 F-8, ajout du 2026-11-11, à reporter dans les contrats) ----------
// GET /api/v1/on-call/{YYYY-MM} : lisible par TOUT utilisateur connecté.
// PUT /api/v1/on-call/{date}/{slot} : réservé au droit « gérer les permanences », accordé à UNE
// personne (moindre privilège) en plus du propriétaire.

export type OnCallSlot = 'MORNING' | 'AFTERNOON';

/** Un responsable (compte avec Édition sur au moins un rayon, ou le propriétaire). */
export interface OnCallPerson {
  userId: string;
  displayName: string;
}

export interface OnCallMonth {
  month: string; // « 2026-11 »
  canEdit: boolean;
  /** Personnes qu'on peut mettre de permanence : ABSENT si l'utilisateur ne peut pas modifier. */
  candidates?: OnCallPerson[];
  days: {
    date: string;
    holiday: { label: string } | null;
    morning: OnCallPerson | null; // null = à pourvoir
    afternoon: OnCallPerson | null;
    /** Responsables en congés ou absents ce jour-là (seulement ceux qui ont une fiche salarié). */
    absentManagers: (OnCallPerson & { kind: AbsenceKind })[];
  }[];
}

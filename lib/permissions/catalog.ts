/**
 * Catalogue des permissions granulaires (miroir de la table `permissions`).
 * Format `domaine.action`. Les droits effectifs d'un utilisateur sont calculés
 * côté base par `current_permissions()` : dérogations `user_permissions`
 * prioritaires, sinon `role_permissions`.
 */
export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard.view",

  PATIENTS_VIEW: "patients.view",
  PATIENTS_CREATE: "patients.create",
  PATIENTS_UPDATE: "patients.update",
  PATIENTS_DELETE: "patients.delete",
  PATIENTS_EXPORT: "patients.export",

  MEDICAL_RECORDS_VIEW: "medical_records.view",
  MEDICAL_RECORDS_UPDATE: "medical_records.update",
  MEDICAL_RECORDS_EXPORT: "medical_records.export",

  CONSULTATIONS_VIEW: "consultations.view",
  CONSULTATIONS_CREATE: "consultations.create",
  CONSULTATIONS_UPDATE: "consultations.update",
  CONSULTATIONS_FINALIZE: "consultations.finalize",
  CONSULTATIONS_EXPORT: "consultations.export",
  CONSULTATIONS_OVERRIDE: "consultations.override",

  PRESCRIPTIONS_VIEW: "prescriptions.view",
  PRESCRIPTIONS_CREATE: "prescriptions.create",
  PRESCRIPTIONS_PRINT: "prescriptions.print",
  PRESCRIPTIONS_EXPORT: "prescriptions.export",
  PRESCRIPTIONS_OVERRIDE: "prescriptions.override",

  LAB_REQUESTS_VIEW: "lab_requests.view",
  LAB_REQUESTS_CREATE: "lab_requests.create",
  LAB_REQUESTS_PRINT: "lab_requests.print",
  LAB_REQUESTS_PROCESS: "lab_requests.process",
  LAB_REQUESTS_VALIDATE: "lab_requests.validate",
  LAB_REQUESTS_OVERRIDE: "lab_requests.override",

  APPOINTMENTS_VIEW: "appointments.view",
  APPOINTMENTS_CREATE: "appointments.create",
  APPOINTMENTS_UPDATE: "appointments.update",
  APPOINTMENTS_DELETE: "appointments.delete",
  APPOINTMENTS_CHECKIN: "appointments.checkin",
  APPOINTMENTS_EXPORT: "appointments.export",
  APPOINTMENTS_TRANSFER: "appointments.transfer",

  QUEUE_VIEW: "queue.view",
  QUEUE_MANAGE: "queue.manage",
  QUEUE_TICKET_CREATE: "queue.ticket.create",

  INVOICES_VIEW: "invoices.view",
  INVOICES_CREATE: "invoices.create",
  INVOICES_UPDATE: "invoices.update",
  INVOICES_CANCEL: "invoices.cancel",

  PAYMENTS_VIEW: "payments.view",
  PAYMENTS_CREATE: "payments.create",
  PAYMENTS_REFUND: "payments.refund",

  RECEIPTS_PRINT: "receipts.print",
  RECEIPTS_EXPORT: "receipts.export",
  RECEIPTS_CANCEL: "receipts.cancel",

  REVENUE_VIEW: "revenue.view",
  EXPENSES_VIEW: "expenses.view",
  EXPENSES_MANAGE: "expenses.manage",

  STATISTICS_VIEW: "statistics.view",
  STATISTICS_EXPORT: "statistics.export",

  ARCHIVES_VIEW: "archives.view",
  ARCHIVES_EXPORT: "archives.export",

  USERS_VIEW: "users.view",
  USERS_CREATE: "users.create",
  USERS_UPDATE: "users.update",
  USERS_DELETE: "users.delete",
  USERS_PERMISSIONS_MANAGE: "users.permissions.manage",
  USERS_STATUS_MANAGE: "users.status.manage",
  USERS_AUDIT_VIEW: "users.audit.view",

  SETTINGS_VIEW: "settings.view",
  SETTINGS_UPDATE: "settings.update",

  CATALOG_VIEW: "catalog.view",
  CATALOG_MANAGE: "catalog.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  [PERMISSIONS.DASHBOARD_VIEW]: "Accéder au tableau de bord",

  [PERMISSIONS.PATIENTS_VIEW]: "Consulter les patients",
  [PERMISSIONS.PATIENTS_CREATE]: "Enregistrer un patient",
  [PERMISSIONS.PATIENTS_UPDATE]: "Modifier un patient",
  [PERMISSIONS.PATIENTS_DELETE]: "Supprimer un patient",
  [PERMISSIONS.PATIENTS_EXPORT]: "Exporter les patients",

  [PERMISSIONS.MEDICAL_RECORDS_VIEW]: "Consulter les dossiers médicaux",
  [PERMISSIONS.MEDICAL_RECORDS_UPDATE]: "Modifier les dossiers médicaux",
  [PERMISSIONS.MEDICAL_RECORDS_EXPORT]: "Exporter les dossiers médicaux",

  [PERMISSIONS.CONSULTATIONS_VIEW]: "Consulter les consultations",
  [PERMISSIONS.CONSULTATIONS_CREATE]: "Créer une consultation",
  [PERMISSIONS.CONSULTATIONS_UPDATE]: "Modifier une consultation",
  [PERMISSIONS.CONSULTATIONS_FINALIZE]: "Finaliser une consultation",
  [PERMISSIONS.CONSULTATIONS_EXPORT]: "Exporter les consultations",
  [PERMISSIONS.CONSULTATIONS_OVERRIDE]: "Intervenir sur les consultations d'un confrère",

  [PERMISSIONS.PRESCRIPTIONS_VIEW]: "Consulter les ordonnances",
  [PERMISSIONS.PRESCRIPTIONS_CREATE]: "Créer une ordonnance",
  [PERMISSIONS.PRESCRIPTIONS_PRINT]: "Imprimer une ordonnance",
  [PERMISSIONS.PRESCRIPTIONS_EXPORT]: "Exporter les ordonnances",
  [PERMISSIONS.PRESCRIPTIONS_OVERRIDE]: "Modifier les ordonnances d'un confrère",

  [PERMISSIONS.LAB_REQUESTS_VIEW]: "Consulter les demandes d'analyses",
  [PERMISSIONS.LAB_REQUESTS_CREATE]: "Créer une demande d'analyses",
  [PERMISSIONS.LAB_REQUESTS_PRINT]: "Imprimer une demande d'analyses",
  [PERMISSIONS.LAB_REQUESTS_PROCESS]: "Suivre et saisir les résultats d'analyses",
  [PERMISSIONS.LAB_REQUESTS_VALIDATE]: "Valider les résultats d'analyses",
  [PERMISSIONS.LAB_REQUESTS_OVERRIDE]: "Modifier les demandes d'analyses d'un confrère",

  [PERMISSIONS.APPOINTMENTS_VIEW]: "Consulter les rendez-vous",
  [PERMISSIONS.APPOINTMENTS_CREATE]: "Créer un rendez-vous",
  [PERMISSIONS.APPOINTMENTS_UPDATE]: "Modifier un rendez-vous",
  [PERMISSIONS.APPOINTMENTS_DELETE]: "Annuler un rendez-vous",
  [PERMISSIONS.APPOINTMENTS_CHECKIN]: "Signaler l'arrivée",
  [PERMISSIONS.APPOINTMENTS_EXPORT]: "Exporter les rendez-vous",
  [PERMISSIONS.APPOINTMENTS_TRANSFER]: "Transférer la responsabilité d'un rendez-vous",

  [PERMISSIONS.QUEUE_VIEW]: "Consulter les tickets d'accueil",
  [PERMISSIONS.QUEUE_MANAGE]: "Gérer les tickets d'accueil",
  [PERMISSIONS.QUEUE_TICKET_CREATE]: "Générer un ticket d'accueil",

  [PERMISSIONS.INVOICES_VIEW]: "Consulter les factures",
  [PERMISSIONS.INVOICES_CREATE]: "Créer une facture",
  [PERMISSIONS.INVOICES_UPDATE]: "Modifier une facture",
  [PERMISSIONS.INVOICES_CANCEL]: "Annuler une facture",

  [PERMISSIONS.PAYMENTS_VIEW]: "Consulter les paiements",
  [PERMISSIONS.PAYMENTS_CREATE]: "Enregistrer un paiement",
  [PERMISSIONS.PAYMENTS_REFUND]: "Rembourser un paiement",

  [PERMISSIONS.RECEIPTS_PRINT]: "Imprimer un ticket de caisse",
  [PERMISSIONS.RECEIPTS_EXPORT]: "Exporter les tickets",
  [PERMISSIONS.RECEIPTS_CANCEL]: "Annuler un ticket",

  [PERMISSIONS.REVENUE_VIEW]: "Consulter les recettes",
  [PERMISSIONS.EXPENSES_VIEW]: "Consulter les dépenses",
  [PERMISSIONS.EXPENSES_MANAGE]: "Gérer les dépenses",

  [PERMISSIONS.STATISTICS_VIEW]: "Consulter les statistiques",
  [PERMISSIONS.STATISTICS_EXPORT]: "Exporter les statistiques",

  [PERMISSIONS.ARCHIVES_VIEW]: "Consulter les archives",
  [PERMISSIONS.ARCHIVES_EXPORT]: "Exporter les archives",

  [PERMISSIONS.USERS_VIEW]: "Consulter le personnel",
  [PERMISSIONS.USERS_CREATE]: "Créer un utilisateur",
  [PERMISSIONS.USERS_UPDATE]: "Modifier un utilisateur",
  [PERMISSIONS.USERS_DELETE]: "Supprimer un utilisateur",
  [PERMISSIONS.USERS_PERMISSIONS_MANAGE]: "Gérer les permissions",
  [PERMISSIONS.USERS_STATUS_MANAGE]: "Gérer le statut des comptes",
  [PERMISSIONS.USERS_AUDIT_VIEW]: "Consulter l'historique des actions",

  [PERMISSIONS.SETTINGS_VIEW]: "Consulter les paramètres",
  [PERMISSIONS.SETTINGS_UPDATE]: "Modifier les paramètres",

  [PERMISSIONS.CATALOG_VIEW]: "Consulter le catalogue",
  [PERMISSIONS.CATALOG_MANAGE]: "Gérer le catalogue",
};

export type PermissionGroup = {
  key: string;
  label: string;
  permissions: readonly PermissionKey[];
};

export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  {
    key: "dashboard",
    label: "Tableau de bord",
    permissions: [PERMISSIONS.DASHBOARD_VIEW],
  },
  {
    key: "patients",
    label: "Patients",
    permissions: [
      PERMISSIONS.PATIENTS_VIEW,
      PERMISSIONS.PATIENTS_CREATE,
      PERMISSIONS.PATIENTS_UPDATE,
      PERMISSIONS.PATIENTS_DELETE,
      PERMISSIONS.PATIENTS_EXPORT,
    ],
  },
  {
    key: "medical",
    label: "Dossier médical",
    permissions: [
      PERMISSIONS.MEDICAL_RECORDS_VIEW,
      PERMISSIONS.MEDICAL_RECORDS_UPDATE,
      PERMISSIONS.MEDICAL_RECORDS_EXPORT,
    ],
  },
  {
    key: "consultations",
    label: "Consultations",
    permissions: [
      PERMISSIONS.CONSULTATIONS_VIEW,
      PERMISSIONS.CONSULTATIONS_CREATE,
      PERMISSIONS.CONSULTATIONS_UPDATE,
      PERMISSIONS.CONSULTATIONS_FINALIZE,
      PERMISSIONS.CONSULTATIONS_EXPORT,
      PERMISSIONS.CONSULTATIONS_OVERRIDE,
    ],
  },
  {
    key: "prescriptions",
    label: "Ordonnances",
    permissions: [
      PERMISSIONS.PRESCRIPTIONS_VIEW,
      PERMISSIONS.PRESCRIPTIONS_CREATE,
      PERMISSIONS.PRESCRIPTIONS_PRINT,
      PERMISSIONS.PRESCRIPTIONS_EXPORT,
      PERMISSIONS.PRESCRIPTIONS_OVERRIDE,
    ],
  },
  {
    key: "lab_requests",
    label: "Analyses médicales",
    permissions: [
      PERMISSIONS.LAB_REQUESTS_VIEW,
      PERMISSIONS.LAB_REQUESTS_CREATE,
      PERMISSIONS.LAB_REQUESTS_PRINT,
      PERMISSIONS.LAB_REQUESTS_PROCESS,
      PERMISSIONS.LAB_REQUESTS_VALIDATE,
      PERMISSIONS.LAB_REQUESTS_OVERRIDE,
    ],
  },
  {
    key: "appointments",
    label: "Rendez-vous",
    permissions: [
      PERMISSIONS.APPOINTMENTS_VIEW,
      PERMISSIONS.APPOINTMENTS_CREATE,
      PERMISSIONS.APPOINTMENTS_UPDATE,
      PERMISSIONS.APPOINTMENTS_DELETE,
      PERMISSIONS.APPOINTMENTS_CHECKIN,
      PERMISSIONS.APPOINTMENTS_EXPORT,
      PERMISSIONS.APPOINTMENTS_TRANSFER,
    ],
  },
  {
    key: "queue",
    label: "Accueil et tickets",
    permissions: [
      PERMISSIONS.QUEUE_VIEW,
      PERMISSIONS.QUEUE_MANAGE,
      PERMISSIONS.QUEUE_TICKET_CREATE,
    ],
  },
  {
    key: "billing",
    label: "Caisse et facturation",
    permissions: [
      PERMISSIONS.INVOICES_VIEW,
      PERMISSIONS.INVOICES_CREATE,
      PERMISSIONS.INVOICES_UPDATE,
      PERMISSIONS.INVOICES_CANCEL,
      PERMISSIONS.PAYMENTS_VIEW,
      PERMISSIONS.PAYMENTS_CREATE,
      PERMISSIONS.PAYMENTS_REFUND,
      PERMISSIONS.RECEIPTS_PRINT,
      PERMISSIONS.RECEIPTS_EXPORT,
      PERMISSIONS.RECEIPTS_CANCEL,
      PERMISSIONS.REVENUE_VIEW,
      PERMISSIONS.EXPENSES_VIEW,
      PERMISSIONS.EXPENSES_MANAGE,
    ],
  },
  {
    key: "statistics",
    label: "Rapports et statistiques",
    permissions: [PERMISSIONS.STATISTICS_VIEW, PERMISSIONS.STATISTICS_EXPORT],
  },
  {
    key: "archives",
    label: "Archives",
    permissions: [PERMISSIONS.ARCHIVES_VIEW, PERMISSIONS.ARCHIVES_EXPORT],
  },
  {
    key: "users",
    label: "Gestion du personnel",
    permissions: [
      PERMISSIONS.USERS_VIEW,
      PERMISSIONS.USERS_CREATE,
      PERMISSIONS.USERS_UPDATE,
      PERMISSIONS.USERS_DELETE,
      PERMISSIONS.USERS_PERMISSIONS_MANAGE,
      PERMISSIONS.USERS_STATUS_MANAGE,
      PERMISSIONS.USERS_AUDIT_VIEW,
    ],
  },
  {
    key: "settings",
    label: "Paramètres",
    permissions: [PERMISSIONS.SETTINGS_VIEW, PERMISSIONS.SETTINGS_UPDATE],
  },
  {
    key: "catalog",
    label: "Catalogue",
    permissions: [PERMISSIONS.CATALOG_VIEW, PERMISSIONS.CATALOG_MANAGE],
  },
];

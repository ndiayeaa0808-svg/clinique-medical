export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRoleDb = "patient" | "doctor" | "receptionist" | "admin";
export type SexType = "M" | "F" | "other" | "unknown";
export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "in_consultation"
  | "completed"
  | "cancelled"
  | "no_show";
export type LeaveType = "leave" | "absence" | "training";
export type LeaveStatus = "pending" | "approved" | "rejected";
export type ConsultationStatus = "draft" | "finalized" | "amended";
export type NoteType = "observation" | "follow_up" | "internal";
export type DiagnosisType = "primary" | "secondary";
export type AllergySeverity = "mild" | "moderate" | "severe";
export type PrescriptionStatus = "draft" | "issued" | "cancelled";
export type DocumentCategory = "prescription" | "lab_result" | "report" | "imaging" | "admin";
export type InvoiceStatus = "unpaid" | "partially_paid" | "paid" | "cancelled" | "refunded";
export type HospitalizationStatus = "admitted" | "discharged" | "cancelled";
export type ServiceCategory =
  | "consultation"
  | "hospitalisation"
  | "soin"
  | "perfusion"
  | "medicament"
  | "examen"
  | "autre";
export type PaymentMethod = "cash" | "wave" | "orange_money" | "other";
export type PaymentStatus = "pending" | "confirmed" | "failed" | "refunded";
export type OutboxStatus = "queued" | "sent" | "failed";
export type ContentStatus = "draft" | "published" | "archived";
export type ContactStatus = "new" | "read" | "replied" | "archived";
export type AccountStatus = "active" | "disabled" | "blocked" | "suspended";
export type PatientType = "permanent" | "occasional";
export type VisitType = "with_appointment" | "walk_in";
export type QueueTicketStatus =
  "waiting" | "called" | "in_consultation" | "completed" | "cancelled" | "no_show";
export type ReceiptStatus = "issued" | "cancelled";

export type ClinicRow = {
  id: string;
  name: string;
  slug: string;
  legal_name: string | null;
  city: string;
  country: string;
  timezone: string;
  currency: string;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  clinic_id: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  locale: string;
  timezone: string;
  is_active: boolean;
  status: AccountStatus;
  blocked_until: string | null;
  status_reason: string | null;
  must_change_password: boolean;
  last_login_at: string | null;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type UserRoleRow = {
  id: string;
  user_id: string;
  role: UserRoleDb;
  is_active: boolean;
  granted_by: string | null;
  created_at: string;
};

export type PatientRow = {
  id: string;
  profile_id: string | null;
  patient_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  sex: SexType;
  phone: string | null;
  email: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  patient_type: PatientType;
  first_visit_at: string | null;
  last_visit_at: string | null;
  additional_info: string | null;
  is_archived: boolean;
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type DoctorRow = {
  id: string;
  profile_id: string;
  doctor_number: string;
  primary_specialty_id: string | null;
  bio: string | null;
  consultation_duration_minutes: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type PublicDoctorRow = {
  id: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  bio: string | null;
  consultation_duration_minutes: number;
  specialty_name: string | null;
  specialty_slug: string | null;
  clinic_id: string | null;
};

export type ReceptionistRow = {
  id: string;
  profile_id: string;
  employee_number: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ClinicSettingsRow = {
  id: string;
  clinic_id: string | null;
  name: string;
  legal_name: string | null;
  address: string | null;
  city: string;
  country: string;
  phone: string | null;
  email: string | null;
  timezone: string;
  currency: string;
  logo_url: string | null;
  primary_color: string | null;
  pin_hash?: string | null;
  pin_updated_at?: string | null;
  updated_at: string;
};

export type ClinicHourRow = {
  id: string;
  clinic_id: string | null;
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
};

export type MedicalSpecialtyRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type ServiceRow = {
  id: string;
  clinic_id?: string | null;
  name: string;
  slug: string;
  description: string | null;
  category: ServiceCategory;
  specialty_id: string | null;
  price_xof: number;
  duration_minutes: number;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type DoctorServiceRow = {
  doctor_id: string;
  service_id: string;
};

export type DoctorScheduleRow = {
  id: string;
  doctor_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  break_start: string | null;
  break_end: string | null;
  slot_minutes: number;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type DoctorLeaveRow = {
  id: string;
  doctor_id: string;
  type: LeaveType;
  start_date: string;
  end_date: string;
  reason: string | null;
  status: LeaveStatus;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  updated_at: string;
};

export type BlockedSlotRow = {
  id: string;
  doctor_id: string;
  start_at: string;
  end_at: string;
  reason: string | null;
  created_by: string | null;
  created_at: string;
};

export type AppointmentRow = {
  id: string;
  patient_id: string;
  doctor_id: string | null;
  responsible_doctor_id: string | null;
  taken_at: string | null;
  taken_by: string | null;
  service_id: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  reason: string | null;
  notes_admin: string | null;
  cancelled_reason: string | null;
  cancelled_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type AppointmentStatusHistoryRow = {
  id: string;
  appointment_id: string;
  from_status: AppointmentStatus | null;
  to_status: AppointmentStatus;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
};

export type AppointmentResponsibilityHistoryRow = {
  id: string;
  clinic_id: string | null;
  appointment_id: string;
  from_doctor_id: string | null;
  to_doctor_id: string | null;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
};

export type ReminderChannel = "call" | "whatsapp";

export type ReminderOutcome = "sent" | "reached" | "no_answer" | "callback";

export type AppointmentReminderRow = {
  id: string;
  clinic_id: string;
  appointment_id: string;
  channel: ReminderChannel;
  outcome: ReminderOutcome;
  notes: string | null;
  created_by: string | null;
  created_at: string;
};

export type LabRequestStatus =
  | "draft"
  | "requested"
  | "collected"
  | "in_progress"
  | "results_available"
  | "validated"
  | "cancelled";

export type LabRequestPriority = "normal" | "urgent";

export type LabExam = {
  name: string;
  notes: string | null;
};

export type LabRequestRow = {
  id: string;
  clinic_id: string;
  request_number: string;
  patient_id: string;
  doctor_id: string;
  consultation_id: string | null;
  status: LabRequestStatus;
  priority: LabRequestPriority;
  clinical_notes: string | null;
  exams: Json;
  requested_at: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  sample_instructions: string | null;
  results_summary: string | null;
  collected_at: string | null;
  collected_by: string | null;
  results_recorded_at: string | null;
  results_recorded_by: string | null;
  validated_at: string | null;
  validated_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  result_file_path: string | null;
  result_file_name: string | null;
  result_mime_type: string | null;
  result_size_bytes: number | null;
  updated_by: string | null;
};

export type LabRequestHistoryRow = {
  id: string;
  clinic_id: string;
  lab_request_id: string;
  from_status: string | null;
  to_status: LabRequestStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
};

export type MedicationCatalogRow = {
  id: string;
  clinic_id: string;
  name: string;
  dosage: string | null;
  form: string | null;
  presentation: string | null;
  route: string | null;
  notes: string | null;
  is_active: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type LabExamCatalogRow = {
  id: string;
  clinic_id: string;
  category: string;
  name: string;
  sample_type: string | null;
  preparation: string | null;
  is_active: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PatientMedicalRecordRow = {
  id: string;
  patient_id: string;
  blood_type: string | null;
  chronic_conditions: string | null;
  surgical_history: string | null;
  family_history: string | null;
  current_treatments: string | null;
  notes: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type MedicalConsultationRow = {
  id: string;
  clinic_id?: string | null;
  patient_id: string;
  doctor_id: string;
  appointment_id: string | null;
  consultation_date: string;
  chief_complaint: string | null;
  symptoms: string | null;
  observations: string | null;
  vital_signs: Json | null;
  diagnosis_summary: string | null;
  treatment_plan: string | null;
  recommendations: string | null;
  follow_up_date: string | null;
  status: ConsultationStatus;
  finalized_at: string | null;
  finalized_by: string | null;
  version: number;
  created_at: string;
  updated_at: string;
};

export type ConsultationAmendmentRow = {
  id: string;
  consultation_id: string;
  changed_by: string;
  reason: string;
  previous_snapshot: Json | null;
  new_snapshot: Json | null;
  created_at: string;
};

export type MedicalNoteRow = {
  id: string;
  consultation_id: string;
  patient_id: string;
  author_id: string;
  type: NoteType;
  content: string;
  is_private: boolean;
  created_at: string;
  updated_at: string;
};

export type DiagnosisRow = {
  id: string;
  consultation_id: string;
  patient_id: string;
  icd10_code: string | null;
  label: string;
  description: string | null;
  type: DiagnosisType;
  created_at: string;
};

export type AllergyRow = {
  id: string;
  patient_id: string;
  allergen: string;
  reaction: string | null;
  severity: AllergySeverity;
  noted_by: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type PrescriptionRow = {
  id: string;
  consultation_id: string | null;
  patient_id: string;
  doctor_id: string;
  prescription_number: string;
  issued_at: string;
  status: PrescriptionStatus;
  pdf_path: string | null;
  general_instructions: string | null;
  finalized_at: string | null;
  finalized_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  version: number;
  created_at: string;
  updated_at: string;
};

export type MedicalDraftHistoryRow = {
  id: string;
  clinic_id: string;
  entity_type: "consultation" | "prescription";
  entity_id: string;
  version: number;
  change_kind: "created" | "updated";
  changed_by: string | null;
  changed_at: string;
  snapshot: Json;
};

export type PrescriptionItemRow = {
  id: string;
  prescription_id: string;
  catalog_medication_id: string | null;
  medication_name: string;
  presentation: string | null;
  dosage: string | null;
  form: string | null;
  route: string | null;
  frequency: string | null;
  duration: string | null;
  quantity: string | null;
  instructions: string | null;
  sort_order: number;
};

export type MedicalDocumentRow = {
  id: string;
  patient_id: string;
  consultation_id: string | null;
  uploaded_by: string;
  category: DocumentCategory;
  file_path: string;
  mime_type: string;
  size_bytes: number;
  original_name: string;
  sha256: string | null;
  is_confidential: boolean;
  created_at: string;
  deleted_at: string | null;
};

export type HospitalizationRow = {
  id: string;
  clinic_id: string;
  patient_id: string;
  doctor_id: string | null;
  consultation_id: string | null;
  invoice_id: string | null;
  admitted_at: string;
  discharged_at: string | null;
  status: HospitalizationStatus;
  ward: string | null;
  daily_rate_xof: number;
  reason: string;
  notes: string | null;
  discharge_reason: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceRow = {
  id: string;
  invoice_number: string;
  patient_id: string;
  doctor_id: string | null;
  consultation_id: string | null;
  status: InvoiceStatus;
  subtotal_xof: number;
  discount_xof: number;
  total_xof: number;
  amount_paid_xof: number;
  balance_xof: number;
  issued_at: string;
  due_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceItemRow = {
  id: string;
  invoice_id: string;
  service_id: string | null;
  hospitalization_id: string | null;
  hospitalization_kind?: "care" | "accommodation" | null;
  description: string;
  quantity: number;
  unit_price_xof: number;
  line_total_xof: number;
  charged_at: string;
};

export type PaymentRow = {
  id: string;
  invoice_id: string;
  patient_id: string;
  amount_xof: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  paid_at: string;
  recorded_by: string | null;
  notes: string | null;
  created_at: string;
};

export type PaymentTransactionRow = {
  id: string;
  payment_id: string;
  provider: string;
  provider_ref: string;
  amount_xof: number;
  status: string;
  signature_verified: boolean;
  raw_payload: Json | null;
  created_at: string;
};

export type RefundRow = {
  id: string;
  payment_id: string;
  invoice_id: string;
  amount_xof: number;
  reason: string | null;
  processed_by: string | null;
  created_at: string;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

export type NotificationPreferenceRow = {
  id: string;
  user_id: string;
  email_enabled: boolean;
  inapp_enabled: boolean;
  reminder_hours_before: number;
  created_at: string;
  updated_at: string;
};

export type NotificationOutboxRow = {
  id: string;
  channel: string;
  to_address: string;
  template: string;
  payload: Json;
  status: OutboxStatus;
  attempts: number;
  last_error: string | null;
  scheduled_for: string;
  sent_at: string | null;
  created_at: string;
};

export type AuditLogRow = {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  ip: string | null;
  user_agent: string | null;
  metadata: Json | null;
  created_at: string;
};

export type ConsentRecordRow = {
  id: string;
  patient_id: string;
  consent_type: string;
  version: string;
  granted: boolean;
  granted_at: string | null;
  revoked_at: string | null;
  ip: string | null;
  created_at: string;
};

export type PublicPageRow = {
  id: string;
  slug: string;
  title: string;
  content: Json;
  seo_title: string | null;
  seo_description: string | null;
  og_image: string | null;
  status: ContentStatus;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type BlogPostRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  cover_url: string | null;
  author_id: string | null;
  status: ContentStatus;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  created_at: string;
  updated_at: string;
};

export type ContactMessageRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: ContactStatus;
  created_at: string;
};

export type PermissionRow = {
  permission_key: string;
  label: string;
  category: string;
  description: string | null;
  sort_order: number;
  created_at: string;
};

export type RolePermissionRow = {
  role: UserRoleDb;
  permission_key: string;
  allowed: boolean;
  updated_at: string;
};

export type UserPermissionRow = {
  user_id: string;
  permission_key: string;
  allowed: boolean;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
};

export type QueueTicketRow = {
  id: string;
  ticket_number: string;
  ticket_date: string;
  patient_id: string;
  doctor_id: string | null;
  service_id: string | null;
  requested_services: Array<{
    service_id: string;
    name: string;
    quantity: number;
    unit_price_xof: number;
  }>;
  appointment_id: string | null;
  visit_type: VisitType;
  status: QueueTicketStatus;
  issued_by: string | null;
  issued_at: string;
  called_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancelled_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CashReceiptRow = {
  id: string;
  receipt_number: string;
  invoice_id: string;
  payment_id: string | null;
  patient_id: string;
  amount_xof: number;
  method: PaymentMethod;
  balance_xof: number;
  status: ReceiptStatus;
  issued_by: string | null;
  issued_at: string;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancelled_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ExpenseRow = {
  id: string;
  clinic_id?: string | null;
  label: string;
  category: string | null;
  amount_xof: number;
  spent_at: string;
  recorded_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      clinics: Table<
        ClinicRow,
        {
          id?: string;
          name: string;
          slug: string;
          legal_name?: string | null;
          city?: string;
          country?: string;
          timezone?: string;
          currency?: string;
          phone?: string | null;
          email?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<ClinicRow, "id" | "created_at">>
      >;
      profiles: Table<
        ProfileRow,
        {
          id: string;
          clinic_id?: string | null;
          first_name: string;
          last_name: string;
          email: string;
          phone?: string | null;
          avatar_url?: string | null;
          locale?: string;
          timezone?: string;
          is_active?: boolean;
          status?: AccountStatus;
          blocked_until?: string | null;
          status_reason?: string | null;
          must_change_password?: boolean;
          last_login_at?: string | null;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        },
        {
          clinic_id?: string | null;
          first_name?: string;
          last_name?: string;
          email?: string;
          phone?: string | null;
          avatar_url?: string | null;
          locale?: string;
          timezone?: string;
          is_active?: boolean;
          status?: AccountStatus;
          blocked_until?: string | null;
          status_reason?: string | null;
          must_change_password?: boolean;
          last_login_at?: string | null;
          last_seen_at?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
        }
      >;
      user_roles: Table<
        UserRoleRow,
        {
          id?: string;
          user_id: string;
          role: UserRoleDb;
          is_active?: boolean;
          granted_by?: string | null;
          created_at?: string;
        },
        {
          role?: UserRoleDb;
          is_active?: boolean;
          granted_by?: string | null;
        }
      >;
      patients: Table<
        PatientRow,
        {
          id?: string;
          profile_id?: string | null;
          patient_number?: string;
          first_name: string;
          last_name: string;
          date_of_birth?: string | null;
          sex?: SexType;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          patient_type?: PatientType;
          first_visit_at?: string | null;
          last_visit_at?: string | null;
          additional_info?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        },
        Partial<Omit<PatientRow, "id" | "created_at">>
      >;
      doctors: Table<
        DoctorRow,
        {
          id?: string;
          profile_id: string;
          doctor_number?: string;
          primary_specialty_id?: string | null;
          bio?: string | null;
          consultation_duration_minutes?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<DoctorRow, "id" | "created_at">>
      >;
      receptionists: Table<
        ReceptionistRow,
        {
          id?: string;
          profile_id: string;
          employee_number?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<ReceptionistRow, "id" | "created_at">>
      >;
      clinic_settings: Table<
        ClinicSettingsRow,
        Partial<Omit<ClinicSettingsRow, "id">> & {
          id?: string;
          name: string;
          city?: string;
          country?: string;
          timezone?: string;
          currency?: string;
        },
        Partial<Omit<ClinicSettingsRow, "id">>
      >;
      clinic_hours: Table<
        ClinicHourRow,
        {
          id?: string;
          clinic_id?: string | null;
          day_of_week: number;
          open_time: string;
          close_time: string;
          is_closed?: boolean;
        },
        Partial<Omit<ClinicHourRow, "id">>
      >;
      medical_specialties: Table<
        MedicalSpecialtyRow,
        {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          icon?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<MedicalSpecialtyRow, "id" | "created_at">>
      >;
      services: Table<
        ServiceRow,
        {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          category?: ServiceCategory;
          specialty_id?: string | null;
          price_xof: number;
          duration_minutes: number;
          image_url?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<ServiceRow, "id" | "created_at">>
      >;
      doctor_services: Table<
        DoctorServiceRow,
        { doctor_id: string; service_id: string },
        { doctor_id?: string; service_id?: string }
      >;
      doctor_schedules: Table<
        DoctorScheduleRow,
        {
          id?: string;
          doctor_id: string;
          day_of_week: number;
          start_time: string;
          end_time: string;
          break_start?: string | null;
          break_end?: string | null;
          slot_minutes?: number;
          effective_from?: string;
          effective_to?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<DoctorScheduleRow, "id" | "created_at">>
      >;
      doctor_leaves: Table<
        DoctorLeaveRow,
        {
          id?: string;
          doctor_id: string;
          type: LeaveType;
          start_date: string;
          end_date: string;
          reason?: string | null;
          status?: LeaveStatus;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<DoctorLeaveRow, "id" | "created_at">>
      >;
      blocked_slots: Table<
        BlockedSlotRow,
        {
          id?: string;
          doctor_id: string;
          start_at: string;
          end_at: string;
          reason?: string | null;
          created_by?: string | null;
          created_at?: string;
        },
        Partial<Omit<BlockedSlotRow, "id" | "created_at">>
      >;
      appointments: Table<
        AppointmentRow,
        {
          id?: string;
          patient_id: string;
          doctor_id?: string | null;
          responsible_doctor_id?: string | null;
          taken_at?: string | null;
          taken_by?: string | null;
          service_id?: string | null;
          starts_at: string;
          ends_at: string;
          status?: AppointmentStatus;
          reason?: string | null;
          notes_admin?: string | null;
          cancelled_reason?: string | null;
          cancelled_by?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        },
        Partial<Omit<AppointmentRow, "id" | "created_at">>
      >;
      appointment_status_history: Table<
        AppointmentStatusHistoryRow,
        {
          id?: string;
          appointment_id: string;
          from_status?: AppointmentStatus | null;
          to_status: AppointmentStatus;
          changed_by?: string | null;
          reason?: string | null;
          created_at?: string;
        },
        Partial<Omit<AppointmentStatusHistoryRow, "id" | "created_at">>
      >;
      appointment_responsibility_history: Table<
        AppointmentResponsibilityHistoryRow,
        {
          id?: string;
          clinic_id?: string | null;
          appointment_id: string;
          from_doctor_id?: string | null;
          to_doctor_id?: string | null;
          changed_by?: string | null;
          reason?: string | null;
          created_at?: string;
        },
        Partial<Omit<AppointmentResponsibilityHistoryRow, "id" | "created_at">>
      >;
      appointment_reminders: Table<
        AppointmentReminderRow,
        {
          id?: string;
          clinic_id?: string;
          appointment_id: string;
          channel: ReminderChannel;
          outcome?: ReminderOutcome;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
        },
        Partial<Omit<AppointmentReminderRow, "id" | "created_at">>
      >;
      lab_requests: Table<
        LabRequestRow,
        {
          id?: string;
          clinic_id?: string;
          request_number?: string;
          patient_id: string;
          doctor_id: string;
          consultation_id?: string | null;
          status?: LabRequestStatus;
          priority?: LabRequestPriority;
          clinical_notes?: string | null;
          exams?: Json;
          requested_at?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          sample_instructions?: string | null;
          results_summary?: string | null;
          collected_at?: string | null;
          collected_by?: string | null;
          results_recorded_at?: string | null;
          results_recorded_by?: string | null;
          validated_at?: string | null;
          validated_by?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancel_reason?: string | null;
          result_file_path?: string | null;
          result_file_name?: string | null;
          result_mime_type?: string | null;
          result_size_bytes?: number | null;
          updated_by?: string | null;
        },
        Partial<Omit<LabRequestRow, "id" | "created_at">>
      >;
      lab_request_history: Table<
        LabRequestHistoryRow,
        {
          id?: string;
          clinic_id: string;
          lab_request_id: string;
          from_status?: string | null;
          to_status: LabRequestStatus;
          changed_by?: string | null;
          note?: string | null;
          created_at?: string;
        },
        Partial<Omit<LabRequestHistoryRow, "id" | "created_at">>
      >;
      medication_catalog: Table<
        MedicationCatalogRow,
        {
          id?: string;
          clinic_id?: string;
          name: string;
          dosage?: string | null;
          form?: string | null;
          presentation?: string | null;
          route?: string | null;
          notes?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<MedicationCatalogRow, "id" | "created_at">>
      >;
      lab_exam_catalog: Table<
        LabExamCatalogRow,
        {
          id?: string;
          clinic_id?: string;
          category?: string;
          name: string;
          sample_type?: string | null;
          preparation?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<LabExamCatalogRow, "id" | "created_at">>
      >;
      patient_medical_records: Table<
        PatientMedicalRecordRow,
        {
          id?: string;
          patient_id: string;
          blood_type?: string | null;
          chronic_conditions?: string | null;
          surgical_history?: string | null;
          family_history?: string | null;
          notes?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<PatientMedicalRecordRow, "id" | "created_at">>
      >;
      medical_consultations: Table<
        MedicalConsultationRow,
        {
          id?: string;
          patient_id: string;
          doctor_id: string;
          appointment_id?: string | null;
          consultation_date?: string;
          chief_complaint?: string | null;
          symptoms?: string | null;
          observations?: string | null;
          vital_signs?: Json | null;
          diagnosis_summary?: string | null;
          treatment_plan?: string | null;
          recommendations?: string | null;
          follow_up_date?: string | null;
          status?: ConsultationStatus;
          finalized_at?: string | null;
          finalized_by?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<MedicalConsultationRow, "id" | "created_at">>
      >;
      consultation_amendments: Table<
        ConsultationAmendmentRow,
        {
          id?: string;
          consultation_id: string;
          changed_by: string;
          reason: string;
          previous_snapshot?: Json | null;
          new_snapshot?: Json | null;
          created_at?: string;
        },
        Partial<Omit<ConsultationAmendmentRow, "id" | "created_at">>
      >;
      medical_draft_history: Table<
        MedicalDraftHistoryRow,
        {
          id?: string;
          clinic_id: string;
          entity_type: "consultation" | "prescription";
          entity_id: string;
          version: number;
          change_kind: "created" | "updated";
          changed_by?: string | null;
          changed_at?: string;
          snapshot: Json;
        },
        Partial<Omit<MedicalDraftHistoryRow, "id" | "changed_at">>
      >;
      medical_notes: Table<
        MedicalNoteRow,
        {
          id?: string;
          consultation_id: string;
          patient_id: string;
          author_id: string;
          type?: NoteType;
          content: string;
          is_private?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<MedicalNoteRow, "id" | "created_at">>
      >;
      diagnoses: Table<
        DiagnosisRow,
        {
          id?: string;
          consultation_id: string;
          patient_id: string;
          icd10_code?: string | null;
          label: string;
          description?: string | null;
          type?: DiagnosisType;
          created_at?: string;
        },
        Partial<Omit<DiagnosisRow, "id" | "created_at">>
      >;
      allergies: Table<
        AllergyRow,
        {
          id?: string;
          patient_id: string;
          allergen: string;
          reaction?: string | null;
          severity?: AllergySeverity;
          noted_by?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<AllergyRow, "id" | "created_at">>
      >;
      prescriptions: Table<
        PrescriptionRow,
        {
          id?: string;
          consultation_id?: string | null;
          patient_id: string;
          doctor_id: string;
          prescription_number?: string;
          issued_at?: string;
          status?: PrescriptionStatus;
          pdf_path?: string | null;
          general_instructions?: string | null;
          finalized_at?: string | null;
          finalized_by?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancel_reason?: string | null;
          version?: number;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<PrescriptionRow, "id" | "created_at">>
      >;
      prescription_items: Table<
        PrescriptionItemRow,
        {
          id?: string;
          prescription_id: string;
          catalog_medication_id?: string | null;
          medication_name: string;
          presentation?: string | null;
          dosage?: string | null;
          form?: string | null;
          route?: string | null;
          frequency?: string | null;
          duration?: string | null;
          quantity?: string | null;
          instructions?: string | null;
          sort_order?: number;
        },
        Partial<Omit<PrescriptionItemRow, "id">>
      >;
      medical_documents: Table<
        MedicalDocumentRow,
        {
          id?: string;
          patient_id: string;
          consultation_id?: string | null;
          uploaded_by: string;
          category: DocumentCategory;
          file_path: string;
          mime_type: string;
          size_bytes: number;
          original_name: string;
          sha256?: string | null;
          is_confidential?: boolean;
          created_at?: string;
          deleted_at?: string | null;
        },
        Partial<Omit<MedicalDocumentRow, "id" | "created_at">>
      >;
      hospitalizations: Table<
        HospitalizationRow,
        {
          id?: string;
          clinic_id?: string;
          patient_id: string;
          doctor_id?: string | null;
          consultation_id?: string | null;
          invoice_id?: string | null;
          admitted_at?: string;
          discharged_at?: string | null;
          status?: HospitalizationStatus;
          ward?: string | null;
          reason: string;
          notes?: string | null;
          daily_rate_xof?: number;
          discharge_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<HospitalizationRow, "id" | "created_at">>
      >;
      invoices: Table<
        InvoiceRow,
        {
          id?: string;
          invoice_number?: string;
          patient_id: string;
          doctor_id?: string | null;
          consultation_id?: string | null;
          status?: InvoiceStatus;
          subtotal_xof?: number;
          discount_xof?: number;
          total_xof?: number;
          amount_paid_xof?: number;
          issued_at?: string;
          due_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<InvoiceRow, "id" | "created_at" | "balance_xof">>
      >;
      invoice_items: Table<
        InvoiceItemRow,
        {
          id?: string;
          invoice_id: string;
          service_id?: string | null;
          hospitalization_id?: string | null;
          description: string;
          quantity: number;
          unit_price_xof: number;
          charged_at?: string;
        },
        Partial<Omit<InvoiceItemRow, "id" | "line_total_xof">>
      >;
      payments: Table<
        PaymentRow,
        {
          id?: string;
          invoice_id: string;
          patient_id: string;
          amount_xof: number;
          method: PaymentMethod;
          status?: PaymentStatus;
          reference?: string | null;
          paid_at?: string;
          recorded_by?: string | null;
          notes?: string | null;
          created_at?: string;
        },
        Partial<Omit<PaymentRow, "id" | "created_at">>
      >;
      payment_transactions: Table<
        PaymentTransactionRow,
        {
          id?: string;
          payment_id: string;
          provider: string;
          provider_ref: string;
          amount_xof: number;
          status: string;
          signature_verified?: boolean;
          raw_payload?: Json | null;
          created_at?: string;
        },
        Partial<Omit<PaymentTransactionRow, "id" | "created_at">>
      >;
      refunds: Table<
        RefundRow,
        {
          id?: string;
          payment_id: string;
          invoice_id: string;
          amount_xof: number;
          reason?: string | null;
          processed_by?: string | null;
          created_at?: string;
        },
        Partial<Omit<RefundRow, "id" | "created_at">>
      >;
      notifications: Table<
        NotificationRow,
        {
          id?: string;
          user_id: string;
          type: string;
          title: string;
          body?: string | null;
          link?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        },
        Partial<Omit<NotificationRow, "id" | "created_at">>
      >;
      notification_preferences: Table<
        NotificationPreferenceRow,
        {
          id?: string;
          user_id: string;
          email_enabled?: boolean;
          inapp_enabled?: boolean;
          reminder_hours_before?: number;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<NotificationPreferenceRow, "id" | "created_at">>
      >;
      notification_outbox: Table<
        NotificationOutboxRow,
        {
          id?: string;
          channel: string;
          to_address: string;
          template: string;
          payload?: Json;
          status?: OutboxStatus;
          attempts?: number;
          last_error?: string | null;
          scheduled_for?: string;
          sent_at?: string | null;
          created_at?: string;
        },
        Partial<Omit<NotificationOutboxRow, "id" | "created_at">>
      >;
      audit_logs: Table<
        AuditLogRow,
        {
          id?: string;
          actor_id?: string | null;
          actor_role?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          ip?: string | null;
          user_agent?: string | null;
          metadata?: Json | null;
          created_at?: string;
        },
        never
      >;
      consent_records: Table<
        ConsentRecordRow,
        {
          id?: string;
          patient_id: string;
          consent_type: string;
          version: string;
          granted: boolean;
          granted_at?: string | null;
          revoked_at?: string | null;
          ip?: string | null;
          created_at?: string;
        },
        Partial<Omit<ConsentRecordRow, "id" | "created_at">>
      >;
      public_pages: Table<
        PublicPageRow,
        {
          id?: string;
          slug: string;
          title: string;
          content?: Json;
          seo_title?: string | null;
          seo_description?: string | null;
          og_image?: string | null;
          status?: ContentStatus;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<PublicPageRow, "id" | "created_at">>
      >;
      blog_posts: Table<
        BlogPostRow,
        {
          id?: string;
          slug: string;
          title: string;
          excerpt?: string | null;
          content: string;
          cover_url?: string | null;
          author_id?: string | null;
          status?: ContentStatus;
          published_at?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<BlogPostRow, "id" | "created_at">>
      >;
      contact_messages: Table<
        ContactMessageRow,
        {
          id?: string;
          name: string;
          email: string;
          phone?: string | null;
          subject: string;
          message: string;
          status?: ContactStatus;
          created_at?: string;
        },
        Partial<Omit<ContactMessageRow, "id" | "created_at">>
      >;
    };
    Views: {
      v_public_doctors: {
        Row: PublicDoctorRow;
        Relationships: [];
      };
      permissions: Table<PermissionRow, Partial<PermissionRow>, Partial<PermissionRow>>;
      role_permissions: Table<
        RolePermissionRow,
        Partial<RolePermissionRow>,
        Partial<RolePermissionRow>
      >;
      user_permissions: Table<
        UserPermissionRow,
        Partial<UserPermissionRow>,
        Partial<UserPermissionRow>
      >;
      queue_tickets: Table<QueueTicketRow, Partial<QueueTicketRow>, Partial<QueueTicketRow>>;
      cash_receipts: Table<CashReceiptRow, Partial<CashReceiptRow>, Partial<CashReceiptRow>>;
      expenses: Table<ExpenseRow, Partial<ExpenseRow>, Partial<ExpenseRow>>;
    };
    Functions: {
      provision_clinic: {
        Args: {
          p_user_id: string;
          p_clinic_name: string;
          p_slug?: string | null;
          p_first_name?: string | null;
          p_last_name?: string | null;
          p_phone?: string | null;
          p_city?: string | null;
          p_country?: string | null;
          p_timezone?: string | null;
        };
        Returns: string;
      };
      find_duplicate_patient: {
        Args: {
          p_clinic_id: string;
          p_first_name: string;
          p_last_name: string;
          p_phone?: string | null;
          p_email?: string | null;
          p_date_of_birth?: string | null;
        };
        Returns: {
          id: string;
          patient_number: string;
          first_name: string;
          last_name: string;
        }[];
      };
      book_appointment: {
        Args: {
          p_doctor_id: string;
          p_service_id: string;
          p_starts_at: string;
          p_reason?: string | null;
        };
        Returns: AppointmentRow;
      };
      cancel_my_appointment: {
        Args: {
          p_appointment_id: string;
          p_reason?: string | null;
        };
        Returns: AppointmentRow;
      };
      ensure_patient_profile: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      assign_role: {
        Args: {
          p_user_id: string;
          p_role: UserRoleDb;
          p_is_active?: boolean;
        };
        Returns: undefined;
      };
      admin_create_doctor: {
        Args: {
          p_profile_id: string;
          p_specialty_id?: string | null;
          p_duration?: number;
          p_bio?: string | null;
        };
        Returns: DoctorRow;
      };
      admin_update_doctor: {
        Args: {
          p_doctor_id: string;
          p_specialty_id: string | null;
          p_duration: number;
          p_bio: string | null;
          p_is_active: boolean;
        };
        Returns: DoctorRow;
      };
      admin_set_leave_status: {
        Args: {
          p_leave_id: string;
          p_status: LeaveStatus;
          p_note?: string | null;
        };
        Returns: DoctorLeaveRow;
      };
      get_available_slots: {
        Args: {
          p_doctor_id: string;
          p_service_id: string;
          p_date: string;
        };
        Returns: string[];
      };
      get_open_slots: {
        Args: {
          p_service_id: string;
          p_date: string;
        };
        Returns: string[];
      };
      doctor_set_appointment_status: {
        Args: {
          p_appointment_id: string;
          p_status: AppointmentStatus;
          p_reason?: string | null;
        };
        Returns: AppointmentRow;
      };
      take_appointment_charge: {
        Args: { p_appointment_id: string };
        Returns: MedicalConsultationRow;
      };
      transfer_appointment_charge: {
        Args: {
          p_appointment_id: string;
          p_new_doctor_id: string;
          p_reason?: string | null;
        };
        Returns: AppointmentRow;
      };
      is_clinic_doctor: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      can_manage_consultation: {
        Args: { p_consultation_id: string };
        Returns: boolean;
      };
      staff_set_appointment_status: {
        Args: {
          p_appointment_id: string;
          p_status: AppointmentStatus;
          p_reason?: string | null;
        };
        Returns: AppointmentRow;
      };
      staff_book_appointment: {
        Args: {
          p_patient_id: string;
          p_doctor_id: string | null;
          p_service_id: string;
          p_starts_at: string;
          p_reason?: string | null;
          p_confirm?: boolean;
        };
        Returns: AppointmentRow;
      };
      staff_create_invoice: {
        Args: {
          p_patient_id: string;
          p_service_id: string;
          p_quantity?: number;
          p_discount_xof?: number;
          p_due_days?: number;
        };
        Returns: InvoiceRow;
      };
      staff_create_invoice_items: {
        Args: {
          p_patient_id: string;
          p_items: Json;
          p_discount_xof?: number;
          p_due_days?: number;
        };
        Returns: InvoiceRow;
      };
      record_invoice_payment: {
        Args: {
          p_invoice_id: string;
          p_amount_xof: number;
          p_method: PaymentMethod;
          p_reference?: string | null;
          p_notes?: string | null;
        };
        Returns: PaymentRow;
      };
      cancel_invoice: {
        Args: {
          p_invoice_id: string;
          p_reason?: string | null;
        };
        Returns: InvoiceRow;
      };
      staff_update_invoice: {
        Args: {
          p_invoice_id: string;
          p_pin: string;
          p_discount_xof?: number;
          p_items?: Json | null;
        };
        Returns: InvoiceRow;
      };
      cancel_invoice_secure: {
        Args: {
          p_invoice_id: string;
          p_pin: string;
          p_reason?: string | null;
        };
        Returns: InvoiceRow;
      };
      record_hospitalization: {
        Args: {
          p_patient_id: string;
          p_admitted_at?: string;
          p_discharged_at?: string | null;
          p_ward?: string | null;
          p_reason: string;
          p_notes?: string | null;
          p_doctor_id?: string | null;
        };
        Returns: HospitalizationRow;
      };
      admit_hospitalization: {
        Args: {
          p_patient_id: string;
          p_reason: string;
          p_ward?: string | null;
          p_daily_rate_xof?: number;
          p_notes?: string | null;
          p_consultation_id?: string | null;
          p_doctor_id?: string | null;
          p_admitted_at?: string;
        };
        Returns: HospitalizationRow;
      };
      add_hospitalization_charge: {
        Args: {
          p_hospitalization_id: string;
          p_service_id: string;
          p_quantity?: number;
          p_note?: string | null;
        };
        Returns: InvoiceItemRow;
      };
      add_hospitalization_charges: {
        Args: {
          p_hospitalization_id: string;
          p_items: Json;
          p_note?: string | null;
        };
        Returns: number;
      };
      discharge_hospitalization: {
        Args: {
          p_hospitalization_id: string;
          p_discharged_at?: string;
          p_discharge_reason?: string | null;
          p_notes?: string | null;
        };
        Returns: HospitalizationRow;
      };
      cancel_hospitalization: {
        Args: {
          p_hospitalization_id: string;
          p_pin: string;
          p_reason?: string | null;
        };
        Returns: HospitalizationRow;
      };
      sync_hospitalization: {
        Args: {
          p_id: string;
          p_patient_id: string;
          p_reason: string;
          p_ward?: string | null;
          p_daily_rate_xof?: number;
          p_admitted_at?: string;
          p_notes?: string | null;
          p_status?: string;
          p_discharged_at?: string | null;
          p_discharge_reason?: string | null;
          p_discharge_notes?: string | null;
          p_discharge_item_id?: string | null;
          p_charges?: Json;
        };
        Returns: Json;
      };
      set_clinic_pin: {
        Args: {
          p_pin: string;
          p_current_pin?: string | null;
        };
        Returns: undefined;
      };
      reset_clinic_pin: {
        Args: { p_pin: string };
        Returns: undefined;
      };
      verify_clinic_pin: {
        Args: { p_pin: string };
        Returns: boolean;
      };
      start_consultation: {
        Args: { p_appointment_id: string };
        Returns: MedicalConsultationRow;
      };
      start_direct_consultation: {
        Args: { p_patient_id: string };
        Returns: MedicalConsultationRow;
      };
      create_direct_prescription: {
        Args: {
          p_patient_id: string;
          p_items: Json;
          p_general_instructions?: string | null;
        };
        Returns: PrescriptionRow;
      };
      create_direct_lab_request: {
        Args: {
          p_patient_id: string;
          p_exams: Json;
          p_priority?: string;
          p_clinical_notes?: string | null;
          p_sample_instructions?: string | null;
        };
        Returns: LabRequestRow;
      };
      save_consultation_draft: {
        Args: {
          p_consultation_id: string;
          p_chief_complaint: string;
          p_symptoms: string;
          p_observations: string;
          p_vital_signs: Json;
          p_diagnosis_summary: string;
          p_treatment_plan: string;
          p_recommendations: string;
          p_follow_up_date: string | null;
          p_expected_version: number;
        };
        Returns: MedicalConsultationRow;
      };
      finalize_consultation: {
        Args: { p_consultation_id: string; p_expected_version: number };
        Returns: MedicalConsultationRow;
      };
      amend_consultation: {
        Args: { p_consultation_id: string; p_reason: string; p_expected_version: number };
        Returns: MedicalConsultationRow;
      };
      create_prescription: {
        Args: { p_consultation_id: string; p_items: Json };
        Returns: PrescriptionRow;
      };
      save_prescription_draft: {
        Args: {
          p_prescription_id: string | null;
          p_consultation_id: string;
          p_items: Json;
          p_general_instructions?: string | null;
          p_expected_version?: number | null;
        };
        Returns: PrescriptionRow;
      };
      issue_prescription: {
        Args: { p_prescription_id: string; p_expected_version: number };
        Returns: PrescriptionRow;
      };
      cancel_prescription: {
        Args: { p_prescription_id: string; p_reason: string };
        Returns: PrescriptionRow;
      };
      save_lab_request_draft: {
        Args: {
          p_request_id: string | null;
          p_consultation_id: string;
          p_exams: Json;
          p_priority: string;
          p_clinical_notes: string | null;
          p_sample_instructions?: string | null;
        };
        Returns: LabRequestRow;
      };
      submit_lab_request: {
        Args: { p_request_id: string };
        Returns: LabRequestRow;
      };
      update_lab_request_status: {
        Args: { p_request_id: string; p_status: string; p_note?: string | null };
        Returns: LabRequestRow;
      };
      record_lab_results: {
        Args: { p_request_id: string; p_results_summary: string | null };
        Returns: LabRequestRow;
      };
      set_lab_result_file: {
        Args: {
          p_request_id: string;
          p_path: string;
          p_file_name: string;
          p_mime_type: string;
          p_size_bytes: number;
        };
        Returns: LabRequestRow;
      };
      patient_update_profile: {
        Args: {
          p_first_name: string;
          p_last_name: string;
          p_phone?: string | null;
          p_date_of_birth?: string | null;
          p_sex?: SexType;
          p_address?: string | null;
          p_emergency_contact_name?: string | null;
          p_emergency_contact_phone?: string | null;
        };
        Returns: undefined;
      };
      current_permissions: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      has_permission: {
        Args: { p_permission: string };
        Returns: boolean;
      };
      touch_last_login: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      touch_last_seen: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      admin_set_account_status: {
        Args: {
          p_user_id: string;
          p_status: AccountStatus;
          p_blocked_until?: string | null;
          p_reason?: string | null;
        };
        Returns: ProfileRow;
      };
      admin_set_user_permission: {
        Args: {
          p_user_id: string;
          p_permission_key: string;
          p_allowed: boolean | null;
        };
        Returns: undefined;
      };
      next_queue_ticket_number: {
        Args: { p_date: string };
        Returns: string;
      };
      issue_queue_ticket: {
        Args: {
          p_patient_id: string;
          p_doctor_id?: string | null;
          p_service_id?: string | null;
          p_appointment_id?: string | null;
          p_visit_type?: VisitType;
          p_notes?: string | null;
        };
        Returns: QueueTicketRow;
      };
      issue_queue_ticket_with_services: {
        Args: {
          p_patient_id: string;
          p_services?: Json;
          p_doctor_id?: string | null;
          p_appointment_id?: string | null;
          p_visit_type?: VisitType;
          p_notes?: string | null;
        };
        Returns: QueueTicketRow;
      };
      set_queue_ticket_status: {
        Args: {
          p_ticket_id: string;
          p_status: QueueTicketStatus;
        };
        Returns: QueueTicketRow;
      };
      cancel_cash_receipt: {
        Args: {
          p_receipt_id: string;
          p_reason: string;
        };
        Returns: CashReceiptRow;
      };
    };
    Enums: {
      user_role: UserRoleDb;
      sex_type: SexType;
      appointment_status: AppointmentStatus;
      leave_type: LeaveType;
      leave_status: LeaveStatus;
      consultation_status: ConsultationStatus;
      note_type: NoteType;
      diagnosis_type: DiagnosisType;
      allergy_severity: AllergySeverity;
      prescription_status: PrescriptionStatus;
      document_category: DocumentCategory;
      invoice_status: InvoiceStatus;
      hospitalization_status: HospitalizationStatus;
      payment_method: PaymentMethod;
      payment_status: PaymentStatus;
      outbox_status: OutboxStatus;
      content_status: ContentStatus;
      contact_status: ContactStatus;
      account_status: AccountStatus;
      patient_type: PatientType;
      visit_type: VisitType;
      queue_ticket_status: QueueTicketStatus;
      receipt_status: ReceiptStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

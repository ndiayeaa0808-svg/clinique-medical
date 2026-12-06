import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AuditLogRow } from "@/types/database";

export const AUDIT_ACTIONS = ["insert", "update", "delete"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPES = [
  "profiles",
  "user_roles",
  "patients",
  "doctor_schedules",
  "doctor_leaves",
  "appointments",
  "medical_consultations",
  "prescriptions",
  "medical_documents",
  "invoices",
  "payments",
  "refunds",
  "medical_specialties",
  "services",
  "clinic_settings",
  "clinic_hours",
  "public_pages",
  "blog_posts",
  "contact_messages",
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const AUDIT_ENTITY_LABEL: Record<AuditEntityType, string> = {
  profiles: "Profils",
  user_roles: "Rôles",
  patients: "Patients",
  doctor_schedules: "Plannings médecin",
  doctor_leaves: "Congés",
  appointments: "Rendez-vous",
  medical_consultations: "Consultations",
  prescriptions: "Ordonnances",
  medical_documents: "Documents médicaux",
  invoices: "Factures",
  payments: "Paiements",
  refunds: "Remboursements",
  medical_specialties: "Spécialités",
  services: "Services",
  clinic_settings: "Paramètres clinique",
  clinic_hours: "Horaires clinique",
  public_pages: "Pages publiques",
  blog_posts: "Articles",
  contact_messages: "Messages de contact",
};

export const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  insert: "Création",
  update: "Modification",
  delete: "Suppression",
};

export const AUDIT_ACTION_CLASS: Record<AuditAction, string> = {
  insert: "border-success/30 bg-success/10 text-success",
  update: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  delete: "border-destructive/30 bg-destructive/10 text-destructive",
};

const PAGE_SIZE = 50;

export type AdminAuditEntry = AuditLogRow & {
  actorName: string | null;
  actorEmail: string | null;
};

export type AuditLogStats = {
  total: number;
  last24h: number;
  actions: Record<AuditAction, number>;
};

export type AuditLogPage = {
  entries: AdminAuditEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function sanitizeSearch(term: string): string {
  return term
    .trim()
    .slice(0, 60)
    .replace(/[%_,()]/g, " ");
}

export function parseAuditAction(value: string | undefined): AuditAction | undefined {
  return value === "insert" || value === "update" || value === "delete" ? value : undefined;
}

export function parseAuditEntity(value: string | undefined): AuditEntityType | undefined {
  return AUDIT_ENTITY_TYPES.find((entity) => entity === value);
}

export async function getAuditLogs(
  filter: {
    action?: AuditAction;
    entityType?: AuditEntityType;
    q?: string;
    page?: number;
  } = {},
): Promise<AuditLogPage> {
  const supabase = await createClient();
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const offset = (page - 1) * PAGE_SIZE;

  let actorIds: string[] | null = null;
  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    const pattern = `%${term}%`;
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id")
      .or(
        [
          `first_name.ilike.${pattern}`,
          `last_name.ilike.${pattern}`,
          `email.ilike.${pattern}`,
        ].join(","),
      )
      .limit(200);

    actorIds = (profiles ?? []).map((profile) => profile.id);
    if (actorIds.length === 0) {
      return { entries: [], total: 0, page, pageSize: PAGE_SIZE, totalPages: 0 };
    }
  }

  let request = supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);

  if (filter.action) {
    request = request.eq("action", filter.action);
  }
  if (filter.entityType) {
    request = request.eq("entity_type", filter.entityType);
  }
  if (actorIds) {
    request = request.in("actor_id", actorIds);
  }

  const { data: logs, count } = await request;
  const rows = logs ?? [];
  const total = count ?? rows.length;

  if (rows.length === 0) {
    return {
      entries: [],
      total,
      page,
      pageSize: PAGE_SIZE,
      totalPages: Math.ceil(total / PAGE_SIZE),
    };
  }

  const uniqueActorIds = [
    ...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id))),
  ];
  const { data: actors } =
    uniqueActorIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, first_name, last_name, email")
          .in("id", uniqueActorIds)
      : { data: [] as { id: string; first_name: string; last_name: string; email: string }[] };

  const actorById = new Map((actors ?? []).map((actor) => [actor.id, actor]));

  return {
    entries: rows.map((row) => {
      const actor = row.actor_id ? actorById.get(row.actor_id) : undefined;
      return {
        ...row,
        actorName: actor ? `${actor.first_name} ${actor.last_name}`.trim() || actor.email : null,
        actorEmail: actor?.email ?? null,
      };
    }),
    total,
    page,
    pageSize: PAGE_SIZE,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

export async function getAuditLogStats(): Promise<AuditLogStats> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [total, last24h, ...actionCounts] = await Promise.all([
    supabase.from("audit_logs").select("id", { count: "exact", head: true }),
    supabase
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since),
    ...AUDIT_ACTIONS.map((action) =>
      supabase.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", action),
    ),
  ]);

  const actions = {} as Record<AuditAction, number>;
  AUDIT_ACTIONS.forEach((action, index) => {
    actions[action] = actionCounts[index]?.count ?? 0;
  });

  return {
    total: total.count ?? 0,
    last24h: last24h.count ?? 0,
    actions,
  };
}

import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  addDaysToIsoDate,
  formatIsoDateLong,
  formatIsoDateShort,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";
import type { AppointmentStatus, PaymentMethod, QueueTicketStatus } from "@/types/database";

const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  "pending",
  "confirmed",
  "checked_in",
  "in_consultation",
  "completed",
  "cancelled",
  "no_show",
];

const PAYMENT_METHODS: readonly PaymentMethod[] = ["cash", "wave", "orange_money", "other"];

export type MonthlyRevenuePoint = {
  key: string;
  label: string;
  total: number;
};

export type AppointmentStatusCount = {
  status: AppointmentStatus;
  count: number;
};

export type PaymentMethodTotal = {
  method: PaymentMethod;
  total: number;
  count: number;
};

export type DoctorActivity = {
  doctorId: string;
  name: string;
  count: number;
};

export type ServiceActivity = {
  serviceId: string;
  name: string;
  count: number;
};

export type QueueTodaySummary = {
  total: number;
  waiting: number;
  called: number;
  inConsultation: number;
  completed: number;
  cancelled: number;
  noShow: number;
};

export type AdminStatistics = {
  patientsTotal: number;
  patientsToday: number;
  doctorsActive: number;
  appointmentsToday: number;
  appointmentsMonth: number;
  completedMonth: number;
  consultationsMonth: number;
  revenueMonth: number;
  paymentsMonth: number;
  receiptsTodayCount: number;
  receiptsTodayTotal: number;
  expensesMonth: number;
  netMonth: number;
  queueToday: QueueTodaySummary;
  outstandingTotal: number;
  openInvoices: number;
  statusBreakdown: AppointmentStatusCount[];
  monthlyRevenue: MonthlyRevenuePoint[];
  methodTotals: PaymentMethodTotal[];
  doctorActivity: DoctorActivity[];
  topServices: ServiceActivity[];
};

function monthStart(today: string, offsetMonths = 0): string {
  const [year, month] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offsetMonths, 1));
  return `${date.toISOString().slice(0, 7)}-01`;
}

function monthKeyLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, 1));
  const label = new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(date);
  return label.replace(".", "");
}

function increment(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

export async function getAdminStatistics(): Promise<AdminStatistics> {
  const supabase = await createClient();
  const today = todayInDakar();
  const monthStartIso = `${monthStart(today)}T00:00:00.000Z`;
  const nextMonthIso = `${monthStart(today, 1)}T00:00:00.000Z`;
  const todayStartIso = `${today}T00:00:00.000Z`;
  const tomorrowIso = `${addDaysToIsoDate(today, 1)}T00:00:00.000Z`;
  const sixMonthsStartIso = `${monthStart(today, -5)}T00:00:00.000Z`;

  const [
    patientsResult,
    patientsTodayResult,
    doctorsResult,
    todayAppointmentsResult,
    monthAppointmentsResult,
    consultationsResult,
    monthPaymentsResult,
    sixMonthsPaymentsResult,
    openInvoicesResult,
    queueTodayResult,
    receiptsTodayResult,
    monthExpensesResult,
  ] = await Promise.all([
    supabase.from("patients").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase
      .from("patients")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .gte("created_at", todayStartIso)
      .lt("created_at", tomorrowIso),
    supabase.from("doctors").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase
      .from("appointments")
      .select("id")
      .is("deleted_at", null)
      .gte("starts_at", todayStartIso)
      .lt("starts_at", tomorrowIso),
    supabase
      .from("appointments")
      .select("status, service_id, doctor_id")
      .is("deleted_at", null)
      .gte("starts_at", monthStartIso)
      .lt("starts_at", nextMonthIso),
    supabase
      .from("medical_consultations")
      .select("id", { count: "exact", head: true })
      .gte("finalized_at", monthStartIso)
      .lt("finalized_at", nextMonthIso),
    supabase
      .from("payments")
      .select("amount_xof, method")
      .eq("status", "confirmed")
      .gte("paid_at", monthStartIso)
      .lt("paid_at", nextMonthIso),
    supabase
      .from("payments")
      .select("amount_xof, paid_at")
      .eq("status", "confirmed")
      .gte("paid_at", sixMonthsStartIso),
    supabase
      .from("invoices")
      .select("balance_xof")
      .in("status", ["unpaid", "partially_paid"])
      .gt("balance_xof", 0),
    supabase.from("queue_tickets").select("status").eq("ticket_date", today),
    supabase
      .from("cash_receipts")
      .select("amount_xof, status")
      .eq("status", "issued")
      .gte("issued_at", todayStartIso)
      .lt("issued_at", tomorrowIso),
    supabase
      .from("expenses")
      .select("amount_xof")
      .gte("spent_at", monthStart(today))
      .lt("spent_at", monthStart(today, 1)),
  ]);

  const monthAppointments = monthAppointmentsResult.data ?? [];

  const statusCounts = new Map<AppointmentStatus, number>();
  for (const status of APPOINTMENT_STATUSES) {
    statusCounts.set(status, 0);
  }
  const doctorCounts = new Map<string, number>();
  const serviceCounts = new Map<string, number>();

  for (const appointment of monthAppointments) {
    statusCounts.set(appointment.status, (statusCounts.get(appointment.status) ?? 0) + 1);
    if (appointment.doctor_id) {
      increment(doctorCounts, appointment.doctor_id);
    }
    if (appointment.service_id) {
      increment(serviceCounts, appointment.service_id);
    }
  }

  const monthPayments = monthPaymentsResult.data ?? [];
  const methodMap = new Map<PaymentMethod, { total: number; count: number }>();
  for (const method of PAYMENT_METHODS) {
    methodMap.set(method, { total: 0, count: 0 });
  }
  let revenueMonth = 0;
  for (const payment of monthPayments) {
    revenueMonth += payment.amount_xof;
    const entry = methodMap.get(payment.method) ?? { total: 0, count: 0 };
    entry.total += payment.amount_xof;
    entry.count += 1;
    methodMap.set(payment.method, entry);
  }

  const monthlyMap = new Map<string, number>();
  for (const payment of sixMonthsPaymentsResult.data ?? []) {
    const key = payment.paid_at.slice(0, 7);
    monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + payment.amount_xof);
  }
  const monthlyRevenue: MonthlyRevenuePoint[] = Array.from({ length: 6 }, (_, index) => {
    const key = monthStart(today, index - 5).slice(0, 7);
    return { key, label: monthKeyLabel(key), total: monthlyMap.get(key) ?? 0 };
  });

  const openInvoices = openInvoicesResult.data ?? [];
  const outstandingTotal = openInvoices.reduce((sum, invoice) => sum + invoice.balance_xof, 0);

  const queueTickets = queueTodayResult.data ?? [];
  const queueCount = (status: QueueTicketStatus) =>
    queueTickets.filter((ticket) => ticket.status === status).length;
  const queueToday: QueueTodaySummary = {
    total: queueTickets.length,
    waiting: queueCount("waiting"),
    called: queueCount("called"),
    inConsultation: queueCount("in_consultation"),
    completed: queueCount("completed"),
    cancelled: queueCount("cancelled"),
    noShow: queueCount("no_show"),
  };

  const receiptsToday = receiptsTodayResult.data ?? [];
  const receiptsTodayTotal = receiptsToday.reduce((sum, receipt) => sum + receipt.amount_xof, 0);

  const expensesMonth = (monthExpensesResult.data ?? []).reduce(
    (sum, expense) => sum + expense.amount_xof,
    0,
  );

  const topDoctorEntries = [...doctorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const topServiceEntries = [...serviceCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const doctorIds = topDoctorEntries.map(([id]) => id);
  const serviceIds = topServiceEntries.map(([id]) => id);

  const [doctorsNamesResult, servicesNamesResult] = await Promise.all([
    doctorIds.length > 0
      ? supabase.from("v_public_doctors").select("id, first_name, last_name").in("id", doctorIds)
      : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string }[] }),
    serviceIds.length > 0
      ? supabase.from("services").select("id, name").in("id", serviceIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);

  const doctorNameById = new Map(
    (doctorsNamesResult.data ?? []).map((doctor) => [
      doctor.id,
      `Dr ${doctor.first_name} ${doctor.last_name}`.trim(),
    ]),
  );
  const serviceNameById = new Map(
    (servicesNamesResult.data ?? []).map((service) => [service.id, service.name]),
  );

  return {
    patientsTotal: patientsResult.count ?? 0,
    patientsToday: patientsTodayResult.count ?? 0,
    doctorsActive: doctorsResult.count ?? 0,
    appointmentsToday: todayAppointmentsResult.data?.length ?? 0,
    appointmentsMonth: monthAppointments.length,
    completedMonth: statusCounts.get("completed") ?? 0,
    consultationsMonth: consultationsResult.count ?? 0,
    revenueMonth,
    paymentsMonth: monthPayments.length,
    receiptsTodayCount: receiptsToday.length,
    receiptsTodayTotal,
    expensesMonth,
    netMonth: revenueMonth - expensesMonth,
    queueToday,
    outstandingTotal,
    openInvoices: openInvoices.length,
    statusBreakdown: APPOINTMENT_STATUSES.map((status) => ({
      status,
      count: statusCounts.get(status) ?? 0,
    })),
    monthlyRevenue,
    methodTotals: PAYMENT_METHODS.map((method) => ({
      method,
      total: methodMap.get(method)?.total ?? 0,
      count: methodMap.get(method)?.count ?? 0,
    })),
    doctorActivity: topDoctorEntries.map(([id, count]) => ({
      doctorId: id,
      name: doctorNameById.get(id) ?? "Médecin",
      count,
    })),
    topServices: topServiceEntries.map(([id, count]) => ({
      serviceId: id,
      name: serviceNameById.get(id) ?? "Service",
      count,
    })),
  };
}

export type ActivityPeriod = "day" | "week" | "month";

export const ACTIVITY_PERIOD_OPTIONS: { value: ActivityPeriod; label: string; param: string }[] = [
  { value: "day", label: "Jour", param: "jour" },
  { value: "week", label: "Semaine", param: "semaine" },
  { value: "month", label: "Mois", param: "mois" },
];

export function resolveActivityPeriod(value: string | undefined): ActivityPeriod {
  const match = ACTIVITY_PERIOD_OPTIONS.find((option) => option.param === value);
  return match?.value ?? "day";
}

export type DailyActivity = {
  date: string;
  label: string;
  newPatients: number;
  appointments: number;
  completedAppointments: number;
  consultations: number;
  revenue: number;
  paymentsCount: number;
  expenses: number;
  net: number;
  queueTotal: number;
};

export type PeriodActivity = {
  period: ActivityPeriod;
  referenceDate: string;
  label: string;
  startDate: string;
  endDate: string;
  newPatients: number;
  appointments: number;
  completedAppointments: number;
  consultations: number;
  revenue: number;
  paymentsCount: number;
  expenses: number;
  net: number;
  queue: QueueTodaySummary;
  statusBreakdown: AppointmentStatusCount[];
  methodTotals: PaymentMethodTotal[];
  daily: DailyActivity[];
};

function periodRange(
  period: ActivityPeriod,
  referenceDate: string,
): {
  startDate: string;
  endDate: string;
  label: string;
} {
  if (period === "day") {
    return {
      startDate: referenceDate,
      endDate: addDaysToIsoDate(referenceDate, 1),
      label: formatIsoDateLong(referenceDate),
    };
  }

  if (period === "week") {
    const day = new Date(`${referenceDate}T00:00:00.000Z`).getUTCDay();
    const startDate = addDaysToIsoDate(referenceDate, -((day + 6) % 7));
    const endDate = addDaysToIsoDate(startDate, 7);
    return {
      startDate,
      endDate,
      label: `du ${formatIsoDateShort(startDate)} au ${formatIsoDateShort(
        addDaysToIsoDate(endDate, -1),
      )}`,
    };
  }

  return {
    startDate: monthStart(referenceDate),
    endDate: monthStart(referenceDate, 1),
    label: monthKeyLabel(referenceDate.slice(0, 7)),
  };
}

/**
 * Activité de la clinique sur une période courte (jour / semaine / mois),
 * utilisée par les filtres du tableau de bord. `referenceDate` permet de
 * choisir une date précise (par défaut aujourd'hui) ; pour la semaine, le
 * détail par jour est renvoyé dans `daily`.
 */
export async function getPeriodActivity(
  period: ActivityPeriod,
  referenceDate?: string,
): Promise<PeriodActivity> {
  const supabase = await createClient();
  const reference = referenceDate && isValidIsoDate(referenceDate) ? referenceDate : todayInDakar();
  const { startDate, endDate, label } = periodRange(period, reference);
  const startIso = `${startDate}T00:00:00.000Z`;
  const endIso = `${endDate}T00:00:00.000Z`;

  const [
    newPatientsResult,
    appointmentsResult,
    consultationsResult,
    paymentsResult,
    expensesResult,
    queueResult,
  ] = await Promise.all([
    supabase
      .from("patients")
      .select("created_at", { count: "exact" })
      .is("deleted_at", null)
      .gte("created_at", startIso)
      .lt("created_at", endIso),
    supabase
      .from("appointments")
      .select("status, service_id, doctor_id, starts_at")
      .is("deleted_at", null)
      .gte("starts_at", startIso)
      .lt("starts_at", endIso),
    supabase
      .from("medical_consultations")
      .select("finalized_at", { count: "exact" })
      .gte("finalized_at", startIso)
      .lt("finalized_at", endIso),
    supabase
      .from("payments")
      .select("amount_xof, method, paid_at")
      .eq("status", "confirmed")
      .gte("paid_at", startIso)
      .lt("paid_at", endIso),
    supabase
      .from("expenses")
      .select("amount_xof, spent_at")
      .gte("spent_at", startDate)
      .lt("spent_at", endDate),
    supabase
      .from("queue_tickets")
      .select("status, ticket_date")
      .gte("ticket_date", startDate)
      .lt("ticket_date", endDate),
  ]);

  const appointments = appointmentsResult.data ?? [];
  const statusCounts = new Map<AppointmentStatus, number>();
  for (const status of APPOINTMENT_STATUSES) {
    statusCounts.set(status, 0);
  }
  for (const appointment of appointments) {
    statusCounts.set(appointment.status, (statusCounts.get(appointment.status) ?? 0) + 1);
  }

  const payments = paymentsResult.data ?? [];
  const methodMap = new Map<PaymentMethod, { total: number; count: number }>();
  for (const method of PAYMENT_METHODS) {
    methodMap.set(method, { total: 0, count: 0 });
  }
  let revenue = 0;
  for (const payment of payments) {
    revenue += payment.amount_xof;
    const entry = methodMap.get(payment.method) ?? { total: 0, count: 0 };
    entry.total += payment.amount_xof;
    entry.count += 1;
    methodMap.set(payment.method, entry);
  }

  const expenseRows = expensesResult.data ?? [];
  const expenses = expenseRows.reduce((sum, expense) => sum + expense.amount_xof, 0);

  const tickets = queueResult.data ?? [];
  const queueCount = (status: QueueTicketStatus) =>
    tickets.filter((ticket) => ticket.status === status).length;

  const daily: DailyActivity[] = [];
  if (period === "week") {
    const dayMap = new Map<string, DailyActivity>();
    for (let index = 0; index < 7; index += 1) {
      const date = addDaysToIsoDate(startDate, index);
      dayMap.set(date, {
        date,
        label: formatIsoDateShort(date),
        newPatients: 0,
        appointments: 0,
        completedAppointments: 0,
        consultations: 0,
        revenue: 0,
        paymentsCount: 0,
        expenses: 0,
        net: 0,
        queueTotal: 0,
      });
    }
    const entryFor = (dateKey: string) => dayMap.get(dateKey);
    for (const patient of newPatientsResult.data ?? []) {
      const entry = entryFor((patient.created_at ?? "").slice(0, 10));
      if (entry) entry.newPatients += 1;
    }
    for (const appointment of appointments) {
      const entry = entryFor((appointment.starts_at ?? "").slice(0, 10));
      if (!entry) continue;
      entry.appointments += 1;
      if (appointment.status === "completed") entry.completedAppointments += 1;
    }
    for (const consultation of consultationsResult.data ?? []) {
      const entry = entryFor((consultation.finalized_at ?? "").slice(0, 10));
      if (entry) entry.consultations += 1;
    }
    for (const payment of payments) {
      const entry = entryFor((payment.paid_at ?? "").slice(0, 10));
      if (!entry) continue;
      entry.revenue += payment.amount_xof;
      entry.paymentsCount += 1;
      entry.net += payment.amount_xof;
    }
    for (const expense of expenseRows) {
      const entry = entryFor((expense.spent_at ?? "").slice(0, 10));
      if (!entry) continue;
      entry.expenses += expense.amount_xof;
      entry.net -= expense.amount_xof;
    }
    for (const ticket of tickets) {
      const entry = entryFor((ticket.ticket_date ?? "").slice(0, 10));
      if (entry) entry.queueTotal += 1;
    }
    daily.push(...dayMap.values());
  }

  return {
    period,
    referenceDate: reference,
    label,
    startDate,
    endDate,
    newPatients: newPatientsResult.count ?? newPatientsResult.data?.length ?? 0,
    appointments: appointments.length,
    completedAppointments: statusCounts.get("completed") ?? 0,
    consultations: consultationsResult.count ?? consultationsResult.data?.length ?? 0,
    revenue,
    paymentsCount: payments.length,
    expenses,
    net: revenue - expenses,
    queue: {
      total: tickets.length,
      waiting: queueCount("waiting"),
      called: queueCount("called"),
      inConsultation: queueCount("in_consultation"),
      completed: queueCount("completed"),
      cancelled: queueCount("cancelled"),
      noShow: queueCount("no_show"),
    },
    statusBreakdown: APPOINTMENT_STATUSES.map((status) => ({
      status,
      count: statusCounts.get(status) ?? 0,
    })),
    methodTotals: PAYMENT_METHODS.map((method) => ({
      method,
      total: methodMap.get(method)?.total ?? 0,
      count: methodMap.get(method)?.count ?? 0,
    })),
    daily,
  };
}

/**
 * Agrégats « consultations finalisées » et « dépenses » pour les rôles qui
 * n'ont pas accès aux lignes détaillées (ex. réception). Le client
 * administrateur contourne la RLS : le filtre `clinic_id` est donc
 * obligatoire pour préserver l'isolation entre cliniques.
 */
export async function getRestrictedActivityTotals(
  period: ActivityPeriod,
  referenceDate: string | undefined,
  clinicId: string,
): Promise<{ consultations: number; expenses: number }> {
  const reference = referenceDate && isValidIsoDate(referenceDate) ? referenceDate : todayInDakar();
  const { startDate, endDate } = periodRange(period, reference);
  const startIso = `${startDate}T00:00:00.000Z`;
  const endIso = `${endDate}T00:00:00.000Z`;
  const supabase = createAdminClient();

  const [consultationsResult, expensesResult] = await Promise.all([
    supabase
      .from("medical_consultations")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", clinicId)
      .gte("finalized_at", startIso)
      .lt("finalized_at", endIso),
    supabase
      .from("expenses")
      .select("amount_xof")
      .eq("clinic_id", clinicId)
      .gte("spent_at", startDate)
      .lt("spent_at", endDate),
  ]);

  return {
    consultations: consultationsResult.count ?? 0,
    expenses: (expensesResult.data ?? []).reduce((sum, expense) => sum + expense.amount_xof, 0),
  };
}

export async function getOutstandingInvoicesSummary(): Promise<{
  total: number;
  openInvoices: number;
}> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("invoices")
    .select("balance_xof")
    .in("status", ["unpaid", "partially_paid"])
    .gt("balance_xof", 0);
  const rows = data ?? [];
  return {
    total: rows.reduce((sum, invoice) => sum + invoice.balance_xof, 0),
    openInvoices: rows.length,
  };
}

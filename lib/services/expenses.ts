import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ExpenseRow } from "@/types/database";

export type ExpenseItem = ExpenseRow & {
  recordedByName: string | null;
};

export async function getExpenses(
  filter: { from?: string; to?: string; category?: string } = {},
): Promise<ExpenseItem[]> {
  const supabase = await createClient();
  let request = supabase
    .from("expenses")
    .select("*")
    .order("spent_at", { ascending: false })
    .limit(200);

  if (filter.from) {
    request = request.gte("spent_at", filter.from);
  }
  if (filter.to) {
    request = request.lte("spent_at", filter.to);
  }
  if (filter.category) {
    request = request.eq("category", filter.category);
  }

  const { data } = await request;
  const rows = data ?? [];
  if (rows.length === 0) {
    return [];
  }

  const userIds = [
    ...new Set(rows.map((row) => row.recorded_by).filter((id): id is string => Boolean(id))),
  ];
  const profilesResult =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, first_name, last_name").in("id", userIds)
      : { data: [] as { id: string; first_name: string; last_name: string }[] };

  const nameById = new Map(
    (profilesResult.data ?? []).map((profile) => [
      profile.id,
      `${profile.first_name} ${profile.last_name}`.trim(),
    ]),
  );

  return rows.map((row) => ({
    ...row,
    recordedByName: row.recorded_by ? (nameById.get(row.recorded_by) ?? null) : null,
  }));
}

export type ExpenseTotals = {
  total: number;
  count: number;
  byCategory: { category: string; total: number; count: number }[];
};

export function summarizeExpenses(items: readonly ExpenseItem[]): ExpenseTotals {
  const byCategory = new Map<string, { total: number; count: number }>();
  let total = 0;
  for (const item of items) {
    total += item.amount_xof;
    const key = item.category?.trim() || "Non classé";
    const entry = byCategory.get(key) ?? { total: 0, count: 0 };
    entry.total += item.amount_xof;
    entry.count += 1;
    byCategory.set(key, entry);
  }

  return {
    total,
    count: items.length,
    byCategory: [...byCategory.entries()]
      .map(([category, entry]) => ({ category, ...entry }))
      .sort((a, b) => b.total - a.total),
  };
}

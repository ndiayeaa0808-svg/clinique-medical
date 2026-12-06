// Helpers des tests d'intégration : accès REST Supabase avec la clé
// publishable et sessions des comptes de démonstration.

export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
export const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const databaseUrl = process.env.DATABASE_URL ?? "";

export const hasSupabase = Boolean(supabaseUrl && anonKey);
export const hasDatabase = Boolean(databaseUrl);

export type DemoSession = {
  access_token: string;
  user: { id: string; email?: string };
};

export async function signIn(email: string, password = "Demo1234!"): Promise<DemoSession> {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${email} : ${data.msg ?? data.message ?? `HTTP ${response.status}`}`);
  }
  return data as DemoSession;
}

export async function rest(
  accessToken: string | null,
  table: string,
  query = "select=*",
): Promise<{ status: number; rows: Record<string, unknown>[] }> {
  const headers: Record<string, string> = { apikey: anonKey };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
  const body = await response.json().catch(() => null);
  return { status: response.status, rows: Array.isArray(body) ? body : [] };
}

export function isDenied(result: { status: number; rows: unknown[] }): boolean {
  return (
    result.status === 401 ||
    result.status === 403 ||
    (result.status === 200 && result.rows.length === 0)
  );
}

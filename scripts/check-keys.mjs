import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !secretKey) {
  console.error("Variables Supabase manquantes dans .env.local.");
  process.exit(1);
}

const anon = createClient(url, anonKey, { auth: { persistSession: false } });
const anonResult = await anon.from("services").select("id").limit(1);
console.log(
  `- Publishable via supabase-js  HTTP ${anonResult.status} — ${
    anonResult.error ? `${anonResult.error.code ?? ""} ${anonResult.error.message}` : "OK"
  }`,
);

const raw = await fetch(`${url}/rest/v1/services?select=id&limit=1`, {
  headers: { apikey: anonKey },
});
console.log(`- Publishable apikey seul     HTTP ${raw.status} — ${(await raw.text()).slice(0, 140)}`);

const admin = createClient(url, secretKey, { auth: { persistSession: false } });
const adminResult = await admin.from("profiles").select("id").limit(1);
console.log(
  `- Secret via supabase-js       HTTP ${adminResult.status} — ${
    adminResult.error ? `${adminResult.error.code ?? ""} ${adminResult.error.message}` : "OK"
  }`,
);

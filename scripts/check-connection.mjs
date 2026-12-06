const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!rawUrl || !anonKey || !secretKey) {
  console.error("Variables Supabase manquantes dans .env.local.");
  process.exit(1);
}

const baseUrl = rawUrl.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");

async function check(label, url, key) {
  try {
    const response = await fetch(url, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });
    const body = await response.text();
    let detail = body.slice(0, 180).replace(/\s+/g, " ");
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === "object") {
        if ("message" in parsed) detail = String(parsed.message);
        else if ("code" in parsed) detail = String(parsed.code);
        else if ("version" in parsed) detail = `version ${parsed.version}`;
      }
    } catch {
      // corps non JSON : on garde l'extrait texte
    }
    console.log(`- ${label.padEnd(28)} HTTP ${response.status} — ${detail}`);
    return response.status;
  } catch (error) {
    console.log(`- ${label.padEnd(28)} ERREUR — ${error instanceof Error ? error.message : error}`);
    return 0;
  }
}

console.log(`Projet : ${baseUrl}`);

await check("Publishable (REST root)", `${baseUrl}/rest/v1/`, anonKey);
await check("Secret (table profiles)", `${baseUrl}/rest/v1/profiles?select=id&limit=1`, secretKey);
await check("Auth settings", `${baseUrl}/auth/v1/settings`, anonKey);
await check("Storage buckets", `${baseUrl}/storage/v1/bucket`, secretKey);

console.log("");
console.log(
  "Rappel : HTTP 404 sur profiles est normal tant que les migrations ne sont pas appliquées.",
);

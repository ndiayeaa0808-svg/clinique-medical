import { spawn } from "node:child_process";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !anonKey || !secretKey) {
  console.error("Variables Supabase manquantes dans .env.local.");
  process.exit(1);
}

const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
const port = Number(process.env.SMOKE_PORT ?? 3100);
const baseUrl = `http://127.0.0.1:${port}`;
const failures = [];

function check(ok, label, detail = "") {
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
}

function isRedirect(result) {
  return result.status === 307 || result.status === 308;
}

async function waitForServer() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // serveur pas encore prêt
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Le serveur n'a pas démarré à temps.");
}

async function get(path, cookie) {
  const response = await fetch(`${baseUrl}${path}`, {
    redirect: "manual",
    headers: cookie ? { Cookie: cookie } : undefined,
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    body: await response.text(),
  };
}

function cookieFor(session) {
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const name = `sb-${projectRef}-auth-token`;
  const encoded = encodeURIComponent(value);
  if (encoded.length <= 3180) return `${name}=${value}`;
  const chunks = [];
  for (let index = 0, offset = 0; offset < encoded.length; index += 1) {
    chunks.push(`${name}.${index}=${encoded.slice(offset, offset + 3180)}`);
    offset += 3180;
  }
  return chunks.join("; ");
}

async function signIn(email) {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "Demo1234!" }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Connexion ${email} impossible : ${data.msg ?? data.message ?? response.status}`);
  }
  return {
    access_token: data.access_token,
    token_type: data.token_type,
    expires_in: data.expires_in,
    expires_at: data.expires_at,
    refresh_token: data.refresh_token,
    user: data.user,
  };
}

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", String(port)],
  {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let serverOutput = "";
server.stdout.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  serverOutput += chunk.toString();
});

try {
  await waitForServer();
  console.log(`Serveur prêt sur ${baseUrl}\n`);

  console.log("— Pages accessibles sans session —");
  for (const route of [
    "/connexion",
    "/mot-de-passe-oublie",
    "/reinitialiser-mot-de-passe",
    "/acces-refuse",
  ]) {
    const result = await get(route);
    check(result.status === 200, `GET ${route}`, String(result.status));
  }

  const health = await get("/api/health");
  let healthOk = false;
  try {
    healthOk = health.status === 200 && JSON.parse(health.body).status === "ok";
  } catch {
    healthOk = false;
  }
  check(healthOk, "GET /api/health", String(health.status));

  console.log("\n— Application privée (deny-by-default) —");
  const root = await get("/");
  check(
    isRedirect(root) && (root.location ?? "").includes("/connexion"),
    "GET / → /connexion",
    `${root.status} ${root.location ?? ""}`,
  );

  for (const route of [
    "/services",
    "/specialites",
    "/equipe",
    "/tarifs",
    "/blog",
    "/contact",
    "/faq",
    "/rendez-vous",
    "/mentions-legales",
    "/confidentialite",
    "/cgu",
    "/inscription",
    "/verifier-email",
    "/patient",
  ]) {
    const result = await get(route);
    check(
      isRedirect(result) && (result.location ?? "").includes("/connexion"),
      `GET ${route} supprimé/protégé`,
      `${result.status} ${result.location ?? ""}`,
    );
  }

  for (const route of [
    "/medecin",
    "/reception",
    "/admin",
    "/admin/patients",
    "/notifications",
  ]) {
    const result = await get(route);
    check(
      isRedirect(result) && (result.location ?? "").includes("/connexion"),
      `GET ${route} protégé`,
      `${result.status} ${result.location ?? ""}`,
    );
  }

  console.log("\n— Comptes du personnel —");
  const accounts = [
    { email: "medecin@demo.clinique", home: "/medecin", foreign: "/reception" },
    { email: "reception@demo.clinique", home: "/reception", foreign: "/medecin" },
    { email: "admin@demo.clinique", home: "/admin", foreign: "/medecin" },
  ];

  for (const account of accounts) {
    const session = await signIn(account.email);
    const cookie = cookieFor(session);
    const home = await get(account.home, cookie);
    check(home.status === 200, `${account.email} → ${account.home}`, String(home.status));

    const foreign = await get(account.foreign, cookie);
    check(
      isRedirect(foreign),
      `${account.email} → ${account.foreign} refusé`,
      `${foreign.status} ${foreign.location ?? ""}`,
    );
  }

  console.log("\n— Compte patient neutralisé —");
  const patientSession = await signIn("patient@demo.clinique");
  const patientCookie = cookieFor(patientSession);
  for (const route of ["/patient", "/medecin", "/admin"]) {
    const result = await get(route, patientCookie);
    check(
      isRedirect(result) && (result.location ?? "").includes("/acces-refuse"),
      `patient → ${route} refusé`,
      `${result.status} ${result.location ?? ""}`,
    );
  }
} catch (error) {
  console.error("\nErreur smoke :", error instanceof Error ? error.message : error);
  failures.push("smoke");
} finally {
  server.kill();
  await new Promise((resolve) => setTimeout(resolve, 800));
  if (failures.length > 0) {
    console.error(`\nÉchecs (${failures.length}) : ${failures.join(", ")}`);
    if (serverOutput.trim()) console.error(`\nSortie serveur :\n${serverOutput.slice(-2000)}`);
    process.exitCode = 1;
  } else {
    console.log("\nTous les contrôles HTTP sont passés.");
  }
}

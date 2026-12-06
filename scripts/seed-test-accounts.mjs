import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BOOK_TEST = process.argv.includes("--book-test");

if (!url || !anonKey || !serviceKey) {
  console.error(
    "Variables Supabase manquantes. Renseignez NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY dans .env.local.",
  );
  process.exit(1);
}

const PASSWORD = "Demo1234!";

const ACCOUNTS = [
  { role: "patient", email: "patient@demo.clinique", firstName: "Aminata", lastName: "Diop" },
  { role: "doctor", email: "medecin@demo.clinique", firstName: "Cheikh", lastName: "Ndiaye" },
  { role: "receptionist", email: "reception@demo.clinique", firstName: "Fatou", lastName: "Sarr" },
  { role: "admin", email: "admin@demo.clinique", firstName: "Moussa", lastName: "Fall" },
];

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function listUsers() {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  return data.users;
}

async function ensureUser(account, existing) {
  const found = existing.find((user) => user.email === account.email);

  if (found) {
    const { error } = await admin.auth.admin.updateUserById(found.id, {
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { first_name: account.firstName, last_name: account.lastName },
    });
    if (error) throw error;
    return found.id;
  }

  const { data, error } = await admin.auth.admin.createUser({
    email: account.email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { first_name: account.firstName, last_name: account.lastName },
  });

  if (error || !data.user) {
    throw error ?? new Error(`Création impossible pour ${account.email}`);
  }

  return data.user.id;
}

async function ensureRole(userId, role) {
  const { error } = await admin
    .from("user_roles")
    .upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
  if (error) throw error;
}

async function ensureDoctor(userId) {
  const { data: specialty, error: specialtyError } = await admin
    .from("medical_specialties")
    .select("id")
    .eq("slug", "medecine-generale")
    .maybeSingle();

  if (specialtyError) throw specialtyError;

  const { data: doctor, error } = await admin
    .from("doctors")
    .upsert(
      {
        profile_id: userId,
        primary_specialty_id: specialty?.id ?? null,
        bio: "Médecin généraliste de démonstration.",
      },
      { onConflict: "profile_id" },
    )
    .select("id")
    .single();

  if (error || !doctor) {
    throw error ?? new Error("Création du praticien impossible");
  }

  const { data: existingSchedules, error: scheduleReadError } = await admin
    .from("doctor_schedules")
    .select("day_of_week")
    .eq("doctor_id", doctor.id);

  if (scheduleReadError) throw scheduleReadError;

  const existingDays = new Set((existingSchedules ?? []).map((row) => row.day_of_week));
  const missingDays = [1, 2, 3, 4, 5].filter((day) => !existingDays.has(day));

  if (missingDays.length > 0) {
    const { error: scheduleError } = await admin.from("doctor_schedules").insert(
      missingDays.map((day) => ({
        doctor_id: doctor.id,
        day_of_week: day,
        start_time: "08:00",
        end_time: "17:00",
        break_start: "12:00",
        break_end: "13:00",
        slot_minutes: 30,
        is_active: true,
      })),
    );

    if (scheduleError) throw scheduleError;
  }

  return doctor.id;
}

async function ensureReceptionist(userId) {
  const { error } = await admin
    .from("receptionists")
    .upsert({ profile_id: userId, is_active: true }, { onConflict: "profile_id" });
  if (error) throw error;
}

function nextWeekdayIso(startOffset = 1) {
  const now = new Date();

  for (let offset = startOffset; offset <= startOffset + 14; offset += 1) {
    const date = new Date(now.getTime() + offset * 86_400_000);
    const iso = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Dakar",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const dayOfWeek = new Date(`${iso}T12:00:00Z`).getUTCDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      return iso;
    }
  }

  throw new Error("Aucun jour ouvré trouvé");
}

async function runBookingTest(doctorId) {
  const patient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: signInError } = await patient.auth.signInWithPassword({
    email: "patient@demo.clinique",
    password: PASSWORD,
  });
  if (signInError) throw signInError;

  const { data: link, error: linkError } = await admin
    .from("doctor_services")
    .select("service_id")
    .eq("doctor_id", doctorId)
    .limit(1)
    .maybeSingle();

  if (linkError) throw linkError;
  if (!link) {
    throw new Error(
      "Aucune prestation associée au praticien. Vérifiez le seed et la spécialité du médecin.",
    );
  }

  const date = nextWeekdayIso();

  const { data: slots, error: slotError } = await patient.rpc("get_available_slots", {
    p_doctor_id: doctorId,
    p_service_id: link.service_id,
    p_date: date,
  });

  if (slotError) throw slotError;
  if (!slots || slots.length === 0) {
    throw new Error(`Aucun créneau disponible le ${date}.`);
  }

  const { data: appointment, error: bookingError } = await patient.rpc("book_appointment", {
    p_doctor_id: doctorId,
    p_service_id: link.service_id,
    p_starts_at: slots[0],
    p_reason: "Réservation automatique de test",
  });

  if (bookingError) throw bookingError;

  const { error: cancelError } = await patient.rpc("cancel_my_appointment", {
    p_appointment_id: appointment.id,
    p_reason: "Test automatique",
  });

  if (cancelError) throw cancelError;

  console.log(
    `- Test réservation : OK (créneau ${slots[0]}, rendez-vous ${appointment.id}, annulation OK)`,
  );
}

async function main() {
  const users = await listUsers();
  const ids = {};

  for (const account of ACCOUNTS) {
    const userId = await ensureUser(account, users);
    await ensureRole(userId, account.role);
    ids[account.role] = userId;
    console.log(`- ${account.role.padEnd(12)} ${account.email}`);
  }

  const doctorId = await ensureDoctor(ids.doctor);
  await ensureReceptionist(ids.receptionist);
  console.log(`- Praticien créé avec planning du lundi au vendredi (08:00–17:00).`);

  const { error: patientCheckError } = await admin
    .from("patients")
    .select("id")
    .eq("profile_id", ids.patient)
    .maybeSingle();
  if (patientCheckError) throw patientCheckError;

  if (BOOK_TEST) {
    await runBookingTest(doctorId);
  }

  console.log("");
  console.log("Comptes de démonstration (mot de passe : Demo1234!) :");
  for (const account of ACCOUNTS) {
    console.log(`- ${account.role.padEnd(12)} ${account.email}`);
  }
}

try {
  await main();
} catch (error) {
  console.error("Échec :", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

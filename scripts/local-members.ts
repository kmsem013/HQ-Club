// Isolated local Supabase only. Never pass admin credentials to browser tests.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
const local = createClient("http://127.0.0.1:54321", process.env.LOCAL_ADMIN!, {
  auth: { persistSession: false },
});
for (const participant of ["Kaio", "Caroline", "Nayra", "Outside"]) {
  const { data, error } = await local.auth.admin.createUser({
    email: participant.toLowerCase() + "@example.test",
    email_confirm: true,
  });
  assert(!error && data.user);
  if (participant !== "Outside")
    await local.from("club_members").insert({ user_id: data.user.id, participant }).throwOnError();
}

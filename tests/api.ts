import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { expand } from "../scripts/validate-catalog.ts";
const local = () =>
  createClient("http://127.0.0.1:54321", process.env.LOCAL_PUBLIC!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const mailbox = "http://127.0.0.1:54324/api/v1/";
async function login(name: string) {
  const db = local(),
    email = name + "@example.com";
  const { error } = await db.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  assert(!error, error?.code ?? error?.message);
  for (let i = 0; i < 30; i++) {
    const inbox = await (await fetch(mailbox + "messages")).json();
    const letter = inbox.messages.find((m: { To: { Address: string }[] }) => m.To[0].Address === email);
    if (letter) {
      const msg = await (await fetch(mailbox + "message/" + letter.ID)).json();
      const token = msg.HTML.match(/[?&]token=([^&"]+)/)?.[1];
      assert(token);
      const result = await db.auth.verifyOtp({ token_hash: token, type: "email" });
      assert(!result.error, result.error?.code ?? result.error?.message);
      return db;
    }
    await wait(500);
  }
  throw Error("Mensagem local ausente");
}
const signup = await local().auth.signUp({email:"unknown@example.com",password:crypto.randomUUID()});
assert.equal(signup.error?.code,"signup_disabled");
const a = await login("kaio"),
  b = await login("caroline"),
  c = await login("nayra"),
  outside = await login("outside");
for (const db of [local(), outside]) {
  for (const table of ["profiles", "comics", "notes", "reading_progress"])
    assert(!(await db.from(table).select("*")).data?.length);
  for (const bucket of ["avatars", "comics", "covers"])
    assert(!(await db.storage.from(bucket).list()).data?.length);
}
const comic_id = expand()[0].id;
for (const db of [a, b, c]) {
  assert.equal((await db.from("comics").select("*")).data?.length, 93);
  const { data: note } = await db
    .from("notes")
    .insert({ comic_id, body: "isolated" })
    .select()
    .single()
    .throwOnError();
  const other = db === a ? b : a;
  assert.equal((await other.from("notes").select().eq("id", note.id)).data?.length, 0);
  await db.from("notes").update({ visibility: "shared" }).eq("id", note.id).throwOnError();
  assert.equal((await other.from("notes").select().eq("id", note.id)).data?.length, 1);
  assert.equal(
    (await other.from("notes").update({ body: "x" }).eq("id", note.id).select()).data?.length,
    0,
  );
  assert.equal((await other.from("notes").delete().eq("id", note.id).select()).data?.length, 0);
  assert((await db.from("notes").update({ user_id: crypto.randomUUID() }).eq("id", note.id)).error);
  assert(
    (await db.storage.from("covers").upload("blocked.webp", new Blob(["x"], { type: "image/webp" })))
      .error,
  );
  await db.from("notes").delete().eq("id", note.id).throwOnError();
}
console.log("API local validada");

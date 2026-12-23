import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
export async function database() {
  const db = new PGlite();
  await db.exec(`create role authenticated;create role anon;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;grant all on storage.objects to anon,authenticated;
 create publication supabase_realtime;`);
  for (const f of [
    "migrations/202612230001_club.sql",
    "migrations/202612230002_replace.sql",
    "seed.sql",
    "seed.sql",
  ])
    await db.exec(fs.readFileSync("supabase/" + f, "utf8"));
  return db;
}
if (process.argv.includes("--types")) {
  const db = await database();
  const { rows } = await db.query<Record<string, string>>(
    "select * from information_schema.columns where table_schema='public'",
  );
  const tables = [...new Set(rows.map((c) => c.table_name))];
  fs.writeFileSync(
    "src/types/db.ts",
    "export type Rows={\n" +
      tables
        .map(
          (t) =>
            t +
            ":{" +
            rows
              .filter((c) => c.table_name === t)
              .map(
                (c) =>
                  c.column_name +
                  ":" +
                  (["integer", "bigint", "numeric"].includes(c.data_type)
                    ? "number"
                    : c.data_type === "boolean"
                      ? "boolean"
                      : "string") +
                  (c.is_nullable === "YES" ? "|null" : ""),
              )
              .join(";") +
            "}",
        )
        .join("\n") +
      "\n}\n",
  );
  await db.close();
}

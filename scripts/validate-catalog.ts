import assert from "node:assert/strict";
import fs from "node:fs";
export const series = {
  A: ["Avengers", "Vingadores", 2012, 44],
  N: ["New Avengers", "Novos Vingadores", 2013, 33],
  I: ["Infinity", "Infinito", 2013, 6],
  S: ["Secret Wars", "Guerras Secretas", 2015, 9],
} as const;
export const arcs = [
  "Tudo Morre / Mundo dos Vingadores",
  "Infinito",
  "As Incursões",
  "Tempo Esgotado",
  "Guerras Secretas",
].map((title, i) => ({ title, id: i + 1, sort_order: i + 1 }));
export function expand() {
  let order = 0;
  const rows = fs
    .readFileSync("SPECIFICATION.md", "utf8")
    .split("```")[1]
    .trim()
    .split("\n")
    .flatMap((line, i) =>
      line
        .split(": ")[1]
        .split(" ")
        .flatMap((token) => {
          const [seriesName, display_series, publication_year, max] =
            series[token[0] as keyof typeof series];
          const [start, end = start] = token.slice(1).split("-").map(Number);
          assert(start >= (token[0] === "S" ? 0 : 1) && end <= max && end >= start);
          return Array.from({ length: end - start + 1 }, (_, j) => {
            const issue_number = String(start + j);
            return {
              id:
                seriesName.toLowerCase().replaceAll(" ", "-") +
                "-" +
                publication_year +
                "-" +
                issue_number.padStart(3, "0"),
              reading_order: ++order,
              series: seriesName,
              display_series,
              publication_year,
              issue_number,
              arc_id: i + 1,
              writer: "Jonathan Hickman",
              title: null,
              file_format: null,
              file_path: null,
              cover_path: null,
              page_count: null,
              checksum: null,
              file_size: null,
              availability: false,
              is_optional: false,
            };
          });
        }),
    );
  assert.equal(rows.length, 93);
  assert.equal(new Set(rows.map((r) => r.id)).size, 93);
  return rows;
}
if (process.argv.includes("--generate")) {
  const seed = [
    ["arcs", arcs],
    ["reading-order", expand()],
  ].map(([name, data]) => {
    fs.writeFileSync("catalog/" + name + ".json", JSON.stringify(data, null, 2));
    const table = name === "arcs" ? "arcs" : "comics";
    const fields = Object.keys((data as object[])[0]).filter(
      (k) =>
        ![
          "file_path",
          "file_format",
          "cover_path",
          "checksum",
          "page_count",
          "file_size",
          "availability",
          "id",
        ].includes(k),
    );
    return (
      "insert into public." +
      table +
      " select * from jsonb_populate_recordset(null::public." +
      table +
      ",$json$" +
      JSON.stringify(data) +
      "$json$) on conflict(id) do update set " +
      fields.map((k) => k + "=excluded." + k).join(",") +
      ";"
    );
  });
  fs.writeFileSync(
    "supabase/seed.sql",
    "begin;\nset constraints all deferred;\n" + seed.join("\n") + "\ncommit;",
  );
}

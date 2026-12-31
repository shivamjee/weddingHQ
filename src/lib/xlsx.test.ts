import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { toXlsx } from "./xlsx";

it("writes a zip that unzip accepts, with text escaped and bought cells styled", () => {
  const dir = mkdtempSync(join(tmpdir(), "xlsx-"));
  try {
    const file = join(dir, "t.xlsx");
    writeFileSync(
      file,
      toXlsx("Gifts", [[{ value: "Nana & Nani <शर्मा>" }, { value: 2, style: "green" }]], [20, 5]),
    );
    // -t checks every entry's CRC and throws on a bad one.
    execFileSync("unzip", ["-t", file]);
    const sheet = execFileSync("unzip", ["-p", file, "xl/worksheets/sheet1.xml"]).toString();
    expect(sheet).toContain("Nana &amp; Nani &lt;शर्मा&gt;");
    expect(sheet).toContain('<c s="2"><v>2</v></c>');
  } finally {
    rmSync(dir, { recursive: true });
  }
});

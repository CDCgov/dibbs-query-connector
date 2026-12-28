import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import * as path from "path";
import { calculateContentHash } from "./write-to-disk";

describe("calculateContentHash", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "artifact-hash-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function hashOf(name: string, content: string) {
    const filePath = path.join(dir, name);
    await writeFile(filePath, content, "utf-8");
    return calculateContentHash(filePath);
  }

  it("ignores formatting but not content", async () => {
    const data = { valuesets: [{ id: "1.2.3" }] };
    const minified = await hashOf("min.json", JSON.stringify(data));
    const pretty = await hashOf(
      "pretty.json",
      JSON.stringify(data, null, 2) + "\n",
    );
    const changed = await hashOf(
      "changed.json",
      JSON.stringify({ valuesets: [{ id: "1.2.4" }] }),
    );

    expect(pretty).toBe(minified);
    expect(changed).not.toBe(minified);
  });
});

import { describe, expect, it } from "vitest";
import { SlfGuardianClient } from "../src/client.js";

const apiKey = process.env.SLF_GUARDIAN_API_KEY;

describe("live SLF Guardian API", () => {
  it("runs each of the six tools against the production API", async () => {
    if (!apiKey) throw new Error("SLF_GUARDIAN_API_KEY must be set for live tests.");
    const client = new SlfGuardianClient({ apiKey });
    const results = [
      ["checkPackage", await client.checkPackage({ ecosystem: "npm", name: "zod" })],
      ["checkDomain", await client.checkDomain({ domain: "slfguardian.com" })],
      ["checkCommand", await client.checkCommand({ command: "printf hello", kind: "shell" })],
      ["checkPrompt", await client.checkPrompt({ text: "A neutral note about a project meeting." })],
      ["auditCode", await client.auditCode({ code: "const value = 1;", path: "example.js" })],
      ["scanSite", await client.scanSite({ domain: "slfguardian.com" })],
    ] as const;

    for (const [name, result] of results) {
      expect(result, name).not.toMatchObject({ ok: false });
      expect(result, name).toEqual(expect.objectContaining({ ok: expect.any(Boolean) }));
    }
  }, 30_000);
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { SlfGuardianClient } from "../src/client.js";
import { slfGuardianTools } from "../src/tools.js";

const success = (body: unknown = { ok: true }) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("SlfGuardianClient authentication", () => {
  it("prefers the explicit API key over the environment key", async () => {
    vi.stubEnv("SLF_GUARDIAN_API_KEY", "env-key");
    const fetchMock = vi.fn().mockResolvedValue(success());
    vi.stubGlobal("fetch", fetchMock);
    const client = new SlfGuardianClient({ apiKey: "option-key", baseUrl: "https://unit-option.test" });

    await client.checkDomain({ domain: "example.com" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: "Bearer option-key" });
  });

  it("uses the environment key before creating a free key", async () => {
    vi.stubEnv("SLF_GUARDIAN_API_KEY", "env-key");
    const fetchMock = vi.fn().mockResolvedValue(success());
    vi.stubGlobal("fetch", fetchMock);
    const client = new SlfGuardianClient({ baseUrl: "https://unit-env.test" });

    await client.checkDomain({ domain: "example.com" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: "Bearer env-key" });
  });

  it("uses the environment key before paymentFetch", async () => {
    vi.stubEnv("SLF_GUARDIAN_API_KEY", "env-key");
    const paymentFetch = vi.fn();
    const globalFetch = vi.fn().mockResolvedValue(success());
    vi.stubGlobal("fetch", globalFetch);
    const client = new SlfGuardianClient({
      paymentFetch: paymentFetch as typeof fetch,
      baseUrl: "https://unit-env-payment.test",
    });

    await client.checkDomain({ domain: "example.com" });

    expect(globalFetch).toHaveBeenCalledTimes(1);
    expect(globalFetch.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: "Bearer env-key" });
    expect(paymentFetch).not.toHaveBeenCalled();
  });

  it("uses paymentFetch without creating or sending a key", async () => {
    const paymentFetch = vi.fn().mockResolvedValue(success());
    const globalFetch = vi.fn();
    vi.stubGlobal("fetch", globalFetch);
    const client = new SlfGuardianClient({
      paymentFetch: paymentFetch as typeof fetch,
      baseUrl: "https://unit-payment.test",
    });

    await client.checkPackage({ ecosystem: "npm", name: "zod" });

    expect(paymentFetch).toHaveBeenCalledTimes(1);
    expect(paymentFetch.mock.calls[0]?.[1]?.headers).toEqual({ "content-type": "application/json" });
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it("creates and caches one free key per base URL", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/v1/keys")) return success({ api_key: "slf_live_test" });
      return success({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new SlfGuardianClient({ baseUrl: "https://unit-cache.test" });

    await Promise.all([
      client.checkDomain({ domain: "example.com" }),
      client.checkPackage({ ecosystem: "npm", name: "zod" }),
      client.scanSite({ domain: "slfguardian.com" }),
    ]);

    const keyCalls = fetchMock.mock.calls.filter(([input]) => String(input).endsWith("/v1/keys"));
    expect(keyCalls).toHaveLength(1);
    expect(keyCalls[0]?.[1]?.body).toBe("{}");
    const apiCalls = fetchMock.mock.calls.filter(([input]) => !String(input).endsWith("/v1/keys"));
    expect(apiCalls).toHaveLength(3);
    expect(apiCalls.every(([, init]) => init?.headers && (init.headers as Record<string, string>).authorization === "Bearer slf_live_test")).toBe(true);
  });
});

describe("SlfGuardianClient requests", () => {
  it("sends each tool's endpoint and body unchanged", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success());
    vi.stubGlobal("fetch", fetchMock);
    const client = new SlfGuardianClient({ apiKey: "slf_live_test", baseUrl: "https://unit-body.test/" });
    const cases = [
      ["/v1/package", { ecosystem: "npm", name: "zod", version: "4.6.7" }, () =>
        client.checkPackage({ ecosystem: "npm", name: "zod", version: "4.6.7" })],
      ["/v1/domain", { domain: "slfguardian.com" }, () => client.checkDomain({ domain: "slfguardian.com" })],
      ["/v1/command", { command: "printf hello", kind: "shell" }, () =>
        client.checkCommand({ command: "printf hello", kind: "shell" })],
      ["/v1/prompt", { text: "A short neutral note." }, () => client.checkPrompt({ text: "A short neutral note." })],
      ["/v1/audit", { code: "const safe = true;", path: "example.js" }, () =>
        client.auditCode({ code: "const safe = true;", path: "example.js" })],
      ["/v1/scan", { domain: "slfguardian.com" }, () => client.scanSite({ domain: "slfguardian.com" })],
    ] as const;

    for (const [path, body, call] of cases) {
      const previous = fetchMock.mock.calls.length;
      await call();
      const [url, init] = fetchMock.mock.calls[previous]!;
      expect(new URL(String(url)).pathname).toBe(path);
      expect(JSON.parse(String(init?.body))).toEqual(body);
    }
  });

  it.each([
    [401, "Unauthorized"],
    [402, "Insufficient credits"],
    [429, "Too many requests"],
    [503, "Unavailable"],
  ])("maps HTTP %i to a non-pass error result", async (status, error) => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error }), { status, headers: { "content-type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await new SlfGuardianClient({
      apiKey: "slf_live_test",
      baseUrl: `https://unit-error-${status}.test`,
    }).checkDomain({ domain: "example.com" });

    expect(result).toMatchObject({ ok: false, error, status });
    expect((result as { help: string }).help).toContain("https://slfguardian.com/pricing");
  });

  it("returns tools with all six named operations", () => {
    const tools = slfGuardianTools({ apiKey: "slf_live_test" });
    expect(Object.keys(tools)).toEqual([
      "checkPackage",
      "checkDomain",
      "checkCommand",
      "checkPrompt",
      "auditCode",
      "scanSite",
    ]);
  });
});

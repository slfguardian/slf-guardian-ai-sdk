# @slfguardian/ai-sdk

Pre-action security checks for the Vercel AI SDK. The package exposes six tools: package, domain, command, prompt-injection, code-audit, and passive site-scan checks.

## Install

```sh
npm install @slfguardian/ai-sdk ai zod
```

Set `SLF_GUARDIAN_API_KEY` in the agent process. A free key includes 500 checks per month and can be created without signup:

```sh
curl -X POST https://slfguardian.com/v1/keys \
  -H 'Content-Type: application/json' \
  -d '{}'
```

For payment-per-call, pass an x402-enabled `paymentFetch` instead of an API key. Key selection order is `options.apiKey`, `SLF_GUARDIAN_API_KEY`, `paymentFetch`, then one lazily-created free key cached by the process.

## `generateText` example

```ts
import { generateText, stepCountIs } from "ai";
import { createGroq } from "@ai-sdk/groq";
import { slfGuardianTools } from "@slfguardian/ai-sdk";

const { text } = await generateText({
  model: createGroq()("openai/gpt-oss-20b"),
  prompt: "Before recommending zod, check the npm package and summarize the result.",
  tools: slfGuardianTools(),
  stopWhen: stepCountIs(2),
});

console.log(text);
```

The model needs `GROQ_API_KEY`; the tools use `SLF_GUARDIAN_API_KEY` unless configured with a different auth option.

## Tools and prices

| Tool | API check | Price per call |
| --- | --- | ---: |
| `checkPackage` | npm or PyPI package safety | $0.005 |
| `checkDomain` | domain trust and DNS | $0.01 |
| `checkCommand` | shell or SQL command risk | $0.01 |
| `checkPrompt` | prompt-injection indicators | $0.01 |
| `auditCode` | static source audit | $0.05 |
| `scanSite` | passive website scan | $0.02 |

Prices are x402 pay-per-call prices in USDC on Base for successful paid calls. Free API keys include 500 checks per month; monthly card plans via Polar are Starter ($9/month, 2,000 checks — [subscribe](https://buy.polar.sh/polar_cl_HrAM4nYxKI1GIO4cCxioS6yPQVaPfHAQ2UNGB4P5xaC)) and Team ($19/month, 10,000 checks — [subscribe](https://buy.polar.sh/polar_cl_nvGicOsZUjkHvuWJ5ZRe5IHUa8XXsosIMmpL713ZAEc)), or extra checks at 0.01 USD each prepaid. One key can be used with the Security API, MCP server and [Package Guard](https://slfguardian.com/package-guard). Each product has its own monthly quota of checks. See [API plans and limits](https://slfguardian.com/api).

## Individual tools

```ts
import { checkPackage, SlfGuardianClient } from "@slfguardian/ai-sdk";

const tools = {
  checkPackage: checkPackage({ apiKey: process.env.SLF_GUARDIAN_API_KEY }),
};
const client = new SlfGuardianClient();
const result = await client.checkPackage({ ecosystem: "npm", name: "zod" });
```

HTTP errors are returned as `{ ok: false, error, status, help }`; they are not converted into successful check results or thrown from tool execution.

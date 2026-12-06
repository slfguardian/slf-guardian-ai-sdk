import { createGroq } from "@ai-sdk/groq";
import { generateText, stepCountIs } from "ai";
import { checkPackage } from "../src/index.js";

if (!process.env.SLF_GUARDIAN_API_KEY) {
  throw new Error("SLF_GUARDIAN_API_KEY must be set for the API tool call.");
}
if (!process.env.GROQ_API_KEY) {
  throw new Error("GROQ_API_KEY must be set for the model call.");
}

const result = await generateText({
  model: createGroq()("openai/gpt-oss-20b"),
  prompt:
    "Use the checkPackage tool to inspect the npm package zod. Wait for the tool result, then summarize it briefly.",
  tools: { checkPackage: checkPackage({ apiKey: process.env.SLF_GUARDIAN_API_KEY }) },
  stopWhen: stepCountIs(2),
});

const packageResult = result.toolResults.find((item) => item.toolName === "checkPackage");
if (!packageResult) throw new Error("The model did not call checkPackage.");
if (
  packageResult.output &&
  typeof packageResult.output === "object" &&
  "ok" in packageResult.output &&
  packageResult.output.ok === false
) {
  throw new Error("The API tool call failed.");
}

console.log(
  JSON.stringify(
    {
      finishReason: result.finishReason,
      toolCalls: result.toolCalls.map(({ toolName, input }) => ({ toolName, input })),
      toolResult: packageResult.output,
      text: result.text,
    },
    null,
    2,
  ),
);

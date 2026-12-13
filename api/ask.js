// Bloom AI tutor endpoint: the page sends a prompt, this calls Claude with the
// owner's API key (kept on the server, never sent to the browser).
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the host's environment variables
const MODEL = "claude-opus-5-5";
const EFFORT = { quick: "low", default: "medium" };
const MAX_PROMPT_CHARS = 80000;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const pass = process.env.BLOOM_PASSWORD;
  if (pass && req.headers["x-bloom-pass"] !== pass) {
    return res.status(401).json({ code: "not_granted", error: "Wrong password" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const prompt = String(body.prompt || "");
  if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
    return res.status(400).json({ code: "other", error: "Prompt missing or too long" });
  }

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: EFFORT[body.tier] || "medium" },
      messages: [{ role: "user", content: prompt }],
    });
    if (response.stop_reason === "refusal") {
      return res.status(422).json({ code: "refusal", error: "The tutor couldn't answer that." });
    }
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
    return res.status(200).json({ text });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ code: "rate_limited", error: "Too many requests" });
    }
    if (err instanceof Anthropic.AuthenticationError) {
      return res.status(500).json({ code: "other", error: "Server API key is missing or wrong" });
    }
    if (err instanceof Anthropic.APIError) {
      return res.status(502).json({ code: "other", error: err.message });
    }
    return res.status(500).json({ code: "other", error: "Unexpected error" });
  }
}

import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { provider, apiKey } = await req.json();

    if (!provider || !apiKey) {
      return NextResponse.json(
        { valid: false, error: "Missing provider or apiKey" },
        { status: 400 }
      );
    }

    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      
      if (res.ok) {
        return NextResponse.json({ valid: true });
      }
      
      const errorData = await res.json().catch(() => ({}));
      return NextResponse.json({
        valid: false,
        error: errorData?.error?.message || "Invalid API key",
      });
    }

    if (provider === "google") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
      );
      
      if (res.ok) {
        return NextResponse.json({ valid: true });
      }
      
      const errorData = await res.json().catch(() => ({}));
      return NextResponse.json({
        valid: false,
        error: errorData?.error?.message || "Invalid API key",
      });
    }

    if (provider === "anthropic") {
      // Anthropic doesn't have a models endpoint, so we make a minimal messages request
      // Using a tiny test message to validate the key
      console.log("[validate-key] Validating Anthropic key with model: claude-haiku-4-5-20251001");
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 1,
          messages: [{ role: "user", content: "Hi" }],
        }),
      });
      
      if (res.ok) {
        console.log("[validate-key] Anthropic key validated successfully");
        return NextResponse.json({ valid: true });
      }
      
      const errorData = await res.json().catch(() => ({}));
      console.log("[validate-key] Anthropic validation failed:", JSON.stringify(errorData));
      // Anthropic returns authentication errors with type "error"
      return NextResponse.json({
        valid: false,
        error: errorData?.error?.message || "Invalid API key",
      });
    }

    return NextResponse.json(
      { valid: false, error: "Unknown provider" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[validate-key] Error:", error);
    return NextResponse.json(
      { valid: false, error: "Validation failed" },
      { status: 500 }
    );
  }
}

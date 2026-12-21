import {
  CommandParser,
  parseCommandLine,
  sanitizeInput,
} from "./command-parser";
import type {
  AITerminalRequest,
  CommandContext,
  CommandHandler,
  CommandResult,
  CommandRouter,
} from "./types";

/**
 * Generate a local deterministic CLI response when network/API uplink is unreachable.
 */
function getOfflineCyberpunkResponse(prompt: string): string {
  const lower = prompt.toLowerCase();

  if (
    lower.includes("hack") ||
    lower.includes("sudo") ||
    lower.includes("root") ||
    lower.includes("rm -rf")
  ) {
    return [
      "[DENIED] Read-only session. Elevated privileges are disabled.",
    ].join("\n");
  }

  if (
    lower.includes("hire") ||
    lower.includes("job") ||
    lower.includes("work") ||
    lower.includes("contact")
  ) {
    return [
      "Candidate: Anothai Vichapaiboon (Software Engineer)",
      "Experience: RawinLab Co-op (Jun-Oct 2026), Junior SE (Jun 2025)",
      "Email:     contact.anothai.v@gmail.com",
      "GitHub:    https://github.com/TaiChi112",
    ].join("\n");
  }

  if (
    lower.includes("ai") ||
    lower.includes("mcp") ||
    lower.includes("agent") ||
    lower.includes("rag")
  ) {
    return [
      "Selected MCP & agentic systems:",
      "Personal Data Center, SME Ops MCP, Google Drive SSOT MCP, PingToMe.",
      "Run 'projects' for the full case study list.",
    ].join("\n");
  }

  if (
    lower.includes("hello") ||
    lower.includes("hi") ||
    lower.includes("hey")
  ) {
    return [
      "taichi112.works engineering CLI ready.",
      "Run 'help' to inspect available commands.",
    ].join("\n");
  }

  return [
    `Query received: "${prompt}"`,
    "Offline mode active for taichi112.works.",
    "Stack: TypeScript, Bun, Next.js, Elysia, PostgreSQL, SQLite (WAL + FTS5), MCP, Docker.",
    "Run 'help' or 'projects' for structured details.",
  ].join("\n");
}

/**
 * Hybrid Command Router implementation.
 * Dispatches static UNIX-like commands locally with zero latency,
 * and streams freeform AI conversational queries to /api/terminal.
 */
export class HybridCommandRouter implements CommandRouter {
  private parser: CommandParser;

  constructor(parser: CommandParser = new CommandParser()) {
    this.parser = parser;
  }

  public register(handler: CommandHandler): void {
    this.parser.register(handler);
  }

  public unregister(name: string): void {
    this.parser.unregister(name);
  }

  public getRegisteredCommands(): CommandHandler[] {
    return this.parser.getRegisteredCommands();
  }

  public async route(
    rawInput: string,
    context: CommandContext,
  ): Promise<CommandResult> {
    const validation = sanitizeInput(rawInput);
    if (!validation.isValid) {
      return {
        output: `[SECURITY AUDIT] Command rejected: ${validation.rejectionReason}`,
        isError: true,
      };
    }

    const cleaned = validation.sanitized;
    if (!cleaned) {
      return { output: "" };
    }

    const command = parseCommandLine(cleaned);

    // 1. Static Command Local Execution (Zero-Latency)
    if (this.parser.hasCommand(command.name)) {
      const result = await this.parser.execute(command, context);
      if (result) {
        return result;
      }
    }

    // 2. Natural Language / AI Query Dispatch to /api/terminal
    const streamItemId = `ai-stream-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const payload: AITerminalRequest = {
      prompt: cleaned,
      currentPath: context.state.currentPath || "~",
      historySnapshot: context.state.history.slice(-6).map((item) => ({
        role: item.type === "input" ? "user" : "assistant",
        content: item.content,
      })),
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const response = await fetch("/api/terminal", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`API returned HTTP status ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        const text = await response.text();
        return {
          output: text || getOfflineCyberpunkResponse(cleaned),
        };
      }

      // Initialize streaming entry in history
      let accumulated = "";
      const decoder = new TextDecoder();

      context.setHistory((prev) => [
        ...prev,
        {
          id: streamItemId,
          type: "output",
          content: "",
          timestamp: Date.now(),
          isStreaming: true,
        },
      ]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        accumulated += chunk;

        context.setHistory((prev) =>
          prev.map((item) =>
            item.id === streamItemId
              ? { ...item, content: accumulated, isStreaming: true }
              : item,
          ),
        );
      }

      // Mark streaming complete
      context.setHistory((prev) =>
        prev.map((item) =>
          item.id === streamItemId
            ? { ...item, content: accumulated, isStreaming: false }
            : item,
        ),
      );

      return {
        output: accumulated,
        isStreaming: false,
      };
    } catch {
      // 3. Resilient Fallback: Offline deterministic CLI response
      const fallbackOutput = getOfflineCyberpunkResponse(cleaned);
      return {
        output: fallbackOutput,
        isError: false,
      };
    }
  }
}

/**
 * Factory helper to construct a new hybrid command router.
 */
export function createCommandRouter(): CommandRouter {
  return new HybridCommandRouter();
}

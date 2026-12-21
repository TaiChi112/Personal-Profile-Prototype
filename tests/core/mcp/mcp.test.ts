import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { prisma } from "../../../lib/prisma";

interface TextContentItem {
  type: string;
  text: string;
}

function getFirstTextContent(result: Record<string, unknown>): TextContentItem {
  const items = Array.isArray(result.content) ? (result.content as TextContentItem[]) : [];
  const first = items[0];
  if (!first) {
    throw new Error("Expected at least one content item from MCP tool response");
  }
  return first;
}

describe("MCP Server Integration", () => {
  let client: Client;
  let transport: StdioClientTransport;
  const testEmail = `mcp-test-${Date.now()}@example.com`;
  let kanbanTaskId = "";

  beforeAll(async () => {
    await prisma.user.upsert({
      where: { email: testEmail },
      update: {},
      create: {
        email: testEmail,
        name: "MCP Test User",
        role: "viewer",
      },
    });

    transport = new StdioClientTransport({
      command: "bun",
      args: ["scripts/mcp/mcp-server.ts"],
    });
    client = new Client(
      { name: "mcp-test-client", version: "1.0.0" },
      { capabilities: {} }
    );
    await client.connect(transport);
  });

  afterAll(async () => {
    await client.close();
    await prisma.financeTransaction.deleteMany({ where: { user: { email: testEmail } } });
    await prisma.kanbanTask.deleteMany({ where: { user: { email: testEmail } } });
    await prisma.user.deleteMany({ where: { email: testEmail } });
  });

  it("should add a transaction via MCP tool", async () => {
    const result = await client.callTool({
      name: "add_transaction",
      arguments: {
        userEmail: testEmail,
        amount: 500,
        label: "Groceries",
        type: "expense",
      },
    });

    const first = getFirstTextContent(result);
    expect(first.type).toBe("text");
    const parsed = JSON.parse(first.text) as { amount: number; label: string };
    expect(parsed.amount).toBe(500);
    expect(parsed.label).toBe("Groceries");
  });

  it("should get financial summary via MCP tool", async () => {
    const result = await client.callTool({
      name: "get_financial_summary",
      arguments: { userEmail: testEmail },
    });

    const first = getFirstTextContent(result);
    expect(first.type).toBe("text");
    const parsed = JSON.parse(first.text) as Array<{ label: string; _sum: { amount: number } }>;

    const groceries = parsed.find((p) => p.label === "Groceries");
    expect(groceries).toBeDefined();
    expect(groceries?._sum.amount).toBe(500);
  });

  it("should add a kanban task via MCP tool", async () => {
    const result = await client.callTool({
      name: "add_kanban_task",
      arguments: {
        userEmail: testEmail,
        title: "Test Kanban Task",
        status: "todo",
      },
    });

    const first = getFirstTextContent(result);
    expect(first.type).toBe("text");
    const parsed = JSON.parse(first.text) as { id: string; title: string; status: string };
    expect(parsed.title).toBe("Test Kanban Task");
    expect(parsed.status).toBe("todo");
    kanbanTaskId = parsed.id;
  });

  it("should get kanban tasks via MCP tool", async () => {
    const result = await client.callTool({
      name: "get_kanban_tasks",
      arguments: { userEmail: testEmail },
    });

    const first = getFirstTextContent(result);
    expect(first.type).toBe("text");
    const parsed = JSON.parse(first.text) as Array<{ id: string; title: string }>;
    const task = parsed.find((t) => t.id === kanbanTaskId);
    expect(task).toBeDefined();
    expect(task?.title).toBe("Test Kanban Task");
  });

  it("should update kanban task status via MCP tool", async () => {
    const result = await client.callTool({
      name: "update_kanban_status",
      arguments: {
        userEmail: testEmail,
        taskId: kanbanTaskId,
        status: "in-progress",
      },
    });

    const first = getFirstTextContent(result);
    expect(first.type).toBe("text");
    const parsed = JSON.parse(first.text) as { id: string; status: string };
    expect(parsed.id).toBe(kanbanTaskId);
    expect(parsed.status).toBe("in-progress");
  });
});

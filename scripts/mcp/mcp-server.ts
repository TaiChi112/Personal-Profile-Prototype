import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma";

const UpdateKanbanStatusArgsSchema = z.object({
  userEmail: z.string().trim().email("Valid userEmail is required"),
  taskId: z.string().trim().min(1, "taskId is required").max(128),
  status: z.string().trim().min(1, "status is required").max(64),
});

export interface KanbanStatusStore {
  findUserByEmail: (email: string) => Promise<{ id: string } | null>;
  updateTaskForUser: (params: {
    id: string;
    userId: string;
    status: string;
  }) => Promise<unknown>;
}

const defaultKanbanStore: KanbanStatusStore = {
  findUserByEmail: (email) =>
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
  updateTaskForUser: ({ id, userId, status }) =>
    prisma.kanbanTask.update({
      where: { id, userId },
      data: { status },
    }),
};

/**
 * Updates a kanban task status strictly scoped to the authenticated user's
 * ownership (`where: { id, userId }`) to prevent cross-user IDOR mutations.
 */
export async function updateKanbanStatusForUser(
  rawArgs: Record<string, unknown>,
  store: KanbanStatusStore = defaultKanbanStore,
): Promise<unknown> {
  const parsed = UpdateKanbanStatusArgsSchema.safeParse(rawArgs);
  if (!parsed.success) {
    throw new Error(
      `Invalid update_kanban_status arguments: ${parsed.error.issues.map((i) => i.message).join("; ")}`,
    );
  }

  const user = await store.findUserByEmail(parsed.data.userEmail);
  if (!user) {
    throw new Error("User not found");
  }

  return store.updateTaskForUser({
    id: parsed.data.taskId,
    userId: user.id,
    status: parsed.data.status,
  });
}

const server = new Server(
  { name: "financeflow-db", version: "1.0.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "get_financial_summary",
      description: "Get total expenses grouped by label for a specific user.",
      inputSchema: {
        type: "object",
        properties: {
          userEmail: { type: "string" },
        },
        required: ["userEmail"],
      },
    },
    {
      name: "add_transaction",
      description: "Add a financial transaction.",
      inputSchema: {
        type: "object",
        properties: {
          userEmail: { type: "string" },
          amount: { type: "number" },
          label: { type: "string" },
          type: { type: "string", enum: ["income", "expense"] },
        },
        required: ["userEmail", "amount", "label", "type"],
      },
    },
    {
      name: "get_kanban_tasks",
      description: "Get all kanban tasks for a specific user.",
      inputSchema: {
        type: "object",
        properties: {
          userEmail: { type: "string" },
        },
        required: ["userEmail"],
      },
    },
    {
      name: "add_kanban_task",
      description: "Add a kanban task.",
      inputSchema: {
        type: "object",
        properties: {
          userEmail: { type: "string" },
          title: { type: "string" },
        },
        required: ["userEmail", "title"],
      },
    },
    {
      name: "update_kanban_status",
      description: "Update the status of a kanban task.",
      inputSchema: {
        type: "object",
        properties: {
          userEmail: { type: "string" },
          taskId: { type: "string" },
          status: { type: "string" },
        },
        required: ["userEmail", "taskId", "status"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: rawArgs } = request.params;
  const args: Record<string, unknown> = rawArgs ?? {};

  if (name === "get_financial_summary") {
    const user = await prisma.user.findUnique({
      where: { email: String(args.userEmail) },
    });
    if (!user) {
      throw new Error("User not found");
    }

    const summary = await prisma.financeTransaction.groupBy({
      by: ["label"],
      where: { userId: user.id, type: "expense" },
      _sum: { amount: true },
    });

    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
    };
  }

  if (name === "add_transaction") {
    const user = await prisma.user.findUnique({
      where: { email: String(args.userEmail) },
    });
    if (!user) {
      throw new Error("User not found");
    }

    const tx = await prisma.financeTransaction.create({
      data: {
        userId: user.id,
        amount: Number(args.amount),
        label: String(args.label),
        type: String(args.type),
      },
    });

    return {
      content: [{ type: "text", text: JSON.stringify(tx, null, 2) }],
    };
  }

  if (name === "get_kanban_tasks") {
    const user = await prisma.user.findUnique({
      where: { email: String(args.userEmail) },
    });
    if (!user) {
      throw new Error("User not found");
    }

    const tasks = await prisma.kanbanTask.findMany({
      where: { userId: user.id },
    });

    return {
      content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }],
    };
  }

  if (name === "add_kanban_task") {
    const user = await prisma.user.findUnique({
      where: { email: String(args.userEmail) },
    });
    if (!user) {
      throw new Error("User not found");
    }

    const task = await prisma.kanbanTask.create({
      data: {
        userId: user.id,
        title: String(args.title),
        status: "todo",
      },
    });

    return {
      content: [{ type: "text", text: JSON.stringify(task, null, 2) }],
    };
  }

  if (name === "update_kanban_status") {
    const task = await updateKanbanStatusForUser(args);

    return {
      content: [{ type: "text", text: JSON.stringify(task, null, 2) }],
    };
  }

  throw new Error(`Tool not found: ${name}`);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("FinanceFlow MCP Server running on stdio");
}

if (import.meta.main) {
  main().catch(console.error);
}

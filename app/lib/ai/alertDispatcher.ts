import { createHmac } from "node:crypto";
import {
  type AiBridgeAlertChannel,
  type AiBridgeAlertSeverity,
  type AiBridgeAlertStatus,
  type AiBridgeAlertType,
  getAiBridgeAlertingPolicy,
} from "@/app/lib/ai/healthContract";
import {
  type BridgeStateStore,
  getBridgeStateStore,
  sanitizeAuditDetail,
} from "@/app/lib/ai/stateStore";

const ALERT_HTTP_TIMEOUT_MS = 3_000;

export interface AiBridgeAlertPayload {
  id: string;
  timestamp: string;
  alertType: AiBridgeAlertType;
  severity: AiBridgeAlertSeverity;
  routeKey: string;
  summary: string;
  tokensUsed?: number;
  estimatedCostUsd?: number;
  actor?: string;
}

export interface NotifyBridgeAlertInput {
  alertType: AiBridgeAlertType;
  severity: AiBridgeAlertSeverity;
  routeKey: string;
  summary: string;
  dedupKey?: string;
  cooldownMs?: number;
  bypassCooldown?: boolean;
  tokensUsed?: number;
  estimatedCostUsd?: number;
  actor?: string;
}

export interface DispatchBridgeAlertResult {
  delivered: boolean;
  suppressed: boolean;
  dedupKey: string;
  channels: AiBridgeAlertChannel[];
  deliveredChannels: AiBridgeAlertChannel[];
  failedChannels: AiBridgeAlertChannel[];
  payload: AiBridgeAlertPayload;
}

export interface AiBridgeAlertTransport {
  readonly channel: AiBridgeAlertChannel;
  readonly name: string;
  send(payload: AiBridgeAlertPayload): Promise<void>;
}

async function postJsonWithTimeout(
  url: string,
  body: unknown,
  headers?: Record<string, string>,
  timeoutMs = ALERT_HTTP_TIMEOUT_MS,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(headers ?? {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(
        `Alert HTTP delivery failed with status ${response.status}`,
      );
    }
  } finally {
    clearTimeout(timer);
  }
}

function formatPlainAlertText(payload: AiBridgeAlertPayload): string {
  const parts = [
    `[AI Bridge Alert][${payload.severity}] ${payload.alertType} (${payload.routeKey})`,
    payload.summary,
  ];
  if (typeof payload.tokensUsed === "number") {
    parts.push(`Tokens: ${payload.tokensUsed}`);
  }
  if (typeof payload.estimatedCostUsd === "number") {
    parts.push(`Estimated Cost: $${payload.estimatedCostUsd.toFixed(6)}`);
  }
  parts.push(`Timestamp: ${payload.timestamp}`);
  return parts.join(" | ");
}

export class WebhookAlertTransport implements AiBridgeAlertTransport {
  readonly channel: AiBridgeAlertChannel = "webhook";
  readonly name = "webhook";

  constructor(
    private readonly url: string,
    private readonly secret?: string,
  ) {}

  async send(payload: AiBridgeAlertPayload): Promise<void> {
    const headers: Record<string, string> = {};
    if (this.secret && this.secret.trim().length > 0) {
      const signature = createHmac("sha256", this.secret.trim())
        .update(JSON.stringify(payload))
        .digest("hex");
      headers["x-ai-bridge-signature"] = `sha256=${signature}`;
    }
    await postJsonWithTimeout(this.url, payload, headers);
  }
}

export class SlackWebhookTransport implements AiBridgeAlertTransport {
  readonly channel: AiBridgeAlertChannel = "slack";
  readonly name = "slack";

  constructor(private readonly webhookUrl: string) {}

  async send(payload: AiBridgeAlertPayload): Promise<void> {
    await postJsonWithTimeout(this.webhookUrl, {
      text: formatPlainAlertText(payload),
    });
  }
}

export class LinePushAlertTransport implements AiBridgeAlertTransport {
  readonly channel: AiBridgeAlertChannel = "line";
  readonly name = "line";

  constructor(
    private readonly channelAccessToken: string,
    private readonly targetId: string,
  ) {}

  async send(payload: AiBridgeAlertPayload): Promise<void> {
    await postJsonWithTimeout(
      "https://api.line.me/v2/bot/message/push",
      {
        to: this.targetId,
        messages: [
          {
            type: "text",
            text: formatPlainAlertText(payload).slice(0, 1000),
          },
        ],
      },
      {
        Authorization: `Bearer ${this.channelAccessToken}`,
      },
    );
  }
}

export class MemoryAlertTransport implements AiBridgeAlertTransport {
  readonly channel: AiBridgeAlertChannel;
  readonly name: string;
  readonly sentPayloads: AiBridgeAlertPayload[] = [];
  private shouldFailMessage: string | null = null;

  constructor(options?: {
    channel?: AiBridgeAlertChannel;
    name?: string;
    failMessage?: string;
  }) {
    this.channel = options?.channel ?? "webhook";
    this.name = options?.name ?? "memory-alert";
    this.shouldFailMessage = options?.failMessage ?? null;
  }

  setFailure(message: string | null): void {
    this.shouldFailMessage = message;
  }

  clear(): void {
    this.sentPayloads.length = 0;
  }

  async send(payload: AiBridgeAlertPayload): Promise<void> {
    if (this.shouldFailMessage) {
      throw new Error(this.shouldFailMessage);
    }
    this.sentPayloads.push(payload);
  }
}

export class NoopAlertTransport implements AiBridgeAlertTransport {
  readonly channel: AiBridgeAlertChannel = "noop";
  readonly name = "noop";

  async send(): Promise<void> {
    // Intentional fail-open no-op when no external channel is configured.
  }
}

export function createDefaultAlertTransports(): AiBridgeAlertTransport[] {
  const transports: AiBridgeAlertTransport[] = [];
  const webhookUrl = process.env.AI_BRIDGE_ALERT_WEBHOOK_URL?.trim() ?? "";
  const webhookSecret = process.env.AI_BRIDGE_ALERT_SECRET?.trim() ?? "";
  const slackUrl = process.env.SLACK_WEBHOOK_URL?.trim() ?? "";
  const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() ?? "";
  const lineTarget = process.env.AI_BRIDGE_ALERT_LINE_TO?.trim() ?? "";

  if (webhookUrl) {
    transports.push(new WebhookAlertTransport(webhookUrl, webhookSecret));
  }
  if (slackUrl) {
    transports.push(new SlackWebhookTransport(slackUrl));
  }
  if (lineToken && lineTarget) {
    transports.push(new LinePushAlertTransport(lineToken, lineTarget));
  }

  if (transports.length === 0) {
    transports.push(new NoopAlertTransport());
  }
  return transports;
}

export class AiBridgeAlertDispatcher {
  private dispatchedCount = 0;
  private suppressedByCooldownCount = 0;
  private lastAlertAt: string | null = null;

  constructor(
    private readonly transports: AiBridgeAlertTransport[] = createDefaultAlertTransports(),
    private readonly storeProvider: () => BridgeStateStore = getBridgeStateStore,
  ) {}

  getChannels(): AiBridgeAlertChannel[] {
    return Array.from(new Set(this.transports.map((item) => item.channel)));
  }

  isEnabled(): boolean {
    return this.transports.some((item) => item.channel !== "noop");
  }

  getStatus(): AiBridgeAlertStatus {
    const policy = getAiBridgeAlertingPolicy();
    return {
      enabled: this.isEnabled(),
      channels: this.getChannels(),
      cooldownMs: policy.cooldownMs,
      warningThresholdPct: policy.warningThresholdPct,
      retentionDays: policy.retentionDays,
      dispatchedCount: this.dispatchedCount,
      suppressedByCooldownCount: this.suppressedByCooldownCount,
      lastAlertAt: this.lastAlertAt,
    };
  }

  resetStats(): void {
    this.dispatchedCount = 0;
    this.suppressedByCooldownCount = 0;
    this.lastAlertAt = null;
  }

  async notify(
    input: NotifyBridgeAlertInput,
  ): Promise<DispatchBridgeAlertResult> {
    const policy = getAiBridgeAlertingPolicy();
    const dedupKey = input.dedupKey ?? `${input.alertType}:${input.routeKey}`;
    const safeSummary =
      sanitizeAuditDetail(input.summary) ??
      `${input.alertType} (${input.routeKey})`;
    const safeActor = input.actor
      ? sanitizeAuditDetail(input.actor)
      : undefined;
    const payload: AiBridgeAlertPayload = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      alertType: input.alertType,
      severity: input.severity,
      routeKey: input.routeKey,
      summary: safeSummary,
      ...(typeof input.tokensUsed === "number"
        ? { tokensUsed: input.tokensUsed }
        : {}),
      ...(typeof input.estimatedCostUsd === "number"
        ? { estimatedCostUsd: input.estimatedCostUsd }
        : {}),
      ...(safeActor ? { actor: safeActor } : {}),
    };

    const channels = this.getChannels();
    const isTestAlert = input.alertType === "TEST_ALERT";
    if (!this.isEnabled() && !isTestAlert) {
      return {
        delivered: false,
        suppressed: false,
        dedupKey,
        channels,
        deliveredChannels: [],
        failedChannels: [],
        payload,
      };
    }

    const effectiveCooldownMs = input.bypassCooldown
      ? 0
      : (input.cooldownMs ?? policy.cooldownMs);

    if (effectiveCooldownMs > 0) {
      const store = this.storeProvider();
      const acquired = await store.acquireAlertCooldown(
        dedupKey,
        effectiveCooldownMs,
      );
      if (!acquired) {
        this.suppressedByCooldownCount += 1;
        return {
          delivered: false,
          suppressed: true,
          dedupKey,
          channels,
          deliveredChannels: [],
          failedChannels: [],
          payload,
        };
      }
    }

    const settlements = await Promise.allSettled(
      this.transports.map(async (transport) => {
        await transport.send(payload);
        return transport.channel;
      }),
    );

    const deliveredChannels: AiBridgeAlertChannel[] = [];
    const failedChannels: AiBridgeAlertChannel[] = [];
    settlements.forEach((result, idx) => {
      const channel = this.transports[idx]?.channel ?? "noop";
      if (result.status === "fulfilled") {
        deliveredChannels.push(channel);
      } else {
        failedChannels.push(channel);
      }
    });

    const delivered = deliveredChannels.length > 0;
    if (delivered) {
      this.dispatchedCount += 1;
      this.lastAlertAt = payload.timestamp;
    }

    return {
      delivered,
      suppressed: false,
      dedupKey,
      channels,
      deliveredChannels,
      failedChannels,
      payload,
    };
  }
}

let activeAlertDispatcher: AiBridgeAlertDispatcher | null = null;

export function getBridgeAlertDispatcher(): AiBridgeAlertDispatcher {
  if (!activeAlertDispatcher) {
    activeAlertDispatcher = new AiBridgeAlertDispatcher();
  }
  return activeAlertDispatcher;
}

export function setBridgeAlertDispatcher(
  dispatcher: AiBridgeAlertDispatcher | null,
): void {
  activeAlertDispatcher = dispatcher;
}

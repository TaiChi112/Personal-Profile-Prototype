import { z } from "zod";

export const ChartSeriesSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  color: z.string().min(1).optional(),
});

export const ChartDatumSchema = z.record(
  z.string(),
  z.union([z.string(), z.number()]),
);

export const ChartBlockSchema = z.object({
  type: z.enum(["bar", "line", "area", "pie"]),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  xKey: z.string().min(1),
  yLabel: z.string().optional(),
  series: z.array(ChartSeriesSchema).min(1),
  data: z.array(ChartDatumSchema).min(1),
});

export type ChartBlockConfig = z.infer<typeof ChartBlockSchema>;

export type ParseChartResult =
  | { ok: true; data: ChartBlockConfig }
  | { ok: false; error: string };

export function parseChartBlock(raw: string): ParseChartResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Chart JSON payload is empty." };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON syntax.";
    return { ok: false, error: `Malformed chart JSON: ${message}` };
  }

  const result = ChartBlockSchema.safeParse(parsedJson);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.length ? firstIssue.path.join(".") : "root";
    const detail = firstIssue?.message ?? "Schema validation failed.";
    return { ok: false, error: `Invalid chart spec at "${path}": ${detail}` };
  }

  return { ok: true, data: result.data };
}

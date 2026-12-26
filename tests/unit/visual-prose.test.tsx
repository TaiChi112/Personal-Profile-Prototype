import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseChartBlock } from "../../app/components/content/chart-schema";
import { ChartBlock } from "../../app/components/content/ChartBlock";
import { MermaidBlock } from "../../app/components/content/MermaidBlock";
import { MarkdownProse } from "../../app/components/content/MarkdownProse";

describe("chart-schema & ChartBlock", () => {
  it("accepts valid bar, line, area, and pie chart payloads", () => {
    const types = ["bar", "line", "area", "pie"] as const;
    for (const type of types) {
      const payload = JSON.stringify({
        type,
        title: `Sample ${type} chart`,
        xKey: "name",
        series: [{ key: "value", label: "Value" }],
        data: [{ name: "A", value: 10 }, { name: "B", value: 25 }],
      });
      const result = parseChartBlock(payload);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.type).toBe(type);
      }
    }
  });

  it("returns graceful fallback on malformed JSON or invalid schema", () => {
    const badJson = parseChartBlock("{not valid json");
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) {
      expect(badJson.error).toContain("Malformed chart JSON");
    }

    const badSchema = parseChartBlock(
      JSON.stringify({
        type: "scatter",
        title: "",
        xKey: "x",
        series: [],
        data: [],
      }),
    );
    expect(badSchema.ok).toBe(false);

    const html = renderToStaticMarkup(createElement(ChartBlock, { raw: "{broken" }));
    expect(html).toContain("Chart block fallback");
  });
});

describe("MermaidBlock & MarkdownProse", () => {
  it("renders non-crashing placeholder for MermaidBlock during SSR", () => {
    const html = renderToStaticMarkup(
      createElement(MermaidBlock, { code: "flowchart LR\n  A --> B" }),
    );
    expect(html).toContain("Rendering diagram");
  });

  it("dispatches mermaid and chart fenced blocks in MarkdownProse", () => {
    const md = [
      "## Architecture",
      "",
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "```",
      "",
      "```chart",
      JSON.stringify({
        type: "bar",
        title: "Latency",
        xKey: "step",
        series: [{ key: "ms", label: "ms" }],
        data: [{ step: "Parse", ms: 12 }],
      }),
      "```",
    ].join("\n");

    const html = renderToStaticMarkup(createElement(MarkdownProse, { content: md }));
    expect(html).toContain("Architecture");
    expect(html).not.toContain("<pre");
    expect(
      html.includes("Loading diagram") || html.includes("Rendering diagram"),
    ).toBe(true);
    expect(html.includes("Loading chart") || html.includes("Latency")).toBe(
      true,
    );
  });
});

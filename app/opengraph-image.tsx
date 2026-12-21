import { ImageResponse } from "next/og";

export const alt = "Anothai Vichapaiboon (TaiChi) - Software Engineer & AI Agentic Orchestrator";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STACK_PILLS = [
  "TypeScript / Bun",
  "Next.js / Elysia",
  "PostgreSQL / SQLite",
  "MCP / Docker",
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background: "linear-gradient(135deg, #020617 0%, #0f172a 55%, #1e1b4b 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "#818cf8",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            taichi112.works
          </div>
          <div
            style={{
              fontSize: "20px",
              color: "#94a3b8",
            }}
          >
            Bangkok, Thailand
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.08,
              color: "#f8fafc",
            }}
          >
            Anothai Vichapaiboon
          </div>
          <div
            style={{
              fontSize: "34px",
              fontWeight: 600,
              color: "#a5b4fc",
            }}
          >
            Software Engineer &amp; AI Agentic Orchestrator
          </div>
          <div
            style={{
              fontSize: "22px",
              color: "#cbd5e1",
              maxWidth: "880px",
            }}
          >
            Building reliable enterprise systems, multi-agent workflows, and MCP integrations with human-in-the-loop control.
          </div>
        </div>

        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
          {STACK_PILLS.map((pill) => (
            <div
              key={pill}
              style={{
                padding: "10px 20px",
                borderRadius: "9999px",
                backgroundColor: "rgba(99, 102, 241, 0.16)",
                border: "1px solid rgba(129, 140, 248, 0.45)",
                color: "#e0e7ff",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}

import { describe, expect, it } from "bun:test";
import { GET } from "@/app/api/auth/[...all]/route";

describe("Better Auth HTTP Route Handler Smoke Test", () => {
  it("GET /api/auth/ok returns HTTP 200", async () => {
    const request = new Request("http://localhost:3000/api/auth/ok", {
      method: "GET",
    });
    const response = await GET(request);
    expect(response.status).toBe(200);
  });

  it("GET /api/auth/get-session returns HTTP 200 when unauthenticated", async () => {
    const request = new Request("http://localhost:3000/api/auth/get-session", {
      method: "GET",
    });
    const response = await GET(request);
    expect(response.status).toBe(200);
  });
});

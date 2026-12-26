const request = require("supertest");
const app = require("../app");

describe("Google sign-in configuration", () => {
  const originalClientId = process.env.GOOGLE_CLIENT_ID;

  afterEach(() => {
    process.env.GOOGLE_CLIENT_ID = originalClientId;
  });

  it("reports that sign-in is unconfigured when no client ID is set", async () => {
    delete process.env.GOOGLE_CLIENT_ID;

    const res = await request(app).post("/api/auth/google").send({ credential: "fake-token" });

    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/not configured/i);
  });

  it("rejects a missing credential once a client ID exists", async () => {
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";

    const res = await request(app).post("/api/auth/google").send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Missing Google credential");
  });

  it("rejects an invalid credential", async () => {
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";

    const res = await request(app).post("/api/auth/google").send({ credential: "not-a-real-token" });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Google authentication failed");
  });
});

const request = require("supertest");
const app = require("../app");

describe("Health check and CORS allowlist", () => {
  const originalFrontendUrl = process.env.FRONTEND_URL;

  afterEach(() => {
    process.env.FRONTEND_URL = originalFrontendUrl;
  });

  it("serves a health response without authentication", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("reflects a localhost origin", async () => {
    const res = await request(app).get("/api/health").set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("allows deployed Render, Netlify and Cloudflare Pages origins", async () => {
    const origins = [
      "https://jobtrack-web.onrender.com",
      "https://jobtrack-web.netlify.app",
      "https://jobtrack-web.pages.dev",
    ];

    for (const origin of origins) {
      const res = await request(app).get("/api/health").set("Origin", origin);
      expect(res.headers["access-control-allow-origin"]).toBe(origin);
    }
  });

  it("allows every origin listed in FRONTEND_URL", async () => {
    process.env.FRONTEND_URL = "https://jobtrack.example.com, https://staging.example.com/";

    const res = await request(app).get("/api/health").set("Origin", "https://staging.example.com");
    expect(res.headers["access-control-allow-origin"]).toBe("https://staging.example.com");
  });

  it("matches FRONTEND_URL entries that were pasted with a path", async () => {
    process.env.FRONTEND_URL = "https://nimuthuganegoda.github.io/job-tracker/";

    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://nimuthuganegoda.github.io");

    expect(res.headers["access-control-allow-origin"]).toBe("https://nimuthuganegoda.github.io");
  });

  it("omits CORS headers for a foreign origin", async () => {
    process.env.FRONTEND_URL = "https://jobtrack.example.com";

    const res = await request(app).get("/api/health").set("Origin", "https://evil.example.net");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("keeps Vercel origins blocked while that pattern stays commented out", async () => {
    process.env.FRONTEND_URL = "https://jobtrack.example.com";

    const res = await request(app).get("/api/health").set("Origin", "https://jobtrack.vercel.app");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

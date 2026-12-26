const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Uploads must be redirected before storage.js is loaded, since it resolves the
// folder at require time.
const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), "jobtrack-uploads-"));
process.env.UPLOAD_DIR = uploadsDir;

const request = require("supertest");
const app = require("../app");
const prisma = require("../prisma");

jest.setTimeout(15000);

describe("Local upload storage", () => {
  const user = { email: "uploads@example.com", password: "TestPass123" };
  let token;

  beforeAll(async () => {
    const res = await request(app).post("/api/auth/signup").send(user);
    token = res.body.token;
  });

  afterAll(async () => {
    await prisma.application.deleteMany({ where: { user: { email: user.email } } });
    await prisma.user.deleteMany({ where: { email: user.email } });
    await prisma.$disconnect();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it("stores an attachment on disk and serves it back", async () => {
    const created = await request(app)
      .post("/api/applications")
      .set("Authorization", `Bearer ${token}`)
      .send({ company: "Local Storage Co", role: "Engineer" });

    const res = await request(app)
      .post(`/api/applications/${created.body.id}/attachments`)
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("%PDF-1.4 test resume"), {
        filename: "resume.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/uploads\/attachments\/.+\.pdf$/);

    const stored = path.join(uploadsDir, res.body.url.replace("/uploads/", ""));
    expect(fs.existsSync(stored)).toBe(true);

    const fetched = await request(app).get(res.body.url);
    expect(fetched.status).toBe(200);
    expect(fetched.body.toString()).toContain("test resume");
  });

  it("stores an avatar on disk and serves it back", async () => {
    const res = await request(app)
      .post("/api/users/me/avatar")
      .set("Authorization", `Bearer ${token}`)
      .attach("avatar", Buffer.from("fake png bytes"), {
        filename: "me.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(200);
    expect(res.body.avatarUrl).toMatch(/^\/uploads\/avatars\/.+\.png$/);

    const fetched = await request(app).get(res.body.avatarUrl);
    expect(fetched.status).toBe(200);
  });
});

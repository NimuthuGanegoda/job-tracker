const request = require("supertest");
const app = require("../app");
const prisma = require("../prisma");

jest.setTimeout(20000);

const USER = { email: "csvimport@example.com", password: "TestPass123" };
const OTHER_USER = { email: "csvimportother@example.com", password: "TestPass123" };

const CSV = [
  "Company,Role,Status,Date Applied,Follow-up Date,Link,Tags,Notes",
  'Stripe,Frontend Intern,OA,2026-01-05,2026-02-01,https://stripe.com/jobs,Remote;Referral,Recruiter reached out',
  "Figma,Product Intern,interview,,,,",
  "Linear,Design Intern,,2026-01-10,,,",
  "Bad Row,,Applied,,,,,",
  "Odd,Role,unclear,,,,",
].join("\n");

describe("CSV import", () => {
  let token, otherToken;

  beforeAll(async () => {
    const res = await request(app).post("/api/auth/signup").send(USER);
    token = res.body.token;
    const other = await request(app).post("/api/auth/signup").send(OTHER_USER);
    otherToken = other.body.token;
  }, 20000);

  afterAll(async () => {
    const users = { email: { in: [USER.email, OTHER_USER.email] } };
    await prisma.contact.deleteMany({ where: { user: users } });
    await prisma.application.deleteMany({ where: { user: users } });
    await prisma.notification.deleteMany({ where: { user: users } });
    await prisma.user.deleteMany({ where: users });
    await prisma.$disconnect();
  }, 20000);

  test("requires authentication", async () => {
    const res = await request(app)
      .post("/api/applications/import")
      .attach("file", Buffer.from(CSV), "applications.csv");

    expect(res.status).toBe(401);
  });

  test("imports valid rows and reports invalid ones", async () => {
    const res = await request(app)
      .post("/api/applications/import")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from(CSV), "applications.csv");

    expect(res.status).toBe(201);
    expect(res.body.created).toBe(3);
    expect(res.body.skipped).toBe(2);
    expect(res.body.errors).toHaveLength(2);
    expect(res.body.errors[0].row).toBe(5);
    expect(res.body.errors[1].row).toBe(6);
  });

  test("normalizes statuses, tags, notes and dates", async () => {
    const res = await request(app)
      .get("/api/applications")
      .set("Authorization", `Bearer ${token}`);

    const stripe = res.body.find((a) => a.company === "Stripe");
    expect(stripe.status).toBe("OA");
    expect(stripe.tags.map((t) => t.name).sort()).toEqual(["Referral", "Remote"]);
    expect(stripe.activityLogs[0].content).toBe("Recruiter reached out");
    expect(new Date(stripe.followUpDate).toISOString().slice(0, 10)).toBe("2026-02-01");

    const figma = res.body.find((a) => a.company === "Figma");
    expect(figma.status).toBe("Interview");

    const linear = res.body.find((a) => a.company === "Linear");
    expect(linear.status).toBe("Applied");
    expect(new Date(linear.dateApplied).toISOString().slice(0, 10)).toBe("2026-01-10");
  });

  test("keeps imports scoped to the importing user", async () => {
    const res = await request(app)
      .get("/api/applications")
      .set("Authorization", `Bearer ${otherToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });

  test("rejects a file without the required columns", async () => {
    const res = await request(app)
      .post("/api/applications/import")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("Name,Stage\nStripe,OA"), "applications.csv");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Company and Role/);
  });

  test("rejects a file with no data rows", async () => {
    const res = await request(app)
      .post("/api/applications/import")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("Company,Role"), "applications.csv");

    expect(res.status).toBe(400);
  });

  test("round-trips an export back through import", async () => {
    const exported = await request(app)
      .get("/api/applications/export")
      .set("Authorization", `Bearer ${token}`);

    const res = await request(app)
      .post("/api/applications/import")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from(exported.text), "export.csv");

    expect(res.status).toBe(201);
    expect(res.body.created).toBe(3);
    expect(res.body.skipped).toBe(0);
  });
});

const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../app");
const prisma = require("../prisma");

jest.setTimeout(20000);

describe("Account security and data ownership", () => {
  const user = { email: "accountsecurity@example.com", password: "TestPass123" };
  const googleUserEmail = "googleonly@example.com";
  let token;
  let googleToken;

  beforeAll(async () => {
    const res = await request(app).post("/api/auth/signup").send(user);
    token = res.body.token;

    const googleUser = await prisma.user.create({
      data: { email: googleUserEmail, googleId: "google-test-id-123", name: "Google User" },
    });
    googleToken = jwt.sign({ userId: googleUser.id }, process.env.JWT_SECRET, { expiresIn: "1h" });
  }, 20000);

  afterAll(async () => {
    const users = { email: { in: [user.email, googleUserEmail] } };
    await prisma.application.deleteMany({ where: { user: users } });
    await prisma.notification.deleteMany({ where: { user: users } });
    await prisma.contact.deleteMany({ where: { user: users } });
    await prisma.user.deleteMany({ where: users });
    await prisma.$disconnect();
  }, 20000);

  describe("Google-only accounts", () => {
    test("cannot log in with a password", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: googleUserEmail, password: "TestPass123" });

      expect(res.status).toBe(401);
    });

    test("can set a first password without a current password", async () => {
      const res = await request(app)
        .put("/api/users/me/password")
        .set("Authorization", `Bearer ${googleToken}`)
        .send({ newPassword: "BrandNewPass1" });

      expect(res.status).toBe(200);

      const login = await request(app)
        .post("/api/auth/login")
        .send({ email: googleUserEmail, password: "BrandNewPass1" });
      expect(login.status).toBe(200);
    });

    test("profile reports whether a password is set", async () => {
      const res = await request(app)
        .get("/api/users/me")
        .set("Authorization", `Bearer ${googleToken}`);

      expect(res.status).toBe(200);
      expect(res.body.hasPassword).toBe(true);
      expect(res.body.password).toBeUndefined();
    });
  });

  describe("PUT /api/users/me/password", () => {
    test("requires the current password", async () => {
      const res = await request(app)
        .put("/api/users/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({ newPassword: "AnotherPass1" });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Current password is required/);
    });

    test("rejects a wrong current password", async () => {
      const res = await request(app)
        .put("/api/users/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: "WrongPass123", newPassword: "AnotherPass1" });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/incorrect/i);
    });

    test("rejects a weak new password", async () => {
      const res = await request(app)
        .put("/api/users/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: user.password, newPassword: "weak" });

      expect(res.status).toBe(400);
    });

    test("changes the password and invalidates the old one", async () => {
      const res = await request(app)
        .put("/api/users/me/password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: user.password, newPassword: "BrandNewPass1" });

      expect(res.status).toBe(200);

      const oldLogin = await request(app).post("/api/auth/login").send(user);
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: user.email, password: "BrandNewPass1" });
      expect(newLogin.status).toBe(200);
    });
  });

  describe("GET /api/users/me/export", () => {
    test("returns a JSON backup of the user's data", async () => {
      await request(app)
        .post("/api/applications")
        .set("Authorization", `Bearer ${token}`)
        .send({ company: "Notion", role: "SWE Intern", tagNames: ["SoloTag"] });

      const res = await request(app)
        .get("/api/users/me/export")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-disposition"]).toMatch(/jobtrack-export/);
      expect(res.body.profile.email).toBe(user.email);
      expect(res.body.applications).toHaveLength(1);
      expect(res.body.applications[0].tags[0].name).toBe("SoloTag");
      expect(Array.isArray(res.body.contacts)).toBe(true);
      expect(res.body.exportedAt).toBeDefined();
    });
  });

  describe("DELETE /api/users/me", () => {
    test("requires an explicit confirmation", async () => {
      const res = await request(app)
        .delete("/api/users/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ confirm: "yes" });

      expect(res.status).toBe(400);
    });

    test("requires the correct password", async () => {
      const res = await request(app)
        .delete("/api/users/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ confirm: "DELETE", password: "WrongPass123" });

      expect(res.status).toBe(400);
    });

    test("deletes the account and all related data", async () => {
      const appRecord = await prisma.application.findFirst({ where: { user: { email: user.email } } });

      const res = await request(app)
        .delete("/api/users/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ confirm: "DELETE", password: "BrandNewPass1" });

      expect(res.status).toBe(204);

      const remainingUser = await prisma.user.findUnique({ where: { email: user.email } });
      expect(remainingUser).toBeNull();
      expect(await prisma.application.findUnique({ where: { id: appRecord.id } })).toBeNull();

      const login = await request(app)
        .post("/api/auth/login")
        .send({ email: user.email, password: "BrandNewPass1" });
      expect(login.status).toBe(401);
    });
  });
});

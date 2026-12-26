const express = require("express");
const bcrypt = require("bcryptjs");
const prisma = require("../prisma");
const logger = require("../logger");
const requireAuth = require("../middleware/auth");
const validate = require("../middleware/validate");
const { authLimiter } = require("../middleware/rateLimiter");
const { updateProfileSchema, changePasswordSchema } = require("../validators/userValidators");
const uploadAvatar = require("../middleware/uploadAvatar");
const { storedUrl } = require("../storage");

const router = express.Router();
router.use(requireAuth);

const profileSelect = {
  id: true,
  email: true,
  name: true,
  targetRole: true,
  weeklyGoal: true,
  remindersEnabled: true,
  avatarUrl: true,
  createdAt: true,
  password: true,
};

function serializeProfile(user) {
  const { password, ...profile } = user;
  return { ...profile, hasPassword: Boolean(password) };
}

async function findProfile(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: profileSelect });
  return user ? serializeProfile(user) : null;
}

router.get("/me", async (req, res, next) => {
  try {
    const profile = await findProfile(req.userId);
    if (!profile) return res.status(404).json({ error: "User not found" });
    res.json(profile);
  } catch (err) {
    logger.error({ err }, "Failed to fetch profile");
    next(err);
  }
});

router.put("/me", validate(updateProfileSchema), async (req, res, next) => {
  try {
    const user = await prisma.user.update({
      where: { id: req.userId },
      data: req.body,
      select: profileSelect,
    });
    res.json(serializeProfile(user));
  } catch (err) {
    logger.error({ err }, "Failed to update profile");
    next(err);
  }
});

router.post("/me/avatar", uploadAvatar.single("avatar"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image uploaded" });
    }
    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { avatarUrl: storedUrl(req.file, "avatars") },
      select: profileSelect,
    });
    res.json(serializeProfile(user));
  } catch (err) {
    logger.error({ err }, "Failed to upload avatar");
    next(err);
  }
});

// Google Sign-In accounts start without a password, so they may set one without
// proving a current password.
router.put("/me/password", authLimiter, validate(changePasswordSchema), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, password: true },
    });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (user.password) {
      if (!currentPassword) {
        return res.status(400).json({ error: "Current password is required" });
      }
      const valid = await bcrypt.compare(currentPassword, user.password);
      if (!valid) {
        return res.status(400).json({ error: "Current password is incorrect" });
      }
    }

    await prisma.user.update({
      where: { id: req.userId },
      data: { password: await bcrypt.hash(newPassword, 12) },
    });

    res.json({ message: "Password updated" });
  } catch (err) {
    logger.error({ err }, "Failed to change password");
    next(err);
  }
});

router.get("/me/export", async (req, res, next) => {
  try {
    const [profile, applications, contacts, notifications] = await Promise.all([
      findProfile(req.userId),
      prisma.application.findMany({
        where: { userId: req.userId },
        include: {
          tags: true,
          activityLogs: { orderBy: { createdAt: "asc" } },
          attachments: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.contact.findMany({ where: { userId: req.userId }, orderBy: { createdAt: "desc" } }),
      prisma.notification.findMany({ where: { userId: req.userId }, orderBy: { createdAt: "desc" } }),
    ]);

    if (!profile) return res.status(404).json({ error: "User not found" });

    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      applications,
      contacts,
      notifications,
    };

    const fileName = `jobtrack-export-${payload.exportedAt.slice(0, 10)}.json`;
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.json(payload);
  } catch (err) {
    logger.error({ err }, "Failed to export account data");
    next(err);
  }
});

router.delete("/me", async (req, res, next) => {
  try {
    const { confirm, password } = req.body || {};

    if (confirm !== "DELETE") {
      return res.status(400).json({ error: 'Type "DELETE" to confirm account deletion' });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, password: true },
    });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (user.password) {
      if (!password) {
        return res.status(400).json({ error: "Password is required" });
      }
      const valid = await bcrypt.compare(password, user.password);
      if (!valid) {
        return res.status(400).json({ error: "Incorrect password" });
      }
    }

    await prisma.$transaction([
      prisma.contact.deleteMany({ where: { userId: req.userId } }),
      prisma.application.deleteMany({ where: { userId: req.userId } }),
      prisma.notification.deleteMany({ where: { userId: req.userId } }),
      prisma.user.delete({ where: { id: req.userId } }),
    ]);

    logger.info({ userId: req.userId }, "Deleted user account and all related data");
    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "Failed to delete account");
    next(err);
  }
});

module.exports = router;

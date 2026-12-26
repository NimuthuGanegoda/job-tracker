const express = require("express");
const prisma = require("../prisma");
const logger = require("../logger");
const requireAuth = require("../middleware/auth");
const validate = require("../middleware/validate");
const { applicationSchema, activityLogSchema } = require("../validators/applicationValidators");
const upload = require("../middleware/upload");
const { storedUrl } = require("../storage");
const uploadCsv = require("../middleware/uploadCsv");
const cloudinary = require("../cloudinary");
const { buildCsv } = require("../utils/csv");
const { resolveTags } = require("../services/tagService");
const { importApplicationsFromCsv } = require("../services/csvImportService");
const { handleApplicationDateChange } = require("../services/reminderService");

const router = express.Router();

router.use(requireAuth);

router.get("/export", async (req, res, next) => {
  try {
    const applications = await prisma.application.findMany({
      where: { userId: req.userId },
      include: { tags: true },
      orderBy: { createdAt: "desc" },
    });

    const headers = ["Company", "Role", "Status", "Date Applied", "Follow-up Date", "Link", "Tags"];

    const rows = applications.map((a) => [
      a.company,
      a.role,
      a.status,
      new Date(a.dateApplied).toISOString().slice(0, 10),
      a.followUpDate ? new Date(a.followUpDate).toISOString().slice(0, 10) : "",
      a.link || "",
      a.tags.map((t) => t.name).join("; "),
    ]);

    const csv = buildCsv(headers, rows);

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=applications.csv");
    res.send(csv);
  } catch (err) {
    logger.error({ err }, "Failed to export CSV");
    next(err);
  }
});

router.post("/import", uploadCsv.single("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No CSV file uploaded" });
    }

    const summary = await importApplicationsFromCsv({
      userId: req.userId,
      csvText: req.file.buffer.toString("utf8"),
    });

    logger.info({ userId: req.userId, ...summary, applicationIds: undefined }, "Imported applications from CSV");
    res.status(201).json(summary);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    logger.error({ err }, "Failed to import applications");
    next(err);
  }
});

router.get("/stats", async (req, res, next) => {
  try {
    const applications = await prisma.application.findMany({
      where: { userId: req.userId },
      select: { status: true, createdAt: true },
    });

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { weeklyGoal: true },
    });

    const statusCounts = applications.reduce((acc, app) => {
      acc[app.status] = (acc[app.status] || 0) + 1;
      return acc;
    }, {});

    const now = new Date();
    const weeklyBuckets = Array.from({ length: 8 }, (_, i) => {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - (7 - i) * 7);
      return { week: `Wk ${i + 1}`, count: 0, weekStart };
    });

    applications.forEach((app) => {
      const created = new Date(app.createdAt);
      for (let i = weeklyBuckets.length - 1; i >= 0; i--) {
        if (created >= weeklyBuckets[i].weekStart) {
          weeklyBuckets[i].count++;
          break;
        }
      }
    });

    const total = applications.length;
    const responded = applications.filter((a) => a.status !== "Applied").length;
    const responseRate = total > 0 ? Math.round((responded / total) * 100) : 0;
    const offers = statusCounts["Offer"] || 0;
    const offerRate = total > 0 ? Math.round((offers / total) * 100) : 0;

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 7);
    const thisWeekCount = applications.filter((a) => new Date(a.createdAt) >= sevenDaysAgo).length;

    res.json({
      total,
      statusCounts,
      weeklyTrend: weeklyBuckets.map(({ week, count }) => ({ week, count })),
      responseRate,
      offerRate,
      thisWeekCount,
      weeklyGoal: user?.weeklyGoal || 5,
    });
  } catch (err) {
    logger.error({ err }, "Failed to fetch stats");
    next(err);
  }
});

router.get("/upcoming", async (req, res, next) => {
  try {
    const applications = await prisma.application.findMany({
      where: {
        userId: req.userId,
        followUpDate: { not: null },
      },
      select: {
        id: true,
        company: true,
        role: true,
        status: true,
        followUpDate: true,
      },
      orderBy: { followUpDate: "asc" },
    });
    res.json(applications);
  } catch (err) {
    logger.error({ err }, "Failed to fetch upcoming events");
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const applications = await prisma.application.findMany({
      where: { userId: req.userId },
      include: { tags: true, activityLogs: { orderBy: { createdAt: "desc" } }, attachments: true },
      orderBy: { createdAt: "desc" },
    });

    const appIds = applications.map((a) => a.id);
    const contacts = appIds.length
      ? await prisma.contact.findMany({
        where: { applicationId: { in: appIds }, userId: req.userId },
        select: { id: true, name: true, role: true, email: true, applicationId: true },
      })
      : [];

    const enriched = applications.map((a) => ({
      ...a,
      contacts: contacts.filter((c) => c.applicationId === a.id),
    }));

    res.json(enriched);
  } catch (err) {
    logger.error({ err }, "Failed to fetch applications");
    next(err);
  }
});

router.post("/", validate(applicationSchema), async (req, res, next) => {
  try {
    const { tagNames, ...data } = req.body;
    const tagConnections = await resolveTags(tagNames);

    const application = await prisma.application.create({
      data: {
        ...data,
        userId: req.userId,
        tags: { connect: tagConnections },
      },
      include: { tags: true, activityLogs: { orderBy: { createdAt: "desc" } }, attachments: true },
    });

    if (application.followUpDate) {
      handleApplicationDateChange(application.id, application.followUpDate).catch(() => {});
    }

    res.status(201).json(application);
  } catch (err) {
    logger.error({ err }, "Failed to create application");
    next(err);
  }
});

router.put("/:id", validate(applicationSchema), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { tagNames, ...data } = req.body;

    const existing = await prisma.application.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.userId !== req.userId) {
      return res.status(404).json({ error: "Application not found" });
    }

    const tagConnections = tagNames ? await resolveTags(tagNames) : undefined;

    const updated = await prisma.application.update({
      where: { id: Number(id) },
      data: {
        ...data,
        ...(tagConnections && { tags: { set: tagConnections } }),
      },
      include: { tags: true, activityLogs: { orderBy: { createdAt: "desc" } }, attachments: true },
    });

    handleApplicationDateChange(updated.id, updated.followUpDate).catch(() => {});

    res.json(updated);
  } catch (err) {
    logger.error({ err }, "Failed to update application");
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.application.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.userId !== req.userId) {
      return res.status(404).json({ error: "Application not found" });
    }

    await prisma.application.delete({ where: { id: Number(id) } });

    handleApplicationDateChange(Number(id), null).catch(() => {});

    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "Failed to delete application");
    next(err);
  }
});

// Activity log (notes timeline) endpoints
router.post("/:id/notes", validate(activityLogSchema), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.application.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.userId !== req.userId) {
      return res.status(404).json({ error: "Application not found" });
    }

    const note = await prisma.activityLog.create({
      data: { content: req.body.content, applicationId: Number(id) },
    });
    res.status(201).json(note);
  } catch (err) {
    logger.error({ err }, "Failed to add note");
    next(err);
  }
});

router.post("/:id/attachments", upload.single("file"), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.application.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.userId !== req.userId) {
      return res.status(404).json({ error: "Application not found" });
    }
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const attachment = await prisma.attachment.create({
      data: {
        fileName: req.file.originalname,
        url: storedUrl(req.file, "attachments"),
        applicationId: Number(id),
      },
    });
    res.status(201).json(attachment);
  } catch (err) {
    logger.error({ err }, "Failed to upload attachment");
    next(err);
  }
});

router.delete("/:id/attachments/:attachmentId", async (req, res, next) => {
  try {
    const { id, attachmentId } = req.params;
    const existing = await prisma.application.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.userId !== req.userId) {
      return res.status(404).json({ error: "Application not found" });
    }

    const attachment = await prisma.attachment.findUnique({
      where: { id: Number(attachmentId) },
    });
    if (attachment) {
      // Extract public_id from Cloudinary URL to delete the actual file too
      const publicId = attachment.url.split("/").slice(-2).join("/").split(".")[0];
      await cloudinary.uploader.destroy(publicId, { resource_type: "raw" }).catch(() => { });
    }

    await prisma.attachment.delete({ where: { id: Number(attachmentId) } });
    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "Failed to delete attachment");
    next(err);
  }
});

module.exports = router;
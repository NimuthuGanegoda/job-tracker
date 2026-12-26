const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const pinoHttp = require("pino-http");
require("dotenv").config();

const logger = require("./logger");
const authRoutes = require("./routes/auth");
const applicationRoutes = require("./routes/applications");
const userRoutes = require("./routes/users");
const contactRoutes = require("./routes/contacts");
const notificationRoutes = require("./routes/notifications");
const errorHandler = require("./middleware/errorHandler");
const { apiLimiter } = require("./middleware/rateLimiter");

const app = express();
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    // Uploaded avatars and attachments are served from Cloudinary.
    contentSecurityPolicy: {
      directives: { imgSrc: ["'self'", "data:", "https:"] },
    },
  })
);
app.use(
  pinoHttp({
    logger,
    redact: ["req.headers.authorization"],
  })
);

const LOCAL_ORIGIN_PATTERNS = [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i];

const DEPLOYED_ORIGIN_PATTERNS = [
  /^https:\/\/[a-z0-9-]+\.onrender\.com$/i,
  /^https:\/\/[a-z0-9-]+\.netlify\.app$/i,
  /^https:\/\/[a-z0-9-]+\.pages\.dev$/i,
  // The original deployment used Vercel. Uncomment if you host there again.
  // /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
];

// FRONTEND_URL accepts a comma-separated list so preview deployments can be added.
function isAllowedOrigin(origin) {
  if (!origin) return true;

  const configuredOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean);

  if (configuredOrigins.includes(origin)) return true;

  return [...LOCAL_ORIGIN_PATTERNS, ...DEPLOYED_ORIGIN_PATTERNS].some((pattern) =>
    pattern.test(origin)
  );
}

app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
  })
);

app.use(express.json({ limit: "10kb" }));

// Kept outside the API limiter so uptime probes and keep-alive pings never trip it.
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/users", userRoutes);
app.use("/api/contacts", contactRoutes);
app.use("/api/notifications", notificationRoutes);

const { isCloudinaryConfigured, uploadsDir } = require("./storage");

if (!isCloudinaryConfigured) {
  // Local uploads live on disk when Cloudinary is not configured.
  app.use(
    "/uploads",
    express.static(uploadsDir, { index: false, dotfiles: "deny", maxAge: "1d" })
  );
}

const staticDir = process.env.SERVE_STATIC_DIR ? path.resolve(process.env.SERVE_STATIC_DIR) : null;

if (staticDir) {
  // Desktop builds serve the built UI from this same process, so the frontend can
  // call a relative /api and avoid CORS, ports and a second server.
  app.use(express.static(staticDir, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) return next();
    res.sendFile(path.join(staticDir, "index.html"));
  });
} else {
  app.get("/", (req, res) => res.send("Job Tracker API running"));
}

app.use(errorHandler);

module.exports = app;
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
function configuredOrigins() {
  return (process.env.FRONTEND_URL || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      try {
        // Tolerate values pasted with a trailing slash or a path, e.g.
        // https://user.github.io/job-tracker/ -> https://user.github.io
        return new URL(value).origin;
      } catch {
        return value.replace(/\/$/, "");
      }
    });
}

function isAllowedOrigin(origin) {
  if (!origin) return true;

  if (configuredOrigins().includes(origin)) return true;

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

app.get("/", (req, res) => res.send("Job Tracker API running"));

app.use(errorHandler);

module.exports = app;
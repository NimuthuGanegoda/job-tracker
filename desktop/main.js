const { app, BrowserWindow, Menu, dialog, shell } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function resourcesDir(name) {
  const packaged = path.join(process.resourcesPath, name);
  if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  return path.join(__dirname, "..", name === "backend" ? "backend" : "frontend", name === "backend" ? "" : "dist");
}

const backendRoot = () => resourcesDir("backend");
const frontendRoot = () => resourcesDir("frontend");

const dataDir = app.getPath("userData");
const databaseFile = path.join(dataDir, "jobtrack.db");

function jwtSecret() {
  const file = path.join(dataDir, "jwt-secret");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  const secret = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

async function createSchemaIfMissing() {
  if (fs.existsSync(databaseFile)) return;

  // Prisma has no migrate step at runtime, so the first launch applies the DDL that
  // was generated from prisma/schema.sqlite.prisma at build time. libSQL lives in
  // the backend's node_modules, not the shell's.
  const { createClient } = require(require.resolve("@libsql/client", { paths: [backendRoot()] }));
  const ddl = fs.readFileSync(path.join(__dirname, "sqlite-schema.sql"), "utf8");
  const statements = ddl
    .split(";")
    .map((statement) => statement.replace(/--.*$/gm, "").trim())
    .filter(Boolean);

  const client = createClient({ url: `file:${databaseFile}` });
  await client.batch(statements, "write");
  client.close();
}

async function startApi() {
  process.env.NODE_ENV = "production";
  process.env.DATABASE_URL = `file:${databaseFile}`;
  process.env.JWT_SECRET = jwtSecret();
  process.env.PRISMA_CLIENT_MODULE = path.join(backendRoot(), "prisma", "generated", "sqlite-client");
  process.env.SERVE_STATIC_DIR = frontendRoot();
  process.env.UPLOAD_DIR = path.join(dataDir, "uploads");
  process.env.PORT = "0";

  const server = require(path.join(backendRoot(), "src", "index.js"));
  if (server.listening) {
    console.log(`JobTrack API on http://127.0.0.1:${server.address().port}`);
    return server.address().port;
  }

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  console.log(`JobTrack API on http://127.0.0.1:${server.address().port}`);
  return server.address().port;
}

async function createWindow(port) {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: "JobTrack",
    backgroundColor: "#0f172a",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const origin = `http://127.0.0.1:${port}`;
  // Attachment links are relative (/uploads/...), so they need the local origin
  // before the system browser can open them.
  const openInBrowser = (url) => {
    const absolute = url.startsWith("/") ? `${origin}${url}` : url;
    shell.openExternal(absolute).catch(() => {});
  };

  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(origin)) return;
    event.preventDefault();
    openInBrowser(url);
  });

  await win.loadURL(`${origin}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);

    try {
      fs.mkdirSync(dataDir, { recursive: true });
      await createSchemaIfMissing();
      const port = await startApi();
      await createWindow(port);
    } catch (error) {
      console.error("JobTrack failed to start:", error);
      dialog.showErrorBox("JobTrack failed to start", String(error && error.stack ? error.stack : error));
      app.quit();
    }
  });

  app.on("window-all-closed", () => app.quit());
}

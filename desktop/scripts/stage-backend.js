const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.join(__dirname, "..", "..");
const backendDir = path.join(repoRoot, "backend");
const stageDir = path.join(repoRoot, "desktop", "stage", "backend");

// electron-builder drops node_modules from extraResources, and shipping the dev
// dependencies would triple the installer, so the backend is staged with a
// production-only install of its own.
fs.rmSync(path.join(repoRoot, "desktop", "stage"), { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

for (const entry of ["src", "prisma", "package.json", "package-lock.json", "prisma.config.ts"]) {
  fs.cpSync(path.join(backendDir, entry), path.join(stageDir, entry), { recursive: true });
}

const sqliteClient = path.join(stageDir, "prisma", "generated", "sqlite-client");
if (!fs.existsSync(sqliteClient)) {
  throw new Error("run `npm run schema:desktop` before staging the backend");
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
execFileSync(npm, ["ci", "--omit=dev", "--no-audit", "--no-fund"], {
  cwd: stageDir,
  stdio: "inherit",
});

// npm only installs the libSQL binary for the machine doing the build, so a Windows
// package built on Linux would ship a database driver it cannot load. Pull the
// binaries for every target platform straight from the registry instead.
const targetPlatforms = [
  "@libsql/win32-x64-msvc",
  "@libsql/darwin-x64",
  "@libsql/darwin-arm64",
  "@libsql/linux-x64-gnu",
  "@libsql/linux-arm64-gnu",
];

const libsql = JSON.parse(
  fs.readFileSync(path.join(stageDir, "node_modules", "libsql", "package.json"), "utf8")
);
const tarballDir = path.join(repoRoot, "desktop", "stage", "tarballs");
fs.mkdirSync(tarballDir, { recursive: true });

for (const name of targetPlatforms) {
  const version = libsql.optionalDependencies[name];
  if (!version) continue;

  const destination = path.join(stageDir, "node_modules", ...name.split("/"));
  if (fs.existsSync(destination)) continue;

  const packed = execFileSync(npm, ["pack", `${name}@${version}`, "--silent"], {
    cwd: tarballDir,
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .pop();

  fs.mkdirSync(destination, { recursive: true });
  execFileSync(process.platform === "win32" ? "tar.exe" : "tar", [
    "-xzf",
    path.join(tarballDir, packed),
    "-C",
    destination,
    "--strip-components=1",
  ]);
}

// Migrations are Postgres-only; the desktop app applies desktop/sqlite-schema.sql.
fs.rmSync(path.join(stageDir, "prisma", "migrations"), { recursive: true, force: true });

// The Prisma CLI, its migration tooling and Prisma Studio account for ~250 MB and
// are never used at runtime: the desktop app only needs @prisma/client.
const unpackaged = [
  "node_modules/.bin",
  "node_modules/prisma",
  "node_modules/@prisma/studio-core",
  "node_modules/@prisma/dev",
  "node_modules/@prisma/fetch-engine",
  "node_modules/@electric-sql",
  "node_modules/effect",
  "node_modules/elkjs",
];

for (const entry of unpackaged) {
  fs.rmSync(path.join(stageDir, entry), { recursive: true, force: true });
}

console.log(`staged backend at ${path.relative(repoRoot, stageDir)}`);

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.join(__dirname, "..", "..");
const backendDir = path.join(repoRoot, "backend");
const ddlFile = path.join(repoRoot, "desktop", "sqlite-schema.sql");

// Windows resolves the npm bin shims through .cmd files.
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

function runPrisma(args) {
  return execFileSync(npx, ["prisma", ...args], {
    cwd: backendDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

// The first launch applies this script to a new database, so Prisma needs no CLI at runtime.
const ddl = runPrisma([
  "migrate",
  "diff",
  "--from-empty",
  "--to-schema",
  "prisma/schema.sqlite.prisma",
  "--script",
]);

fs.writeFileSync(ddlFile, ddl);
runPrisma(["generate", "--schema", "prisma/schema.sqlite.prisma"]);

console.log(`wrote ${path.relative(repoRoot, ddlFile)} and generated the SQLite client`);

const fs = require("node:fs");
const path = require("node:path");

// electron-builder always drops node_modules from extraResources, so the staged
// backend (with its production install) is copied into the packed app here.
exports.default = async function afterPack(context) {
  const resources = path.join(context.appOutDir, "resources");
  const source = path.join(__dirname, "..", "stage", "backend");
  const target = path.join(resources, "backend");

  if (!fs.existsSync(source)) {
    throw new Error(`staged backend missing at ${source}; run npm run stage:backend`);
  }

  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(source, target, { recursive: true, dereference: true });
  console.log(`copied backend into ${target}`);
};

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const multer = require("multer");

// Desktop builds run without a Cloudinary account, so uploads fall back to a local
// folder that this API serves from /uploads.
const isCloudinaryConfigured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

const uploadsDir = path.resolve(
  process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads")
);

function filesystemStorage(folder) {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(uploadsDir, folder);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const extension = path.extname(file.originalname).toLowerCase().slice(0, 10);
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${extension}`);
    },
  });
}

// multer puts Cloudinary's absolute URL in file.path; local files need a public path.
function storedUrl(file, folder) {
  return isCloudinaryConfigured ? file.path : `/uploads/${folder}/${file.filename}`;
}

module.exports = { isCloudinaryConfigured, filesystemStorage, storedUrl, uploadsDir };

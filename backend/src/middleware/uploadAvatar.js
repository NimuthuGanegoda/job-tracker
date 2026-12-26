const multer = require("multer");
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const cloudinary = require("../cloudinary");
const { isCloudinaryConfigured, filesystemStorage } = require("../storage");

const storage = isCloudinaryConfigured
    ? new CloudinaryStorage({
        cloudinary,
        params: {
            folder: "job-tracker-avatars",
            resource_type: "image",
            allowed_formats: ["jpg", "jpeg", "png", "webp"],
            transformation: [{ width: 200, height: 200, crop: "fill", gravity: "face" }],
        },
    })
    : filesystemStorage("avatars");

const uploadAvatar = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = ["image/jpeg", "image/png", "image/webp"];
        if (allowed.includes(file.mimetype)) cb(null, true);
        else cb(new Error("Unsupported image type"));
    },
});

module.exports = uploadAvatar;
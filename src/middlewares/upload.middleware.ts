import multer from "multer";

// ==========================================
// FILE FILTER
// ==========================================

const fileFilter: multer.Options["fileFilter"] = (_req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.mimetype)) {
    return cb(new Error("Only JPG, PNG, and WEBP images are allowed"));
  }

  cb(null, true);
};

// ==========================================
// STORAGE
// ==========================================

const storage = multer.memoryStorage();

// ==========================================
// PRODUCT IMAGE UPLOAD
// ==========================================

export const uploadProductImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

// ==========================================
// PROFILE IMAGE UPLOAD
// ==========================================

export const uploadProfileImages = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
}).fields([
  {
    name: "profileImage",
    maxCount: 1,
  },
  {
    name: "coverImage",
    maxCount: 1,
  },
]);

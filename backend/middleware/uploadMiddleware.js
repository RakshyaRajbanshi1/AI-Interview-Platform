import multer from "multer";
import path from "path";
import fs from "fs";

// ✅ Auto-create uploads/ folder if it doesn't exist
// Missing folder was crashing every submit-answer request
const UPLOADS_DIR = "uploads";
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  console.log("✅ Created uploads/ directory");
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename(req, file, cb) {
    const ext       = path.extname(file.originalname) || ".webm";
    const sessionId = req.params.id || "unknown";
    cb(null, `${sessionId}-${Date.now()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (
    file.mimetype.startsWith("audio/") ||
    file.mimetype === "application/octet-stream"
  ) {
    cb(null, true);
  } else {
    cb(new Error("Not an audio file"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ✅ Wrapped so multer errors NEVER crash the request
// If audio upload fails, submit still works — just without audio
const uploadSingleAudio = (req, res, next) => {
  upload.single("audioFile")(req, res, (err) => {
    if (err) {
      console.error("Audio upload error (non-fatal):", err.message);
      // Continue to controller without the file
      return next();
    }
    next();
  });
};

export { uploadSingleAudio };

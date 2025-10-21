const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs-extra");
const { UPLOADS_DIR } = require("../config");
const log = require("../middleware/logger");
const optionalAuth = require("../middleware/auth");

const router = express.Router();

// Multer
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, unique + path.extname(file.originalname));
    },
});
const upload = multer({ storage });

// Загрузка файла
router.post("/", optionalAuth, upload.single("photo"), (req, res) => {
    if (!req.file) {
        log("Ошибка загрузки файла", req.user?.username || "anonymous");
        return res.status(400).json({ message: "Файл не загружен" });
    }
    log("Файл загружен", req.user?.username || "anonymous", { filename: req.file.filename });
    res.json({ url: `/uploads/${req.file.filename}` });
});

// Удаление файла
router.delete("/", optionalAuth, async (req, res) => {
    const { path: filePath } = req.body;
    if (!filePath) return res.status(400).json({ message: "Не указан путь к файлу" });

    const filename = path.basename(filePath);
    const fullPath = path.join(UPLOADS_DIR, filename);

    try {
        if (await fs.pathExists(fullPath)) {
            await fs.remove(fullPath);
            log("Файл удалён", req.user?.username || "anonymous", { filename });
            return res.json({ status: "ok" });
        } else {
            return res.status(404).json({ message: "Файл не найден" });
        }
    } catch (err) {
        log("Ошибка удаления файла", req.user?.username || "anonymous", { error: err.message });
        return res.status(500).json({ message: "Ошибка удаления файла" });
    }
});

module.exports = router;

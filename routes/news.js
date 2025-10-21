const express = require("express");
const fs = require("fs-extra");
const path = require("path");
const multer = require("multer");
const { DATA_DIR, UPLOADS_DIR } = require("../config");
const log = require("../middleware/logger");
const optionalAuth = require("../middleware/auth");

const router = express.Router();

// ---------------- Multer для загрузки файлов ----------------
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, unique + path.extname(file.originalname));
    },
});
const upload = multer({ storage });

// ---------------- Получение списка новостей ----------------
router.get("/", optionalAuth, async (req, res) => {
    const filePath = path.join(DATA_DIR, "news.json");
    try {
        if (!fs.existsSync(filePath)) await fs.writeJson(filePath, []);
        const news = await fs.readJson(filePath);
        log("Новости загружены", req.user?.username || "anonymous");
        res.json(news);
    } catch (err) {
        console.error("Ошибка при загрузке новостей:", err.message);
        res.status(500).json({ message: "Ошибка сервера" });
    }
});

// ---------------- Добавление новости ----------------
router.post("/", optionalAuth, upload.single("file"), async (req, res) => {
    const filePath = path.join(DATA_DIR, "news.json");
    try {
        const news = (await fs.readJson(filePath)) || [];
        const newItem = {
            title: req.body.title,
            content: req.body.content,
            date: new Date().toLocaleDateString(),
            author: req.user?.username || "anonymous",
            fileUrl: req.file ? `/api/news/download/${req.file.filename}` : null,
            fileName: req.file ? req.file.originalname : null,
        };
        news.push(newItem);
        await fs.writeJson(filePath, news, { spaces: 2 });
        log("Добавлена новость", req.user?.username || "anonymous", { new: newItem });
        res.json(newItem);
    } catch (err) {
        console.error("Ошибка при добавлении новости:", err.message);
        res.status(500).json({ message: "Ошибка сервера" });
    }
});

// ---------------- Редактирование новости ----------------
router.put("/:index", optionalAuth, upload.single("file"), async (req, res) => {
    const { index } = req.params;
    const filePath = path.join(DATA_DIR, "news.json");
    try {
        const news = (await fs.readJson(filePath)) || [];
        const idx = parseInt(index, 10);
        if (idx < 0 || idx >= news.length) {
            return res.status(400).json({ message: "Некорректный индекс" });
        }

        const oldValue = news[idx];
        const newValue = {
            ...oldValue,
            title: req.body.title,
            content: req.body.content,
            author: req.user?.username || "anonymous",
        };
        if (req.file) {
            newValue.fileUrl = `/api/news/download/${req.file.filename}`;
            newValue.fileName = req.file.originalname;
        }

        news[idx] = newValue;
        await fs.writeJson(filePath, news, { spaces: 2 });
        log("Новость обновлена", req.user?.username || "anonymous", { index: idx, new: newValue });
        res.json(newValue);
    } catch (err) {
        console.error("Ошибка при редактировании новости:", err.message);
        res.status(500).json({ message: "Ошибка сервера" });
    }
});

// ---------------- Удаление новости ----------------
router.delete("/:index", optionalAuth, async (req, res) => {
    const { index } = req.params;
    const filePath = path.join(DATA_DIR, "news.json");
    try {
        const news = (await fs.readJson(filePath)) || [];
        const idx = parseInt(index, 10);
        if (idx < 0 || idx >= news.length) {
            return res.status(400).json({ message: "Некорректный индекс" });
        }

        const removed = news.splice(idx, 1);
        await fs.writeJson(filePath, news, { spaces: 2 });
        log("Новость удалена", req.user?.username || "anonymous", { index: idx, removed: removed[0] });
        res.json({ status: "ok", removed: removed[0] });
    } catch (err) {
        console.error("Ошибка при удалении новости:", err.message);
        res.status(500).json({ message: "Ошибка сервера" });
    }
});

// ---------------- Скачивание файла ----------------
router.get("/download/:filename", optionalAuth, async (req, res) => {
    const fileName = req.params.filename;
    const filePath = path.join(UPLOADS_DIR, fileName);

    try {
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ message: "Файл не найден" });
        }

        // Отправка файла безопасно
        res.download(filePath, fileName, (err) => {
            if (err) {
                console.error("Ошибка при скачивании файла:", err.message);
                // Не вызываем res.json(), если заголовки уже отправлены
            } else {
                console.log(`Файл ${fileName} успешно отправлен`);
            }
        });
    } catch (err) {
        console.error("Ошибка при скачивании файла:", err.message);
        if (!res.headersSent) {
            res.status(500).json({ message: "Ошибка сервера при скачивании файла" });
        }
    }
});

module.exports = router;

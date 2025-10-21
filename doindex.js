const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const fs = require("fs-extra");
const path = require("path");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const fetch = require("node-fetch");
const Papa = require("papaparse");

const app = express();
const PORT = 5173;
const SECRET_KEY = "your_secret_key";

// --- Папки и файлы ---
const DATA_DIR = path.join(__dirname, "data");
const CALENDAR_DIR = path.join(DATA_DIR, "calendar");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const LOG_FILE = path.join(DATA_DIR, "server.log");
const REASONS_FILE = path.join(DATA_DIR, "writeoff_reasons.json");

// Создаём папки и файлы, если нет
fs.ensureDirSync(DATA_DIR);
fs.ensureDirSync(CALENDAR_DIR);
fs.ensureDirSync(UPLOADS_DIR);
fs.ensureFileSync(USERS_FILE);
fs.ensureFileSync(REASONS_FILE);

fs.writeJsonSync(USERS_FILE, fs.readJsonSync(USERS_FILE, { throws: false }) || []);
if (!fs.existsSync(REASONS_FILE) || fs.readJsonSync(REASONS_FILE, { throws: false }) === null) {
    fs.writeJsonSync(REASONS_FILE, []);
}

// --- Middleware ---
app.use(cors("*"));
app.use(bodyParser.json());
app.use("/uploads", express.static(UPLOADS_DIR));

// --- Логирование ---
function log(message, user = "anonymous", details = null) {
    const time = new Date().toISOString();
    const line =
        `[${time}] [user: ${user}] ${message}` +
        (details ? ` | details: ${JSON.stringify(details)}` : "") +
        "\n";
    fs.appendFileSync(LOG_FILE, line, "utf8");
    console.log(line.trim());
}

// --- JWT Middleware ---
function optionalAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader) {
        const token = authHeader.split(" ")[1];
        try {
            const decoded = jwt.verify(token, SECRET_KEY);
            req.user = decoded;
        } catch (err) {
            req.user = null;
        }
    } else {
        req.user = null;
    }
    next();
}

// --- Multer для загрузки файлов ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, unique + path.extname(file.originalname));
    },
});
const upload = multer({ storage });

// ---------------- Регистрация ----------------
app.post("/api/register", async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        log("Регистрация: пустые поля");
        return res.status(400).json({ message: "Имя и пароль обязательны" });
    }

    const users = await fs.readJson(USERS_FILE);
    if (users.find(u => u.username === username)) {
        log("Регистрация: пользователь уже существует", username);
        return res.status(400).json({ message: "Пользователь уже существует" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    users.push({ username, password: hashedPassword });
    await fs.writeJson(USERS_FILE, users, { spaces: 2 });

    log("Регистрация успешна", username);
    res.status(201).json({ message: "Пользователь создан" });
});

// ---------------- Логин ----------------
app.post("/api/login", async (req, res) => {
    const { username, password } = req.body;
    const users = await fs.readJson(USERS_FILE);
    const user = users.find(u => u.username === username);
    if (!user) {
        log("Неуспешный вход", username);
        return res.status(400).json({ message: "Неверные данные" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        log("Неуспешный вход (пароль)", username);
        return res.status(400).json({ message: "Неверные данные" });
    }

    const token = jwt.sign({ username }, SECRET_KEY, { expiresIn: "7d" });
    log("Успешный вход", username);
    res.json({ token, username });
});

// ---------------- API загрузки файлов ----------------
app.post("/api/upload", optionalAuth, upload.single("photo"), (req, res) => {
    if (!req.file) {
        log("Ошибка загрузки файла", req.user?.username || "anonymous");
        return res.status(400).json({ message: "Файл не загружен" });
    }
    log("Файл загружен", req.user?.username || "anonymous", { filename: req.file.filename });
    res.json({ url: `/uploads/${req.file.filename}` });
});

// ---------------- Удаление файлов ----------------
app.delete("/api/upload", optionalAuth, async (req, res) => {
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

// ---------------- Writeoff Reasons ----------------
// Получение локального списка
app.get("/api/writeoff-reasons", optionalAuth, async (req, res) => {
    try {
        const reasons = await fs.readJson(REASONS_FILE);
        log("Список причин списания получен", req.user?.username || "anonymous");
        res.json(reasons);
    } catch (err) {
        log("Ошибка чтения причин списания", req.user?.username || "anonymous", { error: err.message });
        res.status(500).json({ message: "Ошибка чтения файла writeoff_reasons.json" });
    }
});

// Обновление данных из Google Sheets
app.post("/api/writeoff-reasons/update", optionalAuth, async (req, res) => {
    const csvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTPYrudRdQkDPMsosA6fS-rpipuWYIajmIVZ7_3wp0uVqpLxZiLtjgctAIjE8vbus93jTupaeajnL7l/pub?output=csv";

    try {
        const response = await fetch(csvUrl);
        const csvText = await response.text();

        const parsed = Papa.parse(csvText, { header: true });
        const reasons = parsed.data.map(row => row["Причины списаний"]).filter(Boolean);

        await fs.writeJson(REASONS_FILE, reasons, { spaces: 2 });
        log("Список причин списания обновлён", req.user?.username || "anonymous");
        res.json({ status: "ok", count: reasons.length });
    } catch (err) {
        log("Ошибка обновления причин списания", req.user?.username || "anonymous", { error: err.message });
        res.status(500).json({ message: "Ошибка обновления данных" });
    }
});
// ---------------- Новости ----------------
const newsStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, unique + path.extname(file.originalname));
    },
});
const newsUpload = multer({ storage: newsStorage });

app.get("/api/news", optionalAuth, async (req, res) => {
    const filePath = path.join(DATA_DIR, "news.json");
    if (!fs.existsSync(filePath)) await fs.writeJson(filePath, []);
    const news = await fs.readJson(filePath);
    log("Новости загружены", req.user?.username || "anonymous");
    res.json(news);
});

app.post("/api/news", optionalAuth, newsUpload.single("file"), async (req, res) => {
    const filePath = path.join(DATA_DIR, "news.json");
    const news = (await fs.readJson(filePath)) || [];

    const newItem = {
        title: req.body.title,
        content: req.body.content,
        date: new Date().toLocaleDateString(),
        author: req.user ? req.user.username : "anonymous",
        fileUrl: req.file ? `/uploads/${req.file.filename}` : null,
        fileName: req.file ? req.file.originalname : null,
    };

    news.push(newItem);
    await fs.writeJson(filePath, news, { spaces: 2 });
    log("Добавлена новость", req.user?.username || "anonymous", { new: newItem });
    res.json(newItem);
});

app.put("/api/news/:index", optionalAuth, newsUpload.single("file"), async (req, res) => {
    const { index } = req.params;
    const filePath = path.join(DATA_DIR, "news.json");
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
        author: req.user ? req.user.username : "anonymous",
    };

    if (req.file) {
        newValue.fileUrl = `/uploads/${req.file.filename}`;
        newValue.fileName = req.file.originalname;
    }

    news[idx] = newValue;
    await fs.writeJson(filePath, news, { spaces: 2 });

    log("Новость обновлена", req.user?.username || "anonymous", { index: idx, new: newValue });
    res.json(newValue);
});

app.delete("/api/news/:index", optionalAuth, async (req, res) => {
    const { index } = req.params;
    const filePath = path.join(DATA_DIR, "news.json");
    const news = (await fs.readJson(filePath)) || [];

    const idx = parseInt(index, 10);
    if (idx < 0 || idx >= news.length) {
        log("Ошибка удаления новости", req.user?.username || "anonymous");
        return res.status(400).json({ message: "Некорректный индекс" });
    }

    const removed = news.splice(idx, 1);
    await fs.writeJson(filePath, news, { spaces: 2 });
    log("Новость удалена", req.user?.username || "anonymous", { index: idx, removed: removed[0] });
    res.json({ status: "ok", removed: removed[0] });
});
app.get("/api/download/:filename", optionalAuth, async (req, res) => {
    const { filename } = req.params;
    const fullPath = path.join(UPLOADS_DIR, filename);

    if (!await fs.pathExists(fullPath)) {
        return res.status(404).json({ message: "Файл не найден" });
    }

    // Отдаём файл с заголовком для скачивания
    res.download(fullPath, filename, (err) => {
        if (err) {
            log("Ошибка при скачивании файла", req.user?.username || "anonymous", { filename, error: err.message });
            res.status(500).json({ message: "Ошибка скачивания файла" });
        } else {
            log("Файл скачан", req.user?.username || "anonymous", { filename });
        }
    });
});

// ---------------- Календарь ----------------
app.get("/api/calendar/:date", optionalAuth, async (req, res) => {
    const { date } = req.params;
    const filePath = path.join(CALENDAR_DIR, `${date}.json`);
    if (!fs.existsSync(filePath)) await fs.writeJson(filePath, {});
    const data = await fs.readJson(filePath);
    const result = { [date]: data };
    log("Календарь загружен", req.user?.username || "anonymous", { date });
    res.json(result);
});

app.post("/api/calendar/:date", optionalAuth, async (req, res) => {
    const { date } = req.params;
    const filePath = path.join(CALENDAR_DIR, `${date}.json`);

    const oldData = fs.existsSync(filePath) ? await fs.readJson(filePath) : {};
    const newData = { ...req.body, author: req.user ? req.user.username : "anonymous" };
    await fs.writeJson(filePath, newData, { spaces: 2 });

    log("Календарь обновлен", req.user?.username || "anonymous", { date, old: oldData, new: newData });
    res.json({ [date]: newData });
});

app.get("/api/calendar", optionalAuth, async (req, res) => {
    const { year, month } = req.query;
    if (!year || !month) return res.status(400).json({ message: "year и month обязательны" });

    const files = await fs.readdir(CALENDAR_DIR);
    const monthData = {};
    const yearNum = parseInt(year, 10);
    const monthNum = parseInt(month, 10);

    for (const file of files) {
        const match = file.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\.json$/);
        if (!match) continue;
        const [_, fYear, fMonth, fDay] = match.map(Number);
        if (fYear === yearNum && fMonth === monthNum) {
            const data = await fs.readJson(path.join(CALENDAR_DIR, file));
            const dateKey = `${fYear}-${String(fMonth).padStart(2, "0")}-${String(fDay).padStart(2, "0")}`;
            monthData[dateKey] = data;
        }
    }

    log("Месячные данные календаря загружены", req.user?.username || "anonymous", { year, month });
    res.json(monthData);
});

// ---------------- PF_values ----------------
app.get("/api/pf_values", optionalAuth, async (req, res) => {
    console.log("Запрос /api/pf_values от", req.headers.host);
    const filePath = path.join(DATA_DIR, "PF_values.json");

    if (!fs.existsSync(filePath)) {
        await fs.writeJson(filePath, {});
    }

    try {
        const data = await fs.readJson(filePath);
        log("PF_values загружены", req.user?.username || "anonymous");
        res.json(data);
    } catch (err) {
        log("Ошибка чтения PF_values", req.user?.username || "anonymous", { error: err.message });
        res.status(500).json({ message: "Ошибка чтения файла PF_values.json" });
    }
});

// ---------------- React build ----------------
const BUILD_DIR = path.join(__dirname, "build");
app.use(express.static(BUILD_DIR));

app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(BUILD_DIR, "index.html"));
});

// ---------------- Запуск сервера ----------------
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

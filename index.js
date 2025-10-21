const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const path = require("path");
const fs = require("fs-extra");
const fetch = require("node-fetch");
const Papa = require("papaparse");
const {
    PORT,
    UPLOADS_DIR,
    DATA_DIR,
    CALENDAR_DIR,
    USERS_FILE,
    REASONS_FILE,
} = require("./config");

const app = express();

// ------------------- Создание папок и файлов -------------------
fs.ensureDirSync(DATA_DIR);
fs.ensureDirSync(CALENDAR_DIR);
fs.ensureDirSync(UPLOADS_DIR);
fs.ensureFileSync(USERS_FILE);
fs.ensureFileSync(REASONS_FILE);
fs.writeJsonSync(USERS_FILE, fs.readJsonSync(USERS_FILE, { throws: false }) || []);
if (!fs.existsSync(REASONS_FILE) || fs.readJsonSync(REASONS_FILE, { throws: false }) === null) {
    fs.writeJsonSync(REASONS_FILE, []);
}
app.use("/uploads", express.static(UPLOADS_DIR));
// ------------------- Middleware -------------------
app.use(cors("*"));
app.use(bodyParser.json());
app.use("/uploads", express.static(UPLOADS_DIR));

// ------------------- Logger -------------------
function log(message, details = null) {
    const time = new Date().toISOString();
    const line =
        `[${time}] ${message}` +
        (details ? ` | details: ${JSON.stringify(details)}` : "") +
        "\n";
    fs.appendFileSync(path.join(DATA_DIR, "server.log"), line, "utf8");
    console.log(line.trim());
}
const WRITE_OFF_REASONS_FILE = path.join(DATA_DIR, "writeoff_reasons.json");
const EMPLOYEES_FILE = path.join(DATA_DIR, "employees.json");
// ------------------- Загрузка причин списания -------------------
// ------------------- Загрузка данных из таблиц -------------------
async function loadServerData() {
    // ------------------- Загрузка причин списания -------------------
    const reasonsCsvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTPYrudRdQkDPMsosA6fS-rpipuWYIajmIVZ7_3wp0uVqpLxZiLtjgctAIjE8vbus93jTupaeajnL7l/pub?output=csv";

    log("Старт загрузки таблицы причин списания...");
    try {
        const response = await fetch(reasonsCsvUrl);
        const csvText = await response.text();

        const parsed = Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true,
            transformHeader: h => h.trim(),
        });

        const reasonKey = parsed.meta.fields.find(k => k.toLowerCase().includes("причины"));
        if (!reasonKey) {
            log("Не найдена колонка с причинами списаний!");
        } else {
            const reasonsArray = parsed.data
                .map((row, index) => {
                    const value = row[reasonKey]?.trim();
                    if (!value) return null;
                    return { id: index + 1, reason: value };
                })
                .filter(Boolean);

            await fs.writeJson(WRITE_OFF_REASONS_FILE, reasonsArray, { spaces: 2 });
            log(`Таблица причин списания успешно загружена, всего ${reasonsArray.length} записей.`);
        }
    } catch (err) {
        log("Ошибка при загрузке таблицы причин списания:", { error: err.message });
    }

    // ------------------- Загрузка данных сотрудников -------------------
    const employeesCsvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTPYrudRdQkDPMsosA6fS-rpipuWYIajmIVZ7_3wp0uVqpLxZiLtjgctAIjE8vbus93jTupaeajnL7l/pub?output=csv";

    log("Старт загрузки таблицы сотрудников...");
    try {
        const response = await fetch(employeesCsvUrl);
        const csvText = await response.text();

        const parsed = Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true,
            transformHeader: h => h.trim(),
        });

        // Найти ключи для сотрудников
        const nameKey = parsed.meta.fields.find(k => k.toLowerCase().includes("ф.и.о"));
        const dateKey = parsed.meta.fields.find(k => k.toLowerCase().includes("дата 1й смены"));
        const positionKey = parsed.meta.fields.find(k => k.toLowerCase().includes("должность"));

        if (!nameKey || !dateKey || !positionKey) {
            log("Не найдены необходимые колонки для сотрудников!");
        } else {
            const employeesArray = parsed.data
                .map(row => ({
                    name: row[nameKey]?.trim() || "",
                    firstShiftDate: row[dateKey]?.trim() || "",
                    position: row[positionKey]?.trim() || ""
                }))
                .filter(emp => emp.name); // исключаем пустые строки

            await fs.writeJson(EMPLOYEES_FILE, employeesArray, { spaces: 2 });
            log(`Данные сотрудников успешно загружены, всего ${employeesArray.length} записей.`);
        }

        // ------------------- Загрузка товаров и ед. изм -------------------
        const itemNameKey = parsed.meta.fields.find(k => k.toLowerCase().includes("наименование"));
        const unitKey = parsed.meta.fields.find(k => k.toLowerCase().includes("ед.изм"));

        if (!itemNameKey || !unitKey) {
            log("Не найдены колонки 'НАИМЕНОВАНИЕ' или 'Ед.изм'!");
        } else {
            const itemsArray = parsed.data
                .map(row => {
                    const name = row[itemNameKey]?.trim();
                    const unit = row[unitKey]?.trim();
                    if (!name || !unit) return null;
                    return { name, unit };
                })
                .filter(Boolean);

            const ITEMS_FILE = path.join(DATA_DIR, "items.json");
            await fs.writeJson(ITEMS_FILE, itemsArray, { spaces: 2 });
            log(`Данные товаров успешно загружены, всего ${itemsArray.length} записей.`);
        }
    } catch (err) {
        log("Ошибка при загрузке данных сотрудников и товаров:", { error: err.message });
    }
}


// Вызов при старте сервера
loadServerData();

// Вызов каждые 10 минут
setInterval(() => {
    log("Автоматический запуск обновления данных...");
    loadServerData();
}, 10 * 60 * 1000); // 10 минут в миллисекундах

// ------------------- Routes -------------------
app.use("/api", require("./routes/auth"));
app.use("/api/upload", require("./routes/upload"));
app.use("/api/news", require("./routes/news"));
app.use("/api/calendar", require("./routes/calendar"));
app.use("/api/pf_values", require("./routes/pf_values"));
app.use("/api/writeoff-reasons", require("./routes/writeoffReasons"));
app.use("/api/employees", require("./routes/employees"));
app.use("/api/data", require("./routes/dataItems"));
app.use("/api/export", require("./routes/exportExcel"));


// ------------------- React build -------------------
const BUILD_DIR = path.join(__dirname, "build");
app.use(express.static(BUILD_DIR));
app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(BUILD_DIR, "index.html"));
});

// ------------------- Запуск сервера -------------------
app.listen(PORT, () => log(`Server running at http://localhost:${PORT}`));

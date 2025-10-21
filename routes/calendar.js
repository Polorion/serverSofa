const express = require("express");
const fs = require("fs-extra");
const path = require("path");
const { CALENDAR_DIR } = require("../config");
const log = require("../middleware/logger");
const optionalAuth = require("../middleware/auth");

const router = express.Router();

// Получение данных конкретной даты
router.get("/:date", optionalAuth, async (req, res) => {
    const { date } = req.params;
    const filePath = path.join(CALENDAR_DIR, `${date}.json`);
    if (!fs.existsSync(filePath)) await fs.writeJson(filePath, {});
    const data = await fs.readJson(filePath);
    log("Календарь загружен", req.user?.username || "anonymous", { date });
    res.json({ [date]: data });
});

// Сохранение данных конкретной даты
router.post("/:date", optionalAuth, async (req, res) => {
    const { date } = req.params;
    const filePath = path.join(CALENDAR_DIR, `${date}.json`);

    const oldData = fs.existsSync(filePath) ? await fs.readJson(filePath) : {};
    const newData = { ...req.body, author: req.user?.username || "anonymous" };
    await fs.writeJson(filePath, newData, { spaces: 2 });

    log("Календарь обновлен", req.user?.username || "anonymous", { date, old: oldData, new: newData });
    res.json({ [date]: newData });
});

// Получение всех данных за месяц
router.get("/", optionalAuth, async (req, res) => {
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

module.exports = router;

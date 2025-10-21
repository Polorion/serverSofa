const express = require("express");
const fs = require("fs-extra");
const fetch = require("node-fetch");
const Papa = require("papaparse");
const { REASONS_FILE } = require("../config");
const log = require("../middleware/logger");
const optionalAuth = require("../middleware/auth");

const router = express.Router();

// Получение локального списка
router.get("/", optionalAuth, async (req, res) => {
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
router.post("/update", optionalAuth, async (req, res) => {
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

module.exports = router;

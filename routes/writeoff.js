const express = require("express");
const fs = require("fs-extra");
const fetch = require("node-fetch");
const Papa = require("papaparse");
const { REASONS_FILE } = require("../config");
const log = require("../middleware/logger");
const optionalAuth = require("../middleware/auth");

const router = express.Router();

// Роут обновления причин списания
router.post("/update", optionalAuth, async (req, res) => {
    console.log(`[${new Date().toISOString()}] Запрос на обновление причин списания`);

    const csvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTPYrudRdQkDPMsosA6fS-rpipuWYIajmIVZ7_3wp0uVqpLxZiLtjgctAIjE8vbus93jTupaeajnL7l/pub?output=csv";

    try {
        const response = await fetch(csvUrl);
        const csvText = await response.text();
        console.log("Первые 500 символов CSV:\n", csvText.slice(0, 500));

        const parsed = Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true,
            transformHeader: h => h.trim()
        });

        console.log("Колонки CSV:", parsed.meta.fields);
        console.log("Количество строк CSV:", parsed.data.length);

        // Ищем колонку с причинами списаний (не чувствительно к регистру)
        const reasonKey = parsed.meta.fields.find(k =>
            k && k.toLowerCase().includes("причины списаний")
        );

        if (!reasonKey) {
            console.error("Не найдена колонка с причинами списаний!");
            return res.status(500).json({ message: "Не найдена колонка с причинами списаний" });
        }

        // Формируем массив причин, уникализируем
        const reasonsArray = parsed.data
            .map((row, index) => {
                const value = row[reasonKey]?.trim();
                if (!value) return null;
                return value;
            })
            .filter(Boolean);

        const uniqueReasons = Array.from(new Set(reasonsArray))
            .map((reason, idx) => ({ id: idx + 1, reason }));

        console.log("Сформированный массив уникальных причин:", uniqueReasons);

        await fs.writeJson(REASONS_FILE, uniqueReasons, { spaces: 2 });
        log("Список причин списания обновлён", req.user?.username || "anonymous");

        res.json({ status: "ok", count: uniqueReasons.length, data: uniqueReasons });
    } catch (err) {
        console.error("Ошибка обновления причин списания:", err);
        res.status(500).json({ message: "Ошибка обновления данных", error: err.message });
    }
});

module.exports = router;

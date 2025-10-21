const express = require("express");
const router = express.Router();
const fs = require("fs-extra");
const path = require("path");
const { DATA_DIR } = require("../config");

const EMPLOYEES_FILE = path.join(DATA_DIR, "employees.json");

// GET /api/employees — возвращает всех сотрудников
router.get("/", async (req, res) => {
    try {
        const employees = await fs.readJson(EMPLOYEES_FILE);
        res.json(employees);
    } catch (err) {
        console.error("Ошибка при чтении employees.json:", err);
        res.status(500).json({ error: "Не удалось загрузить данные сотрудников" });
    }
});

module.exports = router;

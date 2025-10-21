const express = require("express");
const fs = require("fs-extra");
const path = require("path");

const router = express.Router();

const DATA_DIR = path.join(__dirname, "..", "data");
const ITEMS_FILE = path.join(DATA_DIR, "items.json");

// ------------------- GET /api/data/items -------------------
/**
 * Параметры query:
 *  - name: фильтр по названию товара (необязательный)
 *  - unit: фильтр по единице измерения (необязательный)
 */
router.get("/items", async (req, res) => {
    try {
        const items = await fs.readJson(ITEMS_FILE);
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(404).json({ error: "Данные товаров отсутствуют" });
        }

        let filteredItems = items;

        // Фильтрация по имени
        if (req.query.name) {
            const nameQuery = req.query.name.toLowerCase();
            filteredItems = filteredItems.filter(item =>
                item.name.toLowerCase().includes(nameQuery)
            );
        }

        // Фильтрация по единице измерения
        if (req.query.unit) {
            const unitQuery = req.query.unit.toLowerCase();
            filteredItems = filteredItems.filter(item =>
                item.unit.toLowerCase() === unitQuery
            );
        }

        res.json(filteredItems);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Не удалось загрузить данные товаров" });
    }
});

module.exports = router;

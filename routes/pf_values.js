const express = require("express");
const fs = require("fs-extra");
const path = require("path");
const { DATA_DIR } = require("../config");
const log = require("../middleware/logger");
const optionalAuth = require("../middleware/auth");

const router = express.Router();
const PF_FILE = path.join(DATA_DIR, "PF_values.json");

// Получение PF_values
router.get("/", optionalAuth, async (req, res) => {
    if (!fs.existsSync(PF_FILE)) await fs.writeJson(PF_FILE, {});

    try {
        const data = await fs.readJson(PF_FILE);
        log("PF_values загружены", req.user?.username || "anonymous");
        res.json(data);
    } catch (err) {
        log("Ошибка чтения PF_values", req.user?.username || "anonymous", { error: err.message });
        res.status(500).json({ message: "Ошибка чтения файла PF_values.json" });
    }
});

module.exports = router;

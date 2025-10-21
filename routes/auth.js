const express = require("express");
const fs = require("fs-extra");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { USERS_FILE, SECRET_KEY } = require("../config");
const log = require("../middleware/logger");

const router = express.Router();

// Регистрация
router.post("/register", async (req, res) => {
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

// Логин
router.post("/login", async (req, res) => {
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

module.exports = router;

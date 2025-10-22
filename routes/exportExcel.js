const express = require("express");
const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");

const router = express.Router();

// Папки для данных и экспорта
const CALENDAR_DIR = path.join(__dirname, "../data/calendar");
const EXPORT_DIR = path.join(__dirname, "../data/export");

// Создаём папку экспорта, если не существует
if (!fs.existsSync(EXPORT_DIR)) {
    fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

/**
 * Генерация Excel из JSON-файла календаря
 * GET /api/export/from/:date
 */
router.get("/from/:date", async (req, res) => {
    try {
        const { date } = req.params;
        const jsonPath = path.join(CALENDAR_DIR, `${date}.json`);

        // Проверяем наличие JSON-файла
        if (!fs.existsSync(jsonPath)) {
            return res.status(404).json({ message: `Файл ${date}.json не найден` });
        }

        // Читаем данные
        const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

        // Создаём Excel
        const workbook = new ExcelJS.Workbook();

        // ======== Вкладка Заказы ========
        if (Array.isArray(data.order)) {
            const sheet = workbook.addWorksheet("Заказы");
            sheet.columns = [
                { header: "№", key: "index", width: 5 },
                { header: "Наименование", key: "name", width: 40 },
                { header: "План", key: "planned", width: 10 },
                { header: "Факт", key: "done", width: 10 },
                { header: "Причина", key: "reason", width: 30 },
            ];
            data.order.forEach((item, i) => sheet.addRow({ index: i + 1, ...item }));
        }

        // ======== Вкладка Списания ========
        if (Array.isArray(data.writeoff)) {
            const sheet = workbook.addWorksheet("Списания");
            sheet.columns = [
                { header: "№", key: "index", width: 5 },
                { header: "Наименование", key: "name", width: 40 },
                { header: "Кол-во", key: "qty", width: 10 },
                { header: "Статья", key: "reason", width: 30 },
                { header: "Причина", key: "comment", width: 30 },
            ];
            data.writeoff.forEach((item, i) => sheet.addRow({ index: i + 1, ...item }));
        }

        // ======== Вкладка Стажёры ========
        if (Array.isArray(data.trainees)) {
            const sheet = workbook.addWorksheet("Стажёры");
            sheet.columns = [
                { header: "№", key: "index", width: 5 },
                { header: "Имя", key: "name", width: 30 },
                { header: "Комментарий", key: "comment", width: 40 },
            ];
            data.trainees.forEach((item, i) => sheet.addRow({ index: i + 1, ...item }));
        }

        // ======== Вкладка Соусы и напитки ========
        if (Array.isArray(data.saucesDrinks)) {
            const sheet = workbook.addWorksheet("Соусы и напитки");
            sheet.columns = [
                { header: "№", key: "index", width: 5 },
                { header: "Наименование", key: "name", width: 40 },
                { header: "План", key: "planned", width: 10 },
                { header: "Факт", key: "done", width: 10 },
                { header: "Причина", key: "reason", width: 30 },
            ];
            data.saucesDrinks.forEach((item, i) => sheet.addRow({ index: i + 1, ...item }));
        }

        // ======== Инфо ========
        const infoSheet = workbook.addWorksheet("Инфо");
        infoSheet.addRow(["Дата", date]);
        infoSheet.addRow(["Комментарий", data.comment || ""]);
        infoSheet.addRow(["Автор", data.updatedBy || ""]);

        // Путь сохранения файла
        const filePath = path.join(EXPORT_DIR, `report_${date}.xlsx`);

        // Сохраняем файл на сервере
        await workbook.xlsx.writeFile(filePath);

        // Читаем его как бинарный буфер
        const buffer = fs.readFileSync(filePath);

        // Настраиваем заголовки для корректного скачивания
        res.setHeader(
            "Content-Disposition",
            `attachment; filename=report_${date}.xlsx`
        );
        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        // Отправляем файл клиенту
        res.send(buffer);

        console.log(
            `[${new Date().toISOString()}] [user: ${req.user || "null"}] Excel-файл создан из календарного JSON | details: ${JSON.stringify({
                date,
                file: filePath,
            })}`
        );
    } catch (err) {
        console.error("Ошибка при создании Excel:", err);
        res.status(500).json({
            message: "Ошибка при создании Excel",
            error: err.message,
        });
    }
});

module.exports = router;

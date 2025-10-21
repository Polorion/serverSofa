import fetch from "node-fetch";
import { parse } from "csv-parse/sync";
import fs from "fs";
import path from "path";

async function fetchFirstColumn() {
    // 👉 Вставь сюда CSV-ссылку из публикации Google Sheets
    const url = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTPYrudRdQkDPMsosA6fS-rpipuWYIajmIVZ7_3wp0uVqpLxZiLtjgctAIjE8vbus93jTupaeajnL7l/pub?output=csv";

    console.log("Скачиваем CSV по ссылке:", url);

    // Проверяем права на запись в текущую директорию
    try {
        fs.accessSync(process.cwd(), fs.constants.W_OK);
        console.log("Права на запись в текущую директорию: OK");
    } catch (err) {
        console.error("Нет прав на запись в текущую директорию:", process.cwd());
        return;
    }

    // Забираем CSV
    const res = await fetch(url);
    const csvText = await res.text();

    // Парсим CSV
    const records = parse(csvText);

    // Берём первую колонку
    const firstColumn = records.map(row => row[1]);

    console.log("Количество элементов в первой колонке:", firstColumn.length);
    console.log("Первые 10 значений:", firstColumn.slice(0, 10));

    // Абсолютный путь к файлу
    const outputPath = path.resolve(process.cwd(), "first-column.json");

    // Сохраняем JSON
    try {
        fs.writeFileSync(outputPath, JSON.stringify(firstColumn, null, 2), "utf8");
        console.log("✅ Данные сохранены в", outputPath);

        // Проверяем существование файла
        if (fs.existsSync(outputPath)) {
            console.log("Файл реально создан!");
        } else {
            console.warn("Файл не создан, проверьте права доступа.");
        }
    } catch (err) {
        console.error("Ошибка при записи файла:", err);
    }
}

fetchFirstColumn().catch(err => console.error("Ошибка:", err));

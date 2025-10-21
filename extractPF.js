const XLSX = require("xlsx");
const fs = require("fs-extra");
const path = require("path");

// Путь к файлу
const filePath = path.join(__dirname, "БЛАНК остатка сырья и упаковки.xlsx");

if (!fs.existsSync(filePath)) {
    console.error("Файл не найден:", filePath);
    process.exit(1);
}

// Загружаем книгу
const workbook = XLSX.readFile(filePath);

// Объект для хранения значений по листам
const allSheetsValues = {};

workbook.SheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const range = XLSX.utils.decode_range(sheet['!ref']);
    let startRow = null;
    let colIndex = null;

    // Ищем ячейку с текстом, начинающимся на "Дата:"
    for (let R = range.s.r; R <= range.e.r; ++R) {
        for (let C = range.s.c; C <= range.e.c; ++C) {
            const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
            const cell = sheet[cellAddress];
            if (cell && typeof cell.v === 'string' && cell.v.toLowerCase().startsWith("дата:")) {
                startRow = R + 1; // начинаем со строки под заголовком
                colIndex = C;
                break;
            }
        }
        if (startRow !== null) break;
    }

    if (startRow === null || colIndex === null) {
        console.warn(`Заголовок 'Дата:' не найден на листе '${sheetName}'`);
        return;
    }

    // Собираем значения из столбца
    let values = [];
    for (let R = startRow; R <= range.e.r; ++R) {
        const cellAddress = XLSX.utils.encode_cell({ r: R, c: colIndex });
        const cell = sheet[cellAddress];
        if (!cell || cell.v === null || cell.v === "") break;
        values.push(cell.v);
    }

    allSheetsValues[sheetName] = values;
});

// Сохраняем результат в JSON
const outputPath = path.join(__dirname, "Rest_values.json");
fs.writeJsonSync(outputPath, allSheetsValues, { spaces: 2 });

console.log(`Собрано значения с ${Object.keys(allSheetsValues).length} листов. Сохранено в ${outputPath}`);

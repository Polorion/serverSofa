const path = require("path");

const DATA_DIR = path.join(__dirname, "data");
const CALENDAR_DIR = path.join(DATA_DIR, "calendar");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const LOG_FILE = path.join(DATA_DIR, "server.log");
const REASONS_FILE = path.join(DATA_DIR, "writeoff_reasons.json");

const SECRET_KEY = "your_secret_key";
const PORT = 3001;

module.exports = {
    DATA_DIR,
    CALENDAR_DIR,
    UPLOADS_DIR,
    USERS_FILE,
    LOG_FILE,
    REASONS_FILE,
    SECRET_KEY,
    PORT
};

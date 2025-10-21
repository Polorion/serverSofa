const fs = require("fs-extra");
const { LOG_FILE } = require("../config");

function log(message, user = "anonymous", details = null) {
    const time = new Date().toISOString();
    const line =
        `[${time}] [user: ${user}] ${message}` +
        (details ? ` | details: ${JSON.stringify(details)}` : "") +
        "\n";
    fs.appendFileSync(LOG_FILE, line, "utf8");
    console.log(line.trim());
}

module.exports = log;

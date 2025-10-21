const jwt = require("jsonwebtoken");
const { SECRET_KEY } = require("../config");

function optionalAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader) {
        const token = authHeader.split(" ")[1];
        try {
            req.user = jwt.verify(token, SECRET_KEY);
        } catch (err) {
            req.user = null;
        }
    } else {
        req.user = null;
    }
    next();
}

module.exports = optionalAuth;

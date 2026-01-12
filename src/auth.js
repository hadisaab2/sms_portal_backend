const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "CHANGE_ME";
const SUPPLIERS = (() => {
  try {
    return JSON.parse(process.env.SUPPLIERS_JSON || "{}");
  } catch {
    return {};
  }
})();

function normalizeUser(u) {
  return String(u || "").trim().toUpperCase();
}

function loginHandler(req, res) {
  try {
    const username = normalizeUser(req.body.username);
    const password = String(req.body.password || "");

    const expected = SUPPLIERS[username];

    if (!expected || expected !== password) {
      console.log("[AUTH] login failed:", username);
      return res.status(401).json({ message: "Invalid username or password" });
    }

    const token = jwt.sign(
      { supplier: username },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    console.log("[AUTH] login ok:", username);

    return res.json({
      token,
      supplier: { code: username },
    });
  } catch (e) {
    console.error("[AUTH] login error:", e);
    return res.status(500).json({ message: "Login error" });
  }
}

function authMiddleware(req, res, next) {
  try {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) {
      console.log("[AUTH] missing bearer token");
      return res.status(401).json({ message: "Missing token" });
    }

    const token = auth.slice("Bearer ".length).trim();
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (e) {
      console.log("[AUTH] invalid token:", e.message);
      return res.status(401).json({ message: "Invalid token" });
    }

    const supplier = normalizeUser(decoded.supplier);
    if (!supplier) {
      console.log("[AUTH] token missing supplier");
      return res.status(401).json({ message: "Invalid token payload" });
    }

    req.user = { supplier };
    console.log("[AUTH] ok supplier:", supplier);

    next();
  } catch (e) {
    console.error("[AUTH] middleware error:", e);
    return res.status(500).json({ message: "Auth error" });
  }
}

module.exports = {
  loginHandler,
  authMiddleware,
};

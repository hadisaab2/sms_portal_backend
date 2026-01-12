require("dotenv").config();
const express = require("express");
const { loginHandler, authMiddleware } = require("./src/auth");
const {
  getMyEntriesHandler,
  addEntryHandler,
  removeEntryHandler,
} = require("./src/routes/groups");

const app = express();
app.use(express.json({ limit: "1mb" }));

// Log every request
app.use((req, res, next) => {
  console.log(`[REQ] ${req.method} ${req.url}`);
  next();
});

// CORS: allow any localhost port
app.use((req, res, next) => {
  const origin = req.headers.origin;
  require("dotenv").config();
const express = require("express");
const { loginHandler, authMiddleware } = require("./src/auth");
const {
  getMyEntriesHandler,
  addEntryHandler,
  removeEntryHandler,
} = require("./src/routes/groups");

const app = express();
app.use(express.json({ limit: "1mb" }));

// Log every request
app.use((req, res, next) => {
  console.log(`[REQ] ${req.method} ${req.url}`);
  next();
});

// CORS: allow any localhost port
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const ok = !origin || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  if (origin && ok) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (req, res) => res.send("SMS Portal Server OK"));

app.post("/api/auth/login", loginHandler);

app.get("/api/groups/me", authMiddleware, getMyEntriesHandler);
app.post("/api/groups/add", authMiddleware, addEntryHandler);

// ✅ NEW: remove endpoint
app.post("/api/groups/remove", authMiddleware, removeEntryHandler);

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`[SERVER] running on http://localhost:${port}`));

  const ok = !origin || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  if (origin && ok) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (req, res) => res.send("SMS Portal Server OK"));

app.post("/api/auth/login", loginHandler);

app.get("/api/groups/me", authMiddleware, getMyEntriesHandler);
app.post("/api/groups/add", authMiddleware, addEntryHandler);

// ✅ NEW: remove endpoint
app.post("/api/groups/remove", authMiddleware, removeEntryHandler);

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`[SERVER] running on http://localhost:${port}`));

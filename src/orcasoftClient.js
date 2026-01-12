const https = require("https");
const { URL } = require("url");
const querystring = require("querystring");

const ORCA_BASE_URL = process.env.ORCA_BASE_URL;
const ORCA_USER = process.env.ORCA_USER;
const ORCA_PASS = process.env.ORCA_PASS;

const ORCA_BUILD = process.env.ORCA_BUILD || "284.1";
const ORCA_T = process.env.ORCA_T || "353";
const ORCA_TBL_SCR_TYPE = process.env.ORCA_TBL_SCR_TYPE || "622";
const ORCA_CONF_GROUP_ID = process.env.ORCA_CONF_GROUP_ID || "47";
const ORCA_CONF_FIELD_ID = process.env.ORCA_CONF_FIELD_ID || "35320";

const ALLOW_INVALID_TLS = String(process.env.ORCA_ALLOW_INVALID_TLS || "false").toLowerCase() === "true";

// Cache cookie in memory
let cachedCookie = null;
let cachedAt = 0;

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout after ${ms}ms: ${label}`)), ms)
    ),
  ]);
}

function httpRequest({ method, url, headers, body, timeoutMs = 15000 }) {
  return withTimeout(
    new Promise((resolve, reject) => {
      const u = new URL(url);

      const opts = {
        method,
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + (u.search || ""),
        headers: headers || {},
        agent: new https.Agent({ rejectUnauthorized: !ALLOW_INVALID_TLS }),
      };

      const req = https.request(opts, (res) => {
        let chunks = [];
        res.on("data", (d) => chunks.push(d));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
          });
        });
      });

      req.on("error", reject);

      if (body) req.write(body);
      req.end();
    }),
    timeoutMs,
    `${method} ${url}`
  );
}

function extractMonitorCookie(setCookieArray) {
  if (!setCookieArray || !Array.isArray(setCookieArray)) return null;

  const line = setCookieArray.find((c) => c.startsWith("Monitor_Orcasoft_Sms="));
  if (!line) return null;

  return line.split(";")[0].trim(); // "Monitor_Orcasoft_Sms=xxxxx"
}

async function orcaLogin() {
  console.log("[ORCA] login start:", ORCA_BASE_URL);

  const loginUrl = `${ORCA_BASE_URL}/`;

  const form = querystring.stringify({
    u: ORCA_USER,
    p: ORCA_PASS,
  });

  const res = await httpRequest({
    method: "POST",
    url: loginUrl,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": Buffer.byteLength(form),
      "User-Agent": "sms-portal-server",
      "Accept": "text/html,*/*",
      "Origin": ORCA_BASE_URL,
      "Referer": ORCA_BASE_URL + "/",
      "Connection": "keep-alive",
    },
    body: form,
    timeoutMs: 15000,
  });

  console.log("[ORCA] login HTTP:", res.status);

  const setCookie = res.headers["set-cookie"];
  console.log("[ORCA] login set-cookie header exists:", Array.isArray(setCookie) ? "YES" : "NO");

  const monitor = extractMonitorCookie(setCookie);
  console.log("[ORCA] extracted Monitor_Orcasoft_Sms:", monitor ? "YES" : "NO");

  if (!monitor) {
    const got = Array.isArray(setCookie) ? setCookie.join(" | ") : String(setCookie || "");
    throw new Error(
      `Login succeeded but Monitor_Orcasoft_Sms cookie was not returned. set-cookie: ${got}`
    );
  }

  cachedCookie = monitor;
  cachedAt = Date.now();
  return cachedCookie;
}

async function getOrcaCookie() {
  console.log("[ORCA] getOrcaCookie called. cached:", cachedCookie ? "YES" : "NO");

  // refresh every 10 minutes
  if (cachedCookie && Date.now() - cachedAt < 10 * 60 * 1000) return cachedCookie;

  return await orcaLogin();
}

function buildGetDataBody() {
  return querystring.stringify({
    tA: ORCA_T,
    mA: "conf",
    scr_switch: "1",
    tbl_scr_type: ORCA_TBL_SCR_TYPE,
    tz_js: "-120",
    tz_type: "1",
    req_parA: JSON.stringify({
      [ORCA_T]: [`${ORCA_T}02`, `${ORCA_T}04`, `${ORCA_T}10`, `${ORCA_T}20`, `${ORCA_T}21`, `${ORCA_T}50`],
    }),
    order_by: `${ORCA_T}20`,
    asc_desc: "-1",
    row_limit: "300",
    row_offset: "",
    filterA: JSON.stringify({ [`${ORCA_T}02`]: ["and", ["43"]] }),
    getCount: "0",
    build: ORCA_BUILD,
  });
}

function parseGroupEntriesFromGetDataResponse(text) {
  const m = text.match(/\$R_\['353'\]\s*=\s*(\{[\s\S]*?\});/);
  if (!m) return [];

  let obj;
  try {
    obj = JSON.parse(m[1]);
  } catch {
    return [];
  }

  const group = obj[ORCA_CONF_GROUP_ID];
  if (!Array.isArray(group)) return [];

  const listStr = group[3] || "";
  if (!listStr.trim()) return [];

  const items = listStr.split(",").map((s) => s.trim()).filter(Boolean);

  return items.map((it) => {
    const parts = it.split(";");
    return {
      raw: it,
      sender: parts[0] || "",
      countryCode: parts[1] || "",
      supplier: parts[2] || "",
    };
  });
}

async function getAllEntries() {
  console.log("[ORCA] getAllEntries START"); // ✅ you will ALWAYS see this if function is called

  console.log("[ORCA] requesting cookie...");
  const cookie = await getOrcaCookie(); // if it hangs, you’ll see timeout logs from login
  console.log("[ORCA] cookie obtained:", cookie ? "YES" : "NO");

  const url = `${ORCA_BASE_URL}/main-getData.php`;
  const body = buildGetDataBody();

  console.log("[ORCA] calling getData...");
  const res = await httpRequest({
    method: "POST",
    url,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": Buffer.byteLength(body),
      "User-Agent": "sms-portal-server",
      "Accept": "*/*",
      "Origin": ORCA_BASE_URL,
      "Referer": ORCA_BASE_URL + "/",
      "Cookie": cookie,
      "Connection": "keep-alive",
    },
    body,
    timeoutMs: 20000,
  });

  console.log("[ORCA] getData HTTP:", res.status);

  if (res.status !== 200) {
    throw new Error(`Orcasoft getData failed: HTTP ${res.status}`);
  }

  const entries = parseGroupEntriesFromGetDataResponse(res.text);
  console.log("[ORCA] parsed entries:", entries.length);

  return entries;
}

async function updateConfWithList(listStr) {
  console.log("[ORCA] updateConf START");

  const cookie = await getOrcaCookie();

  const url = `${ORCA_BASE_URL}/main-updateConf.php`;

  const confObj = {
    [ORCA_CONF_GROUP_ID]: {
      [ORCA_CONF_FIELD_ID]: listStr,
    },
  };

  const body = querystring.stringify({
    t: ORCA_T,
    scr_switch: "1",
    tbl_scr_type: ORCA_TBL_SCR_TYPE,
    conf: JSON.stringify(confObj),
    build: ORCA_BUILD,
  });

  const res = await httpRequest({
    method: "POST",
    url,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": Buffer.byteLength(body),
      "User-Agent": "sms-portal-server",
      "Accept": "*/*",
      "Origin": ORCA_BASE_URL,
      "Referer": ORCA_BASE_URL + "/",
      "Cookie": cookie,
      "Connection": "keep-alive",
    },
    body,
    timeoutMs: 20000,
  });

  console.log("[ORCA] updateConf HTTP:", res.status);

  if (res.status !== 200) {
    throw new Error(`Orcasoft updateConf failed: HTTP ${res.status}`);
  }

  return true;
}

module.exports = {
  getAllEntries,
  updateConfWithList,
  getOrcaCookie,
};

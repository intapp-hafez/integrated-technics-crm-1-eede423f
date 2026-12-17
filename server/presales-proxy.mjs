import http from "node:http";
import https from "node:https";
import { URL } from "node:url";

const PORT = Number(process.env.PORT || 5003);
const PRESALES_BASE_URL = (process.env.PRESALES_BASE_URL || "https://10.10.12.12:5002").replace(/\/$/, "");
const OFFERS_API_KEY = process.env.OFFERS_API_KEY || "";
const SUPABASE_URL = (process.env.SUPABASE_URL || "https://wzbeyuohnyxacghxkbea.supabase.co").replace(/\/$/, "");
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind6YmV5dW9obnl4YWNnaHhrYmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk3NDAzNzEsImV4cCI6MjA5NTMxNjM3MX0.Pgty7B6TPn5rCo4-FF1CkwhsqKdcGBlxzau3GpZImTI";
const ALLOW_ORIGIN = process.env.CORS_ORIGIN || "*";

// Presales server uses a self-signed TLS certificate on the internal LAN
const presalesAgent = new https.Agent({
  rejectUnauthorized: process.env.PRESALES_TLS_INSECURE === "false",
});

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOW_ORIGIN);
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
}

function sendJson(res, status, body) {
  setCors(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function verifySupabaseUser(authHeader) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!resp.ok) return null;
    const user = await resp.json();
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

function proxyPresalesGet(targetUrl, res, { stream = false } = {}) {
  const parsed = new URL(targetUrl);
  const client = parsed.protocol === "https:" ? https : http;
  const req = client.request(
    parsed,
    {
      method: "GET",
      agent: parsed.protocol === "https:" ? presalesAgent : undefined,
      headers: {
        "x-api-key": OFFERS_API_KEY,
        Accept: stream ? "*/*" : "application/json",
      },
    },
    (upstream) => {
      setCors(res);
      if (stream) {
        const headers = {};
        if (upstream.headers["content-type"]) headers["Content-Type"] = upstream.headers["content-type"];
        if (upstream.headers["content-disposition"]) {
          headers["Content-Disposition"] = upstream.headers["content-disposition"];
        }
        if (upstream.headers["content-length"]) headers["Content-Length"] = upstream.headers["content-length"];
        res.writeHead(upstream.statusCode || 502, headers);
        upstream.pipe(res);
        return;
      }

      const chunks = [];
      upstream.on("data", (c) => chunks.push(c));
      upstream.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        res.writeHead(upstream.statusCode || 502, {
          "Content-Type": upstream.headers["content-type"] || "application/json; charset=utf-8",
        });
        res.end(raw);
      });
    },
  );

  req.on("error", (err) => {
    console.error("[presales-proxy] upstream error:", err.message);
    sendJson(res, 502, { error: `Presales server unreachable: ${err.message}` });
  });
  req.end();
}

function fetchPresalesOffersJson(leadId) {
  return new Promise((resolve) => {
    const parsed = new URL(`${PRESALES_BASE_URL}/api/leads/${encodeURIComponent(leadId)}/offers`);
    const client = parsed.protocol === "https:" ? https : http;
    const req = client.request(
      parsed,
      {
        method: "GET",
        agent: parsed.protocol === "https:" ? presalesAgent : undefined,
        headers: { "x-api-key": OFFERS_API_KEY, Accept: "application/json" },
      },
      (upstream) => {
        const chunks = [];
        upstream.on("data", (c) => chunks.push(c));
        upstream.on("end", () => {
          if (upstream.statusCode !== 200) {
            resolve(null);
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            resolve(null);
          }
        });
      },
    );
    req.on("error", () => resolve(null));
    req.end();
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== "GET" && req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  if (!OFFERS_API_KEY) {
    sendJson(res, 503, { error: "OFFERS_API_KEY is not configured on proxy server" });
    return;
  }

  const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (reqUrl.pathname === "/api/presales/health") {
    sendJson(res, 200, { ok: true });
    return;
  }

  // Verify user is logged into Supabase CRM before calling Presales
  const user = await verifySupabaseUser(req.headers.authorization);
  if (!user) {
    sendJson(res, 401, { error: "Unauthorized: valid CRM login required" });
    return;
  }

  // 0) POST /api/presales/offers/batch { leadIds: string[] }
  if (req.method === "POST" && reqUrl.pathname === "/api/presales/offers/batch") {
    try {
      const body = await readJsonBody(req);
      const leadIds = Array.isArray(body?.leadIds)
        ? body.leadIds.filter((x) => typeof x === "string" && x.length > 0)
        : [];
      const results = [];
      const concurrency = 10;
      for (let i = 0; i < leadIds.length; i += concurrency) {
        const slice = leadIds.slice(i, i + concurrency);
        const batchRes = await Promise.all(slice.map((id) => fetchPresalesOffersJson(id)));
        for (const item of batchRes) {
          if (item && Array.isArray(item.offers) && item.offers.length > 0) {
            results.push(item);
          }
        }
      }
      sendJson(res, 200, { items: results });
    } catch {
      sendJson(res, 400, { error: "Invalid JSON body" });
    }
    return;
  }

  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  // 1) GET /api/presales/leads/:leadId/offers
  const offersMatch = reqUrl.pathname.match(/^\/api\/presales\/leads\/([a-zA-Z0-9-]+)\/offers$/);
  if (offersMatch) {
    const leadId = offersMatch[1];
    const qs = reqUrl.searchParams.get("all_versions") === "1" ? "?all_versions=1" : "";
    proxyPresalesGet(`${PRESALES_BASE_URL}/api/leads/${encodeURIComponent(leadId)}/offers${qs}`, res);
    return;
  }

  // 2) GET /api/presales/file?url=<signed_presales_url>
  if (reqUrl.pathname === "/api/presales/file") {
    const fileUrl = reqUrl.searchParams.get("url") || "";
    const allowedPrefix = `${PRESALES_BASE_URL}/api/offers/file/`;
    if (!fileUrl.startsWith(allowedPrefix)) {
      sendJson(res, 400, { error: "Invalid file URL" });
      return;
    }
    proxyPresalesGet(fileUrl, res, { stream: true });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[presales-proxy] listening on http://0.0.0.0:${PORT} -> ${PRESALES_BASE_URL}`);
});

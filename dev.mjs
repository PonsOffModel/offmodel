// Local server: the static page plus the functions in api/, without the Vercel CLI.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT) || 4173;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".png": "image/png", ".txt": "text/plain; charset=utf-8" };
const API = new Set(["/api/chat", "/api/pons", "/api/logo", "/api/agents", "/api/mcp", "/mcp", "/api/me", "/api/wallet", "/api/economy", "/api/launch", "/api/xmodel"]);
const OPEN = /^(?:[\w-]+\.html|favicon\.ico|app\.webmanifest|src[/\\][\w.-]+)$/;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  res.status = (n) => { res.statusCode = n; return res; };
  res.json = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
  try {
    if (/^\/x\/[\w.]+$/.test(pathname)) return await (await import("./api/x.js")).default(req, res);
    if (pathname.startsWith("/coin/")) return await (await import("./api/coin.js")).default(req, res);
    if (API.has(pathname)) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString();
      try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
      return await (await import(`./api/${pathname.split("/").pop()}.js`)).default(req, res);
    }
    const file = normalize(pathname === "/" ? "index.html" : /^\/(launch|nft|market|deploy|watch|dashboard|economy|agents|docs|developers)$/.test(pathname) ? `${pathname.slice(1)}.html` : decodeURIComponent(pathname).slice(1)).split(sep).join("/");
    if (!OPEN.test(file)) throw new Error("not public");
    const data = await readFile(join(root, file));
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  } catch (err) {
    if (!res.headersSent) res.writeHead(404, { "content-type": "text/plain" });
    res.end(err.code === "ENOENT" || err.message === "not public" ? "Not found" : String(err.message));
  }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));

// Tiny static server for local development: npm start  ->  http://localhost:5500
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
const root = join(process.cwd(), "SafeRoutePH");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  if (p.endsWith("/")) p += "index.html";
  try {
    res.writeHead(200, { "Content-Type": types[extname(p)] || "application/octet-stream" });
    res.end(await readFile(join(root, p)));
  } catch { res.writeHead(404); res.end("Not found"); }
}).listen(5500, () => console.log("SafeRoute PH on http://localhost:5500"));

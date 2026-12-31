// Local frontend preview with history fallback for client-side routes.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./src/main/resources/static/", import.meta.url));
const types = {".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".svg":"image/svg+xml", ".png":"image/png", ".woff2":"font/woff2"};
const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
    try {
        const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
        const file = resolve(root, "." + (extname(pathname) ? pathname : "/index.html"));
        if (!file.startsWith(resolve(root) + sep)) {res.writeHead(404).end(); return;}
        const content = await readFile(file);
        res.writeHead(200, {"Content-Type": types[extname(file)] || "application/octet-stream"});
        res.end(content);
    } catch {res.writeHead(404).end("Not found");}
}).listen(port, "127.0.0.1", () => console.log("Clean Laundry preview: http://127.0.0.1:" + port));

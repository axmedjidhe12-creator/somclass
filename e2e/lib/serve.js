// Serves the built web app as deploy/nginx does: the same security headers, files
// of the build, and index.html for every other path.
import http from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const TYPES = {
  ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".txt": "text/plain",
};

/** `root` is the repository, `dist` the build; the page talks to the API at `api`. */
export function serve({ root, dist, port, api }) {
  const conf = readFileSync(join(root, "deploy", "nginx", "security-headers.conf"), "utf8");
  const headers = [...conf.matchAll(/add_header (\S+) "([^"]+)"/g)]
    .map(([, name, value]) => [name, value.replaceAll("https://api.somclass.com", api)])
    // Not over plain http on this computer
    .filter(([name]) => name !== "Strict-Transport-Security");
  // Pictures made after the build (npm run pictures) come from public/
  const fallback = join(root, "frontend", "public");
  const isFile = (path) => existsSync(path) && statSync(path).isFile();

  const server = http.createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
    if (path.startsWith("..")) return res.writeHead(400).end();
    for (const [name, value] of headers) res.setHeader(name, value);
    let file = join(dist, path);
    if (!isFile(file)) {
      if (isFile(join(fallback, path))) file = join(fallback, path);
      // A missing file of the build is missing, as on the server
      else if (path.startsWith("assets")) return res.writeHead(404).end();
      else file = join(dist, "index.html");
    }
    res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    // localhost may be ::1 or 127.0.0.1: listen on both, as the API does
    server.listen(port, () => resolve(server));
  });
}

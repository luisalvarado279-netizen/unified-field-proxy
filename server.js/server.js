// Proxy HTTPS -> HTTP para canales HLS de Unified Field (Node, Render)
// Uso: https://<servicio>.onrender.com/?url=http://45.166.93.156:9999/play/a0f3/index.m3u8
// Tambien acepta /.netlify/functions/proxy?url=...
const http = require("http");

const ALLOWED = new Set([
  "138.121.15.230",
  "158.172.217.18",
  "168.196.127.137",
  "181.224.200.5",
  "181.78.106.127",
  "181.78.12.119",
  "181.78.14.26",
  "181.78.211.244",
  "181.78.79.131",
  "181.78.8.199",
  "186.33.57.100",
  "190.14.10.19",
  "190.61.42.218",
  "190.93.224.42",
  "200.115.120.1",
  "200.59.191.177",
  "23.237.104.106",
  "38.134.250.110",
  "38.194.226.190",
  "38.211.118.56",
  "38.224.231.176",
  "4.30.180.36",
  "45.166.93.156",
  "45.170.130.224",
  "45.171.64.30",
  "45.184.109.10",
  "45.185.163.75",
  "45.228.234.9",
  "45.70.168.162",
  "45.70.201.81",
  "90.163.85.113",
  "cdn2.ujjina.com",
]);

const PORT = process.env.PORT || 10000;

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, "http://localhost");
    if (reqUrl.pathname === "/" && !reqUrl.searchParams.has("url")) {
      res.writeHead(200, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" });
      res.end("Unified Field HLS proxy OK. Uso: /?url=http://...m3u8");
      return;
    }
    const target = reqUrl.searchParams.get("url");
    if (!target || !/^https?:\/\//i.test(target)) {
      res.writeHead(400, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" });
      res.end("Falta ?url=http://...");
      return;
    }
    let t;
    try { t = new URL(target); } catch {
      res.writeHead(400, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" });
      res.end("URL invalida");
      return;
    }
    if (!ALLOWED.has(t.hostname)) {
      res.writeHead(403, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" });
      res.end("Origen no permitido");
      return;
    }
    const upstream = await fetch(target, { headers: { "User-Agent": "Mozilla/5.0" } });
    const ct = (upstream.headers.get("content-type") || "").toLowerCase();
    const isPlaylist = target.includes(".m3u8") || ct.includes("mpegurl") || ct.includes("x-mpegurl");
    const host = req.headers.host;
    const selfBase = `https://${host}/?url=`;
    const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" };
    if (!isPlaylist) {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, { ...headers, "Content-Type": ct || "application/octet-stream" });
      res.end(buf);
      return;
    }
    let text = await upstream.text();
    text = text.replace(/https?:\/\/[^\s"'\\]+/g, (m) => {
      if (m.startsWith(selfBase)) return m;
      return selfBase + encodeURIComponent(m);
    });
    text = text.split("\n").map((line) => {
      const l = line.trim();
      if (!l || l.startsWith("#")) return line;
      if (l.startsWith(selfBase) || l.startsWith("http")) return line;
      const abs = new URL(l, target).toString();
      return selfBase + encodeURIComponent(abs);
    }).join("\n");
    res.writeHead(upstream.status, { ...headers, "Content-Type": "application/vnd.apple.mpegurl" });
    res.end(text);
  } catch (err) {
    res.writeHead(502, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" });
    res.end("Error del proxy: " + err.message);
  }
});

server.listen(PORT, () => console.log("Proxy escuchando en el puerto " + PORT));


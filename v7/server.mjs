// ============================================================
// AI 内容运营中心 V7.0 · 独立本地预览服务（只读）
// 端口 3101（独立，不碰 :3001 线上/本地 V6）
// 职责：① 静态服务 v7/ 前端 ② 代理数据到 :3001 /api/*（复用真实业务数据）
//       ③ 仅 GET/只读；任何写入请求一律 405 拦截，不落库、不改数据
// 不修改 src/server.mjs、不 push、不部署
// ============================================================
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = import.meta.dirname;
const ROOT = join(__dirname, "..");            // wechat-ops-center
const V7DIR = join(ROOT, "v7");
const PORT = Number(process.env.V7_PORT) || 3101;
const UPSTREAM = "http://localhost:3001";     // 数据源：现有 V6 本地服务（只读代理）

const MIME = { ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".ico":"image/x-icon" };

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  let p = decodeURIComponent(u.pathname);

  // ① 数据代理：/api/* → :3001（仅 GET）
  if (p.startsWith("/api/")) {
    if (req.method !== "GET") { res.writeHead(405, {"content-type":"application/json"}); res.end(JSON.stringify({error:"V7预览为只读环境，禁止写入"})); return; }
    try {
      const r = await fetch(`${UPSTREAM}${u.pathname}${u.search}`, { redirect: "follow" });
      const body = await r.text();
      res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json", "access-control-allow-origin":"*" });
      res.end(body);
    } catch (e) {
      // 上游 :3001 未启动时给出明确提示（不伪造数据）
      res.writeHead(503, {"content-type":"application/json; charset=utf-8"});
      res.end(JSON.stringify({ error: "UPSTREAM_UNAVAILABLE", detail: "本地 :3001 数据服务未启动，无法代理数据。请先启动 V6 数据服务（node src/server.mjs）。" }));
    }
    return;
  }

  // 任何非 GET 的写操作（除 /api 已拦）一律 405
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, {"content-type":"application/json"}); res.end(JSON.stringify({error:"V7预览为只读环境"})); return;
  }

  // ② 静态资源（v7/ 目录）
  if (p === "/" || p === "/index.html") p = "/index.html";
  let file = join(V7DIR, p.replace(/^\/+/,""));
  // 防止目录穿越
  if (!file.startsWith(V7DIR)) { res.writeHead(403); res.end("403"); return; }
  if (!existsSync(file)) { res.writeHead(404,{"content-type":"text/plain"}); res.end("404 Not Found: "+p); return; }
  const st = statSync(file);
  if (st.isDirectory()) { res.writeHead(403); res.end("403 dir"); return; }
  const ext = file.slice(file.lastIndexOf("."));
  res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream", "cache-control": ext===".html"?"no-cache":"public, max-age=60" });
  res.end(readFileSync(file));
});

server.listen(PORT, () => {
  // 校验上游 :3001 是否可用
  fetch(UPSTREAM + "/api/health").then(r => r.text()).then(()=>{
    console.log(JSON.stringify({ state:"RUNNING", port:PORT, upstream:UPSTREAM, upstreamOk:true, note:"V7 独立预览，只读代理 :3001 数据" }));
  }).catch(()=>{
    console.log(JSON.stringify({ state:"RUNNING", port:PORT, upstream:UPSTREAM, upstreamOk:false, note:"上游 :3001 暂不可用，数据接口将返回 503 提示" }));
  });
});

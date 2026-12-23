/** Serves the fixture site, once unchanged and once with each case's change applied. */
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import type { Routes, SelfTestCase } from "./cases.ts";

const CHART = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200"><rect width="640" height="200" fill="#e8eef7"/><rect x="60" y="120" width="60" height="60" fill="#0b57b7"/><rect x="260" y="60" width="60" height="120" fill="#0b57b7"/></svg>`;

const COMMON: Routes = {
  "/chart.svg": { type: "image/svg+xml", body: CHART },
  "/app.js": { type: "text/javascript", body: 'document.getElementById("search").addEventListener("submit",(e)=>e.preventDefault());' },
};

export interface FixtureServer {
  url: string;
  close: () => Promise<void>;
}

export async function serveFixture(change?: Pick<SelfTestCase, "edit" | "routes">, port = 0): Promise<FixtureServer> {
  const original = await readFile(fileURLToPath(new URL("../../fixtures/site/index.html", import.meta.url)), "utf8");
  const html = change ? change.edit(original) : original;
  const routes: Routes = { ...COMMON, ...change?.routes, "/": { type: "text/html; charset=utf-8", body: html } };
  const server: Server = createServer((request, response) => {
    const route = routes[new URL(request.url ?? "/", "http://localhost").pathname];
    if (!route) return void response.writeHead(404).end("Not found");
    setTimeout(() => response.writeHead(200, { "content-type": route.type, "cache-control": "no-store" }).end(route.body), route.delayMs ?? 0);
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

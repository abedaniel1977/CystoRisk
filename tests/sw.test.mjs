import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const scope = "https://example.test/cystorisk/";
const prefix = `cystorisk:${encodeURIComponent(scope)}:`;

function worker({ network = async () => new Response("online"), caches = new Map(), script = source } = {}) {
  const listeners = {};
  const deleted = [];
  let precache = [];
  runInNewContext(script, {
    URL, Request, Response,
    caches: {
      open: async (key) => {
        if (!caches.has(key)) caches.set(key, new Map());
        const entries = caches.get(key);
        return {
          addAll: async (requests) => {
            precache = [...requests];
            const responses = await Promise.all(precache.map(async (request) => {
              const response = await network(request);
              if (!response.ok) throw new Error("precache failed");
              return [request.url, response];
            }));
            for (const [url, response] of responses) entries.set(url, response);
          },
          match: async (url) => entries.get(url)?.clone(),
        };
      },
      keys: async () => [...caches.keys()],
      delete: async (key) => { deleted.push(key); return caches.delete(key); },
    },
    self: {
      registration: { scope },
      clients: { claim: async () => {} },
      addEventListener: (type, listener) => { listeners[type] = listener; },
    },
  });
  return {
    deleted,
    install: async () => {
      await new Promise((resolve) => listeners.install({ waitUntil: resolve }));
      return precache;
    },
    activate: () => new Promise((resolve) => listeners.activate({ waitUntil: resolve })),
    fetch: (path = "index.html", { method = "GET", mode = "same-origin" } = {}) => {
      let response;
      listeners.fetch({
        request: { url: new URL(path, scope).href, method, mode },
        respondWith: (promise) => { response = promise; },
      });
      return response;
    },
  };
}

test("ativação limpa somente versões antigas do mesmo escopo", async () => {
  const caches = new Map([prefix + "old", "other-project", "cystorisk:another-scope:v9"].map((key) => [key, new Map()]));
  const serviceWorker = worker({ caches });
  await serviceWorker.install();
  await serviceWorker.activate();
  assert.deepEqual(serviceWorker.deleted, [prefix + "old"]);
});

test("precache inclui o módulo de campos e contém somente caminhos locais existentes", async () => {
  const requests = await worker().install();
  assert.ok(requests.some((request) => request.url === scope + "js/fields.js"));
  for (const request of requests) {
    assert.equal(request.cache, "reload");
    assert.ok(request.url.startsWith(scope));
    const file = request.url.slice(scope.length) || "./";
    assert.doesNotThrow(() => readFileSync(new URL("../" + (file === "./" ? "index.html" : file), import.meta.url)));
  }
});

test("navegação offline em subdiretório usa a página canônica mesmo com parâmetros", async () => {
  const serviceWorker = worker({ network: async (request) => new Response(request.url) });
  await serviceWorker.install();
  for (const page of ["", "index.html"]) {
    const response = await serviceWorker.fetch(page + "?lang=pt&source=bookmark", { mode: "navigate" });
    assert.equal(await response.text(), scope + page);
  }
});

test("somente GET de recursos da aplicação entra no cache", async () => {
  const serviceWorker = worker();
  await serviceWorker.install();
  assert.equal(serviceWorker.fetch("index.html", { method: "POST" }), undefined);
  assert.equal(serviceWorker.fetch("../other.html?lang=pt", { mode: "navigate" }), undefined);
  assert.equal(serviceWorker.fetch("https://example.org/index.html?lang=pt", { mode: "navigate" }), undefined);
  assert.equal(serviceWorker.fetch("js/app.js?v=other"), undefined);
  assert.equal(serviceWorker.fetch("index.html?lang=pt"), undefined);
  assert.equal(await (await serviceWorker.fetch()).text(), "online");
});

test("a versão anterior continua coerente enquanto a nova aguarda ativação", async () => {
  const caches = new Map();
  let release = "old";
  const network = async () => new Response(release);
  const oldWorker = worker({ caches, network, script: source.replace('"v9"', '"previous"') });
  await oldWorker.install();
  release = "new";
  const newWorker = worker({ caches, network });
  await newWorker.install();
  for (const path of ["index.html", "js/app.js", "js/fields.js"]) {
    assert.equal(await (await oldWorker.fetch(path)).text(), "old");
  }
  await newWorker.activate();
  assert.deepEqual(newWorker.deleted, [prefix + "previous"]);
  for (const path of ["index.html", "js/app.js", "js/fields.js"]) {
    assert.equal(await (await newWorker.fetch(path)).text(), "new");
  }
});

test("falha HTTP ou de rede na instalação não substitui a versão ativa", async () => {
  const caches = new Map();
  const oldWorker = worker({ caches, script: source.replace('"v9"', '"previous"') });
  await oldWorker.install();
  for (const network of [
    async (request) => new Response("not found", { status: request.url.endsWith("fields.js") ? 404 : 200 }),
    async () => { throw new Error("offline"); },
  ]) {
    const newWorker = worker({ caches, network });
    await assert.rejects(newWorker.install());
    assert.equal(await (await oldWorker.fetch("js/fields.js")).text(), "online");
    assert.equal((await newWorker.fetch("js/fields.js")).type, "error");
  }
});

// Teste de carga (k6) da navegação pública: busca, perfil do prestador e
// healthcheck, passando pelo nginx e pelas réplicas.
//
//   pnpm prod:loadtest            carga: sobe até 100 usuários virtuais (~3 min)
//   pnpm prod:loadtest:smoke      fumaça: 5 usuários por 20 s
import http from "k6/http";
import { check, group, sleep } from "k6";
import { Counter } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "https://nginx";
const HOST = __ENV.HOST_HEADER || "localhost";
const SMOKE = __ENV.PROFILE === "smoke";

const PROVIDERS = Array.from(
  { length: 15 },
  (_, index) => `demo-provider-${String(index + 1).padStart(2, "0")}`,
);
const SERVICES = ["eletricista", "encanador", "diarista", "pintor"];

const replicas = new Counter("replica_hits");

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: {
    browse: SMOKE
      ? { executor: "constant-vus", vus: 5, duration: "20s" }
      : {
          executor: "ramping-vus",
          startVUs: 0,
          stages: [
            { duration: "30s", target: 20 },
            { duration: "60s", target: 50 },
            { duration: "30s", target: 100 },
            { duration: "30s", target: 100 },
            { duration: "20s", target: 0 },
          ],
          gracefulRampDown: "10s",
        },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800", "p(99)<1500"],
    checks: ["rate>0.99"],
    "http_req_duration{page:search}": ["p(95)<800"],
    "http_req_duration{page:profile}": ["p(95)<800"],
    "http_req_duration{page:health}": ["p(95)<300"],
  },
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function get(path, page) {
  const response = http.get(`${BASE_URL}${path}`, {
    headers: { Host: HOST },
    tags: { page },
  });
  const servedBy = response.headers["X-Served-By"];
  if (servedBy) replicas.add(1, { replica: servedBy });
  return response;
}

export default function browse() {
  group("busca", () => {
    const response = get(`/buscar?servico=${pick(SERVICES)}`, "search");
    check(response, {
      "busca: 200": (r) => r.status === 200,
      "busca: página certa": (r) => r.body.includes("Encontre um prestador"),
    });
  });
  sleep(1);

  group("perfil", () => {
    const response = get(`/prestador/${pick(PROVIDERS)}`, "profile");
    check(response, {
      "perfil: 200": (r) => r.status === 200,
      "perfil: sem telefone": (r) => !/\(\d{2}\) 9\d{4}-\d{4}/.test(r.body),
    });
  });
  sleep(1);

  group("health", () => {
    const response = get("/api/health", "health");
    check(response, {
      "health: 200": (r) => r.status === 200,
      "health: banco ok": (r) => r.json("database.ok") === true,
    });
  });
  sleep(1);
}

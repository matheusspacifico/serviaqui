// Mede a criação do perfil de prestador (T6.1 / AT27–AT29): do primeiro toque
// no formulário até o aviso "Perfil criado.", digitando no ritmo de uma pessoa.
// De quebra confere o telefone: aparece para o dono, não aparece na página
// pública e sai certo no link de contato.
//
//   pnpm perf:profile
//   BASE_URL=https://localhost RUNS=5 TYPE_DELAY_MS=120 pnpm perf:profile
//
// Usa o Playwright instalado com o @playwright/cli global (ver package.json).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { chromium } = require("playwright");

const BASE_URL = process.env.BASE_URL || "https://localhost";
const RUNS = Number(process.env.RUNS || 5);
const TYPE_DELAY_MS = Number(process.env.TYPE_DELAY_MS || 120);
const PAUSE_MS = Number(process.env.PAUSE_MS || 600);
const LIMIT_MS = 30_000;
const PHONE = "11912345678";

async function run(browser, index) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const stamp = `${Date.now()}-${index}`;
  const pause = () => page.waitForTimeout(PAUSE_MS);

  await page.goto(`${BASE_URL}/sign-up?redirectTo=%2Fdashboard%2Fprestador`);
  await page.getByLabel("Nome").fill("Perfil Medido");
  await page.getByLabel("E-mail").fill(`perf-${stamp}@serviaqui.invalid`);
  await page.getByLabel("Senha").fill("senha-de-medicao-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL("**/dashboard/prestador");
  await page.getByRole("button", { name: "Criar perfil" }).waitFor();

  const begin = Date.now();
  await page.getByLabel("Telefone").click();
  await page.getByLabel("Telefone").pressSequentially(PHONE, { delay: TYPE_DELAY_MS });
  await pause();
  await page.getByText("Eletricista", { exact: true }).click();
  await pause();
  await page.locator("#state").click();
  await page.getByRole("option", { name: "SP", exact: true }).click();
  await pause();
  await page.locator("#city").click();
  await page
    .getByRole("combobox", { name: "Cidade" })
    .pressSequentially("São Carl", { delay: TYPE_DELAY_MS });
  await page.getByRole("option", { name: "São Carlos", exact: true }).click();
  await pause();
  await page.locator("#neighborhoods").click();
  await page.locator("#neighborhoods").pressSequentially("Centro", { delay: TYPE_DELAY_MS });
  await pause();
  const submit = Date.now();
  await page.getByRole("button", { name: "Criar perfil" }).click();
  await page.getByText("Perfil criado.").waitFor();
  const totalMs = Date.now() - begin;
  const saveMs = Date.now() - submit;

  await page.waitForURL("**/dashboard");
  const href = await page
    .locator('a[href^="/prestador/"]')
    .first()
    .getAttribute("href");

  await page.goto(`${BASE_URL}/dashboard/prestador`);
  const ownerSeesPhone =
    (await page.getByLabel("Telefone").inputValue()) === "(11) 91234-5678";

  const response = await page.goto(`${BASE_URL}${href}`);
  const html = await response.text();
  const publicHidesPhone = !html.includes(PHONE) && !html.includes("91234-5678");

  const contact = page.waitForResponse(
    (r) => r.request().method() === "POST" && !!r.request().headers()["next-action"],
  );
  await page.getByRole("button", { name: "Ligar" }).click();
  const contactBody = await (await contact).text();
  const contactHasPhone = contactBody.includes(`tel:+55${PHONE}`);

  await context.close();
  return { totalMs, saveMs, ownerSeesPhone, publicHidesPhone, contactHasPhone };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

(async () => {
  // channel "chromium": o Chromium completo em modo headless, que é o que o
  // @playwright/cli instala.
  const browser = await chromium.launch({ channel: "chromium" });
  const results = [];
  try {
    for (let index = 0; index < RUNS; index += 1) {
      const result = await run(browser, index);
      results.push(result);
      console.log(
        `execução ${index + 1}: ${(result.totalMs / 1000).toFixed(1)} s no total, ` +
          `${result.saveMs} ms entre o clique em "Criar perfil" e o aviso`,
      );
    }
  } finally {
    await browser.close();
  }

  const totals = results.map((r) => r.totalMs);
  const saves = results.map((r) => r.saveMs);
  const summary = {
    baseUrl: BASE_URL,
    runs: RUNS,
    typeDelayMs: TYPE_DELAY_MS,
    pauseMs: PAUSE_MS,
    totalSeconds: {
      min: Math.min(...totals) / 1000,
      median: median(totals) / 1000,
      max: Math.max(...totals) / 1000,
    },
    saveMs: {
      min: Math.min(...saves),
      median: median(saves),
      max: Math.max(...saves),
    },
    under30s: totals.every((ms) => ms < LIMIT_MS),
    ownerSeesPhone: results.every((r) => r.ownerSeesPhone),
    publicHidesPhone: results.every((r) => r.publicHidesPhone),
    contactHasPhone: results.every((r) => r.contactHasPhone),
  };
  console.log(JSON.stringify(summary, null, 2));

  const ok =
    summary.under30s &&
    summary.ownerSeesPhone &&
    summary.publicHidesPhone &&
    summary.contactHasPhone;
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

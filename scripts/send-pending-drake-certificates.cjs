const crypto = require("crypto");

const importId = Number(process.env.IMPORT_ID);
const limit = Number(process.env.LIMIT || 5);
const userId = Number(process.env.USER_ID);
const secret =
  process.env.JWT_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  process.env.AUTH_SECRET ||
  "fallback-secret";
const drakeBaseUrl = String(process.env.DRAKE_API_BASE_URL || "")
  .trim()
  .replace(/\/+$/, "");
const drakeEnvironment = String(process.env.DRAKE_ENVIRONMENT || "").toLowerCase();

if (!Number.isInteger(importId) || importId <= 0) {
  throw new Error("Defina IMPORT_ID com um identificador positivo");
}
if (!Number.isInteger(userId) || userId <= 0) {
  throw new Error("Defina USER_ID com um usuario local ativo");
}
if (drakeBaseUrl !== "https://hmg.drake.bz" || drakeEnvironment !== "hmg") {
  throw new Error("Envio recusado: o container nao esta configurado para o Drake HMG");
}

const now = Math.floor(Date.now() / 1000);
const payloadHex = Buffer.from(
  JSON.stringify({ userId, id: userId, iat: now, exp: now + 300 }),
  "utf8",
).toString("hex");
const signature = crypto
  .createHmac("sha256", secret)
  .update(`v1.${payloadHex}`)
  .digest("hex");
const token = `v1.${payloadHex}.${signature}`;

async function main() {
const response = await fetch(
  `http://127.0.0.1:3000/api/treinamento/importacoes-certificados/${importId}/enviar`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Cookie: `auth-token=${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ limit, confirmar: true }),
  },
);
const text = await response.text();
let body;
try {
  body = JSON.parse(text);
} catch {
  body = { error: text.slice(0, 1000) };
}

const summary = {
  httpStatus: response.status,
  totalSelecionado: body.totalSelecionado,
  enviados: body.enviados,
  falhas: body.falhas,
  naoConfirmados: body.naoConfirmados,
  interrompido: body.interrompido,
  error: body.error,
  resultados: Array.isArray(body.resultados)
    ? body.resultados.map((item) => ({
        itemId: item.itemId,
        numeroLinha: item.numeroLinha,
        statusNovo: item.statusNovo,
        ok: item.ok,
        erro: item.erro,
      }))
    : undefined,
};

console.log(JSON.stringify(summary, null, 2));
process.exitCode = response.ok && !body.falhas && !body.naoConfirmados && !body.interrompido ? 0 : 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha desconhecida");
  process.exitCode = 1;
});

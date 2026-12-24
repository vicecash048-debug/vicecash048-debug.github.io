// Compra de VICE con BNB por PancakeSwap V2, firmada en la billetera del visitante.
import { contract, rpcs } from "./config.js";

const BSC = "0x38";
const ROUTER = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
const FACTORY = "0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73";
const WBNB = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
const SLIPPAGE_BPS = 100n; // 1 %
const GAS_RESERVE = 10n ** 14n; // 0,0001 BNB
const HIGH_IMPACT = 0.15;

const $ = (id) => document.getElementById(id);
const word = (value) => BigInt(value).toString(16).padStart(64, "0");
const wordAt = (hex, index) => BigInt("0x" + hex.slice(2 + index * 64, 66 + index * 64));

/* ---------- lectura de la red ---------- */
async function read(method, params) {
  let failure;
  for (const url of rpcs) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await response.json();
      if (body.error) throw new Error(body.error.message);
      return body.result;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
const call = (to, data) => read("eth_call", [{ to, data }, "latest"]);

async function readPool() {
  const pair = "0x" + (await call(FACTORY, "0xe6a43905" + word(contract) + word(WBNB))).slice(26);
  if (BigInt(pair) === 0n) return null;
  const reserves = await call(pair, "0x0902f1ac");
  const viceFirst = BigInt(contract) < BigInt(WBNB);
  const bnb = wordAt(reserves, viceFirst ? 1 : 0);
  const vice = wordAt(reserves, viceFirst ? 0 : 1);
  return bnb > 0n && vice > 0n ? { bnb, vice } : null;
}
async function readQuote(amount) {
  const result = await call(ROUTER, "0xd06ca61f" + word(amount) + word(64) + word(2) + word(WBNB) + word(contract));
  return wordAt(result, 3);
}

/* ---------- formato ---------- */
function parseBnb(text) {
  const clean = text.trim().replace(",", ".");
  if (!/^\d*\.?\d{0,18}$/.test(clean) || !/\d/.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  return BigInt(whole || "0") * 10n ** 18n + BigInt(fraction.padEnd(18, "0"));
}
const show = (wei, digits) =>
  (Number(wei) / 1e18).toLocaleString("es", { maximumFractionDigits: digits });
const impactOf = (amount, pool) => {
  const net = (Number(amount) * 9975) / 10000;
  return net / (Number(pool.bnb) + net);
};

function say(text, kind = "", hash) {
  const status = $("buy-status");
  status.className = kind;
  status.textContent = text;
  if (hash) {
    const link = document.createElement("a");
    link.href = `https://bscscan.com/tx/${hash}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Ver la transacción";
    status.append(" ", link);
  }
}
const explain = (error) =>
  error?.code === 4001
    ? "Cancelaste la operación en tu billetera. No se envió nada."
    : `No se pudo completar: ${error?.message ?? error}`;

/* ---------- billeteras ---------- */
const wallets = new Map();
addEventListener("eip6963:announceProvider", ({ detail }) => wallets.set(detail.info.uuid, detail));
dispatchEvent(new Event("eip6963:requestProvider"));

let provider, account;

function availableWallets() {
  const list = [...wallets.values()];
  if (!list.length && window.ethereum) list.push({ info: { name: "Billetera del navegador" }, provider: window.ethereum });
  return list;
}

function chooseWallet() {
  const list = availableWallets();
  if (list.length === 1) return Promise.resolve(list[0].provider);
  const dialog = $("wallets");
  const options = $("wallet-options");
  options.replaceChildren();
  $("wallet-title").textContent = list.length ? "Elige tu billetera" : "Abre la web en tu billetera";

  return new Promise((resolve) => {
    let picked = null;
    for (const wallet of list) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = wallet.info.name;
      if (wallet.info.icon?.startsWith("data:image/")) {
        const icon = new Image(28, 28);
        icon.src = wallet.info.icon;
        icon.alt = "";
        button.prepend(icon);
      }
      button.onclick = () => { picked = wallet.provider; dialog.close(); };
      options.append(button);
    }
    if (!list.length) {
      const here = location.host + location.pathname;
      for (const [name, url] of [
        ["MetaMask", `https://metamask.app.link/dapp/${here}`],
        ["Trust Wallet", `https://link.trustwallet.com/open_url?coin_id=20000714&url=${encodeURIComponent("https://" + here)}`],
        ["PancakeSwap", `https://pancakeswap.finance/swap?chain=bsc&outputCurrency=${contract}`],
      ]) {
        const link = document.createElement("a");
        link.href = url;
        link.rel = "noopener";
        link.textContent = `Abrir en ${name}`;
        options.append(link);
      }
    }
    dialog.onclose = () => resolve(picked);
    dialog.showModal();
  });
}

const ask = (method, params = []) => provider.request({ method, params });

async function connect() {
  provider = await chooseWallet();
  if (!provider) return false;
  [account] = await ask("eth_requestAccounts");
  provider.on?.("accountsChanged", ([next]) => { account = next; paintButton(); });
  paintButton();
  return Boolean(account);
}

async function useBsc() {
  if ((await ask("eth_chainId")) === BSC) return;
  try {
    await ask("wallet_switchEthereumChain", [{ chainId: BSC }]);
  } catch (error) {
    if (error.code !== 4902 && error.data?.originalError?.code !== 4902) throw error;
    await ask("wallet_addEthereumChain", [{
      chainId: BSC,
      chainName: "BNB Smart Chain",
      nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
      rpcUrls: ["https://bsc-dataseed.bnbchain.org"],
      blockExplorerUrls: ["https://bscscan.com"],
    }]);
  }
  if ((await ask("eth_chainId")) !== BSC) throw new Error("tu billetera no está en BNB Smart Chain.");
}

/* ---------- formulario ---------- */
let busy = false;
let quote = null; // { amount, out, impact }

function paintButton() {
  const button = $("buy-button");
  button.disabled = busy || (Boolean(account) && (!quote || (quote.impact >= HIGH_IMPACT && !$("accept-impact").checked)));
  button.textContent = account ? "Comprar VICE" : "Conectar billetera";
}

async function refresh() {
  const amount = parseBnb($("buy-amount").value);
  quote = null;
  const pool = await readPool();
  $("pool").textContent = pool ? `${show(pool.bnb, 5)} BNB` : "Sin liquidez";
  if (!pool) throw new Error("todavía no hay liquidez en PancakeSwap.");
  if (amount) {
    const out = await readQuote(amount);
    // Si el visitante cambió el monto mientras tanto, esta cotización ya no sirve.
    if (parseBnb($("buy-amount").value) !== amount) return;
    quote = { amount, out, impact: impactOf(amount, pool) };
  }
  $("buy-out").textContent = quote ? `${show(quote.out, 2)} VICE` : "Escribe un monto";
  $("buy-min").textContent = quote ? `${show((quote.out * (10000n - SLIPPAGE_BPS)) / 10000n, 2)} VICE` : "";
  $("buy-impact").textContent = quote ? `${(quote.impact * 100).toLocaleString("es", { maximumFractionDigits: 1 })} %` : "";
  $("impact-row").classList.toggle("high", Boolean(quote) && quote.impact >= HIGH_IMPACT);
  $("impact-check").hidden = !quote || quote.impact < HIGH_IMPACT;
  if ($("impact-check").hidden) $("accept-impact").checked = false;
  paintButton();
}

async function buy() {
  await useBsc();
  const seen = quote;
  await refresh();
  if (!quote) return;
  if (quote.out < (seen.out * (10000n - SLIPPAGE_BPS)) / 10000n)
    return say("El precio cambió. Revisa la cotización nueva y vuelve a pulsar Comprar.", "bad");

  const { amount, out } = quote;
  const balance = BigInt(await ask("eth_getBalance", [account, "latest"]));
  if (balance < amount + GAS_RESERVE) return say("No tienes BNB suficiente para la compra y la comisión de red.", "bad");

  const minimum = (out * (10000n - SLIPPAGE_BPS)) / 10000n;
  const deadline = BigInt((await read("eth_getBlockByNumber", ["latest", false])).timestamp) + 1200n;
  const data = "0x7ff36ab5" + word(minimum) + word(128) + word(account) + word(deadline) + word(2) + word(WBNB) + word(contract);

  say("Confirma la compra en tu billetera.");
  const hash = await ask("eth_sendTransaction", [{ from: account, to: ROUTER, data, value: "0x" + amount.toString(16) }]);
  say("Compra enviada. Esperando confirmación.", "", hash);
  let receipt = null;
  while (!receipt) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    receipt = await read("eth_getTransactionReceipt", [hash]);
  }
  if (receipt.status !== "0x1") return say("La red rechazó la compra. Solo se cobró la comisión de red.", "bad", hash);
  say("Compra confirmada. VICE ya está en tu billetera.", "ok", hash);
  $("add-token").hidden = false;
  await refresh();
}

async function run(task) {
  if (busy) return;
  busy = true;
  paintButton();
  try { await task(); } catch (error) { say(explain(error), "bad"); }
  busy = false;
  paintButton();
}

export async function startBuy() {
  if (!/^0x[0-9a-fA-F]{40}$/.test(contract)) return;
  try {
    await refresh();
  } catch {
    $("buy-closed").textContent = "La compra todavía no está abierta: falta la liquidez en PancakeSwap, o la red no responde.";
    return;
  }
  $("buy-closed").hidden = true;
  $("buy-form").hidden = false;
  $("pancake").href = `https://pancakeswap.finance/swap?chain=bsc&outputCurrency=${contract}`;

  let timer;
  $("buy-amount").addEventListener("input", () => {
    clearTimeout(timer);
    quote = null;
    paintButton();
    timer = setTimeout(() => refresh().catch((error) => say(explain(error), "bad")), 350);
  });
  $("accept-impact").addEventListener("change", paintButton);
  $("buy-form").addEventListener("submit", (event) => {
    event.preventDefault();
    run(async () => { if (account) await buy(); else await connect(); });
  });
  $("add-token").addEventListener("click", () =>
    run(() => ask("wallet_watchAsset", { type: "ERC20", options: { address: contract, symbol: "VICE", decimals: 18, image: new URL("img/token.png", location.href).href } })),
  );
  setInterval(() => { if (!busy && !document.hidden) refresh().catch(() => {}); }, 20000);
}

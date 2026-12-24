import { startBuy } from "./buy.js";
import { contract, discord } from "./config.js";

startBuy();

for (const link of document.querySelectorAll("[data-discord]")) {
  if (discord) {
    link.href = discord;
    link.rel = "noopener";
    link.target = "_blank";
  } else {
    if (!link.closest("nav")) link.textContent = "Discord: próximamente";
    link.setAttribute("aria-disabled", "true");
  }
}

if (contract) {
  const link = document.createElement("a");
  link.href = `https://bscscan.com/token/${contract}`;
  link.rel = "noopener";
  link.target = "_blank";
  link.textContent = contract;
  document.getElementById("contract").replaceChildren(link);

  const copy = document.getElementById("copy");
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(contract);
      copy.textContent = "Dirección copiada";
    } catch {
      copy.textContent = "No se pudo copiar. Selecciona el texto";
    }
    setTimeout(() => (copy.textContent = "Copiar dirección"), 2500);
  });
}

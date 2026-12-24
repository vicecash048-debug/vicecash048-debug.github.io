import { startBuy } from "./buy.js";
import { contract } from "./config.js";

startBuy();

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
      copy.textContent = "Address copied";
    } catch {
      copy.textContent = "Could not copy. Select the text";
    }
    setTimeout(() => (copy.textContent = "Copy address"), 2500);
  });
}

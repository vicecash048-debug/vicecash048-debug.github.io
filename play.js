// First Night: branching story. Each choice: [label, next node, consequence, cash change, heat change].
const art = {
  hero: "The road into the city at sunset, with palm trees and towers.",
  puerto: "Two people hold a briefcase at the docks.",
  negocio: "A corner store open at night, with a clerk behind the counter.",
  patrulla: "A police car with its lights on, in the rain.",
};
export const nodes = {
  start: { art: "hero", title: "You just got here", text: "You have $200, a borrowed car and one phone number. The number belongs to Rico. On the next corner, a store has a sign: night clerk wanted.",
    a: ["Call Rico", "docks", "He answers on the first ring. \"Docks. Twenty minutes.\"", 0, 0],
    b: ["Ask for the job", "store", "The owner looks at your shoes, then gives you the keys.", 80, 0] },
  docks: { art: "puerto", title: "Rico has a briefcase", text: "\"Take it across the city. $500 now.\" He does not say what is inside, and he watches to see if you ask.",
    a: ["Take it, no questions", "stop", "Rico smiles. He likes people who do not ask.", 500, 1],
    b: ["Open it first", "open", "Rico does not stop you. That is worse.", 0, 0] },
  open: { art: "puerto", title: "It is full of car keys", text: "Twenty sets, and every one has a plate number. Rico watches you read them. \"So,\" he says. \"Now you know.\"",
    a: ["Ask for double", "stop", "He counts out $1,000 and does not smile this time.", 1000, 2],
    b: ["Close it and leave", "road", "You walk back to your car. Nobody follows you.", 0, 0] },
  store: { art: "negocio", title: "2 a.m., one customer", text: "He buys nothing. He leaves a briefcase under the counter and walks out into the rain.",
    a: ["Hide it for him", "visitor", "You push it behind the soda boxes.", 0, 1],
    b: ["Call the police", "officer", "They take eleven minutes. You count every one.", 0, 0] },
  visitor: { art: "negocio", title: "Someone came for it", text: "It is not the same man. He knows the color of the briefcase, and nothing else about it.",
    a: ["Hand it over", "road", "He leaves $300 on the counter. That is too much for a favor.", 300, 1],
    b: ["Say you saw nothing", "stop", "He leaves. You put the briefcase in your car to get rid of it.", 0, 1] },
  officer: { art: "patrulla", title: "Officer Dane takes the case", text: "Dane does not write a report. Dane asks how much the store pays you, and if you want to earn more.",
    a: ["Say yes", "badge", "There is $300 in your pocket before you finish the word.", 300, 1],
    b: ["Ask for the report", "morning", "Dane laughs, writes one line and drives away. You keep the copy.", 0, 0] },
  stop: { art: "patrulla", title: "Red and blue behind you", text: "One patrol car. The briefcase is on the seat next to you, and the light ahead is still green.",
    a: ["Pull over", "pulled", "You stop. The rain sounds very loud.", 0, 0],
    b: ["Run", "chase", "The engine answers before you decide.", 0, 2] },
  pulled: { art: "patrulla", title: "He wants your license", text: "The officer looks at you, then at the briefcase, then at you again. He has not called it in yet.",
    a: ["Bribe him", "deal", "He counts your $200 twice and lets you go. You get to the drop late.", -200, 1],
    b: ["Show him the briefcase", "informant", "You open it on the hood. He stops talking.", 0, 0] },
  chase: { art: "hero", title: "Three cars, one bridge", text: "He called two friends. The bridge ahead is closing, and there is a dark street on your right.",
    a: ["Cross the bridge", "deal", "You make it by one car length. On the other side, nobody is following you.", 0, 1],
    b: ["Leave the car", "ghost", "You leave the door open and the lights on, and you walk.", 0, 0] },
  road: { art: "hero", title: "4 a.m., the phone rings", text: "It is Rico. He says you know how to keep quiet, and he needs a driver. Tonight.",
    a: ["Drive for him", "deal", "Two hours, one stop, no music. You do not look in the trunk.", 0, 1],
    b: ["Block the number", "morning", "The phone stops. A minute later, a light goes on in the corner store.", 0, 0] },
  badge: { art: "patrulla", title: "Dane has a list", text: "Shops, names and what each one pays. The third line is the corner store.",
    a: ["Collect from the store", "crooked", "The owner pays without a word. You wish they had shouted.", 400, 1],
    b: ["Warn the owner", "morning", "You say it fast, before you change your mind.", 0, 0] },
  deal: { art: "puerto", title: "The deal is done", text: "There is $5,000 on the table. Rico went to get the car. You have about one minute alone with it.",
    a: ["Keep it all", "loner", "You are gone before the engine starts.", 5000, 1],
    b: ["Split it", "partner", "Rico comes back, looks at the two piles and sits down.", 2500, 0] },
  morning: { art: "negocio", title: "The owner has an offer", text: "\"I am too old for nights. Give me what you have and one year of work, and half of this is yours.\"",
    a: ["Take it", "owner", "You empty your pockets on the counter.", "all", 0],
    b: ["Keep moving", "drifter", "You say thank you, and you mean it.", 0, 0] },

  informant: { art: "patrulla", end: "The Informant", text: "You are free, with a phone that only one person calls. Every friend you make in this city will be a file on his desk." },
  ghost: { art: "hero", end: "The Ghost", text: "They find the car and never find you. You have no name here, so tomorrow you can choose any name." },
  crooked: { art: "patrulla", end: "The Collector", text: "You are not a cop, but doors open like you are one. The whole street knows your face, and nobody says hello." },
  loner: { art: "puerto", end: "The Loner", text: "You have all the money and nobody to call. By morning, your partner has made a call of his own." },
  partner: { art: "puerto", end: "The Partner", text: "You took half and got something better. In this city, one person who opens the door at 5 a.m. is worth more than a briefcase." },
  owner: { art: "negocio", end: "The Owner", text: "You have half a store, no cash and a set of keys. At sunrise you raise the shutters, and the street looks different from this side." },
  drifter: { art: "hero", end: "The Drifter", text: "You leave with the sun behind you. The city did not change you, and it will remember that you said no." },
};
export const endings = Object.keys(nodes).filter((k) => nodes[k].end);

export function apply(state, choice) {
  const [, next, lead, cash, heat] = choice;
  return { node: next, lead, cash: cash === "all" ? 0 : state.cash + cash, heat: Math.min(5, state.heat + heat) };
}

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const URL_PLAY = "https://vicecash048-debug.github.io/play.html";
  const KEY = "vice-first-night";
  let state;
  for (const k of Object.keys(art)) new Image().src = `img/tall-${k}.webp`;

  const seen = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(s) ? s.filter((k) => endings.includes(k)) : []; } catch { return []; } };
  const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: the count starts again next time */ } };

  function show(next) {
    state = next;
    const n = nodes[state.node];
    $("art").src = `img/tall-${n.art}.webp`;
    $("art").alt = `Illustration: ${art[n.art]}`;
    $("lead").textContent = state.lead;
    $("title").textContent = n.end || n.title;
    $("text").textContent = n.text;
    $("cash").textContent = `$${state.cash.toLocaleString("en-US")}`;
    $("heat").textContent = `${state.heat} of 5`;
    $("share-status").textContent = "";
    $("end").hidden = !n.end;
    $("choices").replaceChildren(...(n.end ? [] : ["a", "b"].map((k) => {
      const b = document.createElement("button"), letter = document.createElement("b");
      b.type = "button"; b.className = "choice"; letter.textContent = k.toUpperCase();
      b.append(letter, n[k][0]);
      b.addEventListener("click", () => show(apply(state, n[k])));
      return b;
    })));
    if (n.end) {
      const list = [...new Set([...seen(), state.node])];
      save(list);
      $("found").textContent = list.length === endings.length ? "You found all seven endings." : `You have found ${list.length} of ${endings.length} endings.`;
    }
    scrollTo(0, 0);
    $("story").focus({ preventScroll: true });
  }
  const begin = () => show({ node: "start", lead: "", cash: 200, heat: 0 });
  $("start").addEventListener("click", begin);
  $("again").addEventListener("click", begin);
  $("share").addEventListener("click", async () => {
    const text = `My first night in the city: ${nodes[state.node].end}. What does your character do?`;
    try {
      if (navigator.share) { await navigator.share({ text, url: URL_PLAY }); return; }
      await navigator.clipboard.writeText(`${text} ${URL_PLAY}`);
      $("share-status").textContent = "Copied. Paste it anywhere.";
    } catch (e) {
      if (e.name !== "AbortError") $("share-status").textContent = `Could not share. Copy this link: ${URL_PLAY}`;
    }
  });
}

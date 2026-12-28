import { card, el, face, show } from "./site.js";

show((main, { creators, videos }) => {
  const creator = creators.find(c => c.id === new URLSearchParams(location.search).get("c"));
  if (!creator) { main.append(el("div", { class: "wrap message" }, el("h1", {}, "This creator is not here"), el("p", {}, el("a", { href: "./" }, "See all creators")))); return; }
  document.title = `${creator.name} - VibeVods`;
  const mine = videos.filter(v => v.creator === creator.id), projects = new Map();
  const order = Object.keys(creator.colours ?? {}); // the same as in every stream: the oldest game first
  for (const p of mine.flatMap(v => v.projects ?? []).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))) projects.set(p.name, p);
  // The highlighted projects are in the address, so going back or sharing the link keeps them.
  const chosen = new Set(new URLSearchParams(location.search).getAll("project").filter(name => projects.has(name)));
  const videosBox = el("div", { class: "videos" }), count = el("p", { class: "soft", role: "status" });
  const chips = [...projects].map(([name, p]) => el("button", { class: "chip", type: "button", colour: p.colour, onclick: () => {
    if (!chosen.delete(name)) chosen.add(name);
    const address = new URL(location.href);
    address.searchParams.delete("project"); for (const one of chosen) address.searchParams.append("project", one);
    history.replaceState(null, "", address); update();
  } }, name));
  const cards = mine.map(v => ({ node: card(v, false), names: (v.projects ?? []).map(p => p.name) }));
  function update() {
    [...projects.keys()].forEach((name, i) => chips[i].setAttribute("aria-pressed", chosen.has(name)));
    const fitting = cards.filter(c => !chosen.size || c.names.some(name => chosen.has(name)));
    videosBox.replaceChildren(...fitting.map(c => c.node));
    count.textContent = chosen.size ? `${fitting.length} of ${cards.length} streams` : `${cards.length} ${cards.length === 1 ? "stream" : "streams"}`;
  }
  main.append(el("div", { class: "wrap" },
    el("div", { class: "person" }, face(creator), el("div", {}, el("h1", {}, creator.name),
      el("p", { class: "soft" }, el("a", { href: creator.channel, target: "_blank", rel: "noopener" }, "YouTube channel")))),
    el("section", {}, el("div", { class: "heading" }, el("h2", {}, "Streams"), count),
      chips.length ? el("div", { class: "chips", role: "group", "aria-label": "Show streams with these projects" }, ...chips) : null, videosBox)));
  update();
});

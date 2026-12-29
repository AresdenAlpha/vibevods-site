import { card, clock, day, el, face, icon, lasts, show, total, watch } from "./site.js";

const MOST_VERSIONS = 8, MOST_MOMENTS = 5;
const short = d => new Date(`${d}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });

// How long all parts of these streams take, where two projects at the same time count once.
function together(videos) {
  let sum = 0;
  for (const video of videos) {
    let until = 0;
    for (const [a, b] of (video.projects ?? []).flatMap(p => p.parts).sort((x, y) => x[0] - y[0])) { sum += Math.max(0, b - Math.max(a, until)); until = Math.max(until, b); }
  }
  return sum;
}

// Every project with all that its streams say about it, the longest first.
function jobs(videos) {
  const found = new Map();
  for (const video of videos.toSorted((a, b) => a.date.localeCompare(b.date))) for (const p of video.projects ?? []) {
    if (!found.has(p.name)) found.set(p.name, { name: p.name, pieces: [], versions: [], moments: [], tools: [] });
    const job = found.get(p.name);
    job.colour = p.colour;
    for (const key of ["about", "kind", "engine", "stage"]) job[key] = p[key] || job[key]; // the latest stream knows best
    job.pieces.push({ video, time: total(p) });
    job.versions.push(...p.versions.map(v => ({ video, at: v.at, name: v.name, text: v.new })));
    job.moments.push(...video.moments.filter(m => m.project === p.name).map(m => ({ video, at: m.at, text: m.title, worth: m.worth })));
    job.tools.push(...video.tools.filter(t => t.projects?.includes(p.name)).map(t => t.name));
  }
  return [...found.values()].map(job => ({ ...job, time: job.pieces.reduce((sum, piece) => sum + piece.time, 0) })).sort((a, b) => b.time - a.time);
}

const when = job => { const [first, last] = [job.pieces[0], job.pieces.at(-1)].map(piece => short(piece.video.date)); return first === last ? first : `${first} to ${last}`; };

function details(job) {
  const facts = [["Kind", job.kind], ["Made with", [...new Set([job.engine, ...job.tools].filter(Boolean))].join(", ")], ["How far", job.stage]].filter(([, fact]) => fact);
  // The name of a link's column is short; its title has the whole moment.
  const jumps = (title, found, label) => found.length ? el("div", {}, el("h3", {}, title), el("ul", {}, ...found.map(x => el("li", {},
    el("a", { class: "jump", href: watch(x.video, x.at), title: `${day(x.video.date)} at ${clock(x.video.start + x.at)}` }, el("span", {}, label(x)), x.text))))) : null;
  const best = job.moments.toSorted((a, b) => b.worth - a.worth).slice(0, MOST_MOMENTS), streams = new Set(best.map(m => m.video)).size;
  best.sort((a, b) => a.video.date.localeCompare(b.video.date) || a.at - b.at);
  return el("div", { class: "more" },
    el("div", {}, job.about ? el("p", {}, job.about) : null, facts.length ? el("dl", {}, ...facts.flatMap(([name, fact]) => [el("dt", {}, name), el("dd", {}, fact)])) : null),
    jumps(job.versions.length > MOST_VERSIONS ? "Latest versions" : "Versions", job.versions.slice(-MOST_VERSIONS), x => x.name),
    jumps("Worth watching", best, x => streams > 1 ? short(x.video.date) : clock(x.video.start + x.at)));
}

show((main, { creators, videos }) => {
  const query = new URLSearchParams(location.search), creator = creators.find(c => c.id === query.get("c"));
  if (!creator) { main.append(el("div", { class: "wrap message" }, el("h1", {}, "This creator is not here"), el("p", {}, el("a", { href: "./" }, "See all creators")))); return; }
  document.title = `${creator.name} - VibeVods`;
  const mine = videos.filter(v => v.creator === creator.id), projects = jobs(mine), sorted = mine.filter(v => v.projects).length;
  // The open projects are in the address, so going back or sharing the link keeps them.
  const open = new Set(query.getAll("project").filter(name => projects.some(p => p.name === name)));
  const videosBox = el("div", { class: "videos" }), count = el("p", { class: "soft", role: "status" });
  const rows = projects.map((job, n) => {
    const more = details(job), line = el("button", { class: "line", type: "button", "aria-controls": `project-${n}`, onclick: () => {
      if (!open.delete(job.name)) open.add(job.name);
      const address = new URL(location.href);
      address.searchParams.delete("project"); for (const name of open) address.searchParams.append("project", name);
      history.replaceState(null, "", address); update();
    } },
    el("span", { class: "who" }, el("b", {}, job.name), el("span", { class: "soft" }, when(job))),
    el("span", { class: "bar" }, ...job.pieces.map(piece => el("i", { title: `${day(piece.video.date)}: ${lasts(piece.time)}`, style: { width: `calc(var(--room) * ${piece.time / projects[0].time} - 2px)` } })),
      el("span", { class: "time" }, lasts(job.time))), icon("more"));
    more.id = `project-${n}`;
    return { job, line, more, node: el("li", { class: "job", colour: job.colour }, line, more) };
  });
  const cards = mine.map(v => ({ node: card(v, false), names: (v.projects ?? []).map(p => p.name) }));
  function update() {
    for (const { job, line, more } of rows) { line.setAttribute("aria-expanded", open.has(job.name)); more.hidden = !open.has(job.name); }
    const fitting = cards.filter(c => !open.size || c.names.some(name => open.has(name)));
    videosBox.replaceChildren(...fitting.map(c => c.node));
    count.textContent = open.size ? `${fitting.length} of ${cards.length} with ${open.size === 1 ? [...open][0] : "the open projects"}` : `${cards.length} ${cards.length === 1 ? "stream" : "streams"}`;
  }
  const amount = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  main.append(el("div", { class: "wrap" },
    el("div", { class: "person" }, face(creator), el("div", {}, el("h1", {}, creator.name),
      el("p", { class: "soft" }, el("a", { href: creator.channel, target: "_blank", rel: "noopener" }, "YouTube channel")))),
    rows.length ? el("section", {}, el("div", { class: "heading" }, el("h2", {}, "Projects"), el("p", { class: "soft" }, `${lasts(together(mine))} of work on ${amount(rows.length, "game")} in ${amount(sorted, "stream")}`)),
      el("ul", { class: "work" }, ...rows.map(row => row.node))) : null,
    el("section", {}, el("div", { class: "heading" }, el("h2", {}, "Streams"), count), videosBox)));
  update();
});

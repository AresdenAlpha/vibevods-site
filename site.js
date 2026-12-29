// Shared by every page. All text goes in as text, never as markup: titles come from other people.
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null) continue;
    if (name === "colour") node.style.setProperty("--c", value);
    else if (name === "style") Object.assign(node.style, value);
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value);
  }
  node.append(...children.filter(c => c !== null && c !== undefined));
  return node;
}

const DRAWINGS = {
  more: "M12 16.200 4.800 9l1.700-1.700 5.500 5.500 5.500-5.500L19.200 9z",
  play: "M7 4.5v15l12.5-7.5z", pause: "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z",
  back: "M5 5h2.6v14H5zM19 5v14L8.8 12z", forward: "M16.4 5H19v14h-2.6zM5 5l10.2 7L5 19z",
  sound: "M4 9.2v5.6h3.6L12.500 19V5L7.600 9.200zM15 8.300a5 5 0 0 1 0 7.400l1.300 1.500a7 7 0 0 0 0-10.400z", muted: "M4 9.2v5.6h3.6L12.500 19V5L7.600 9.200zM15 9.600l1.400-1.400 2 2 2-2 1.400 1.400-2 2 2 2-1.400 1.400-2-2-2 2-1.400-1.400 2-2z",
  full: "M4 4h6v2.400H6.400V10H4zM14 4h6v6h-2.400V6.400H14zM4 14h2.400v3.600H10V20H4zM17.600 14H20v6h-6v-2.400h3.600z",
};
export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", DRAWINGS[name]); path.setAttribute("fill", "currentColor"); svg.append(path);
  return svg;
}

const pad = n => String(n).padStart(2, "0");
export const clock = t => { t = Math.max(0, Math.floor(t)); return `${t / 3600 | 0}:${pad((t / 60 | 0) % 60)}:${pad(t % 60)}`; };
export const lasts = t => { const m = Math.round(t / 60); return m < 1 ? "under a minute" : m < 60 ? `${m} min` : `${m / 60 | 0} h ${m % 60} min`; };
export const day = d => new Date(`${d}T12:00:00`).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" });
export const list = names => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
export const total = project => project.parts.reduce((sum, [a, b]) => sum + b - a, 0);
export const named = video => video.projects ? list(video.projects.map(p => p.name)) : "Not sorted yet";
const picture = video => `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
export const watch = (video, at) => `watch.html?v=${encodeURIComponent(video.id)}${at === undefined ? "" : `&t=${Math.floor(at)}`}`;
export const face = creator => el("img", { class: "face", src: creator.picture, alt: "", referrerpolicy: "no-referrer" });

async function load(file) {
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return answer.json();
}

const seconds = text => text.split(":").reduce((t, part) => t * 60 + Number(part), 0);
const SAME = 1; // seconds; cuts of two projects this close are one switch
// Every moment where a part starts or ends, with the numbers of the projects that go on from there.
function cutsOf(projects, length) {
  const groups = [];
  for (const at of projects.flatMap(p => p.parts.flatMap(([a, b]) => [a, b])).filter(t => t > .5 && t < length - .5).sort((x, y) => x - y)) {
    if (groups.length && at - groups.at(-1)[0] < SAME) groups.at(-1).push(at); else groups.push([at]);
  }
  return groups.map(group => ({ at: group[0], next: projects.flatMap((p, n) => p.parts.some(([a, b]) => group.at(-1) >= a && group.at(-1) < b) ? [n] : []) }));
}

// A stream's file has times of the whole YouTube video. On the pages, 0 is where the sorted part starts.
async function stream(id, creators) {
  const file = await load(`streams/${encodeURIComponent(id)}.json`), by = creators.find(c => c.id === file.creator);
  if (!by) throw new Error(`${id}: unknown creator ${file.creator}`);
  const video = { id, by, creator: by.id, date: file.date ?? "", whole: seconds(file.whole) };
  if (!file.projects?.length) return video;
  const start = seconds(file.from), length = seconds(file.to) - start, inside = text => Math.min(length, Math.max(0, seconds(text) - start));
  const order = Object.keys(by.colours ?? {}), projects = file.projects.toSorted((a, b) => order.indexOf(a.name) - order.indexOf(b.name)).map(p => ({
    name: p.name, about: p.about, colour: by.colours?.[p.name] ?? "#6e6a86",
    // Each part is [start, end, notes].
    parts: p.parts.map(part => [inside(part.from), inside(part.to), Object.entries(part.notes ?? {}).map(([at, text]) => ({ at: Math.max(inside(part.from), inside(at)), text })).filter(note => note.at < inside(part.to))]).sort((x, y) => x[0] - y[0]),
    kind: p.kind, engine: p.engine, stage: p.stage, versions: (p.versions ?? []).map(v => ({ ...v, at: inside(v.at) })),
  }));
  const moments = (file.moments ?? []).map(m => ({ ...m, at: inside(m.at) }));
  return { ...video, start, length, projects, cuts: cutsOf(projects, length), moments, tools: file.tools ?? [] };
}

// `only` is the id of one stream, for a page that needs no others.
async function catalog(only) {
  const { creators, streams } = await load("catalog.json");
  const found = await Promise.allSettled(streams.filter(id => !only || id === only).map(id => stream(id, creators)));
  const broken = found.filter(f => f.status === "rejected").map(f => f.reason);
  if (only && broken.length) throw broken[0];
  for (const reason of broken) console.error("This stream is left out:", reason); // one broken file must not hide the others
  return { creators, videos: found.filter(f => f.status === "fulfilled").map(f => f.value).sort((a, b) => b.date.localeCompare(a.date)) };
}

export function lane(video, project, links = false) {
  return el("div", { class: "lane" }, ...project.parts.map(([a, b]) => el(links ? "a" : "span", {
    class: "part", colour: project.colour, style: { left: `${100 * a / video.length}%`, width: `${100 * (b - a) / video.length}%` },
    ...(links ? { href: watch(video, a), title: `${project.name}, ${lasts(b - a)}`, "aria-label": `${project.name} from ${clock(video.start + a)}, ${lasts(b - a)}` } : {}),
  })));
}

export function card(video, showCreator = true) {
  const about = [showCreator ? video.by.name : null, day(video.date)].filter(Boolean).join(", ");
  return el(video.projects ? "a" : "div", { class: `video${video.projects ? "" : " waiting"}`, href: video.projects ? watch(video) : null },
    el("div", { class: "shot" }, el("img", { src: picture(video), alt: "", loading: "lazy" }), el("span", { class: "long" }, clock(video.whole))),
    video.projects ? el("div", { class: "small" }, ...video.projects.map(p => lane(video, p))) : null,
    el("h3", {}, named(video)), el("p", {}, about),
    video.projects ? el("div", { class: "names" }, ...video.projects.map(p => el("span", { class: "dot", colour: p.colour }, `${p.name}, ${lasts(total(p))}`))) : null);
}

export async function show(build, only) {
  const main = document.querySelector("main");
  try { await build(main, await catalog(only)); } catch (error) {
    console.error(error);
    main.replaceChildren(el("div", { class: "wrap message" }, el("h1", {}, "This page could not be loaded"), el("p", { class: "soft" }, "Reload the page to try again.")));
  }
}

export const LOGO = '<svg viewBox="0 0 30 22" aria-hidden="true"><rect width="13" height="9" rx="2.500" fill="#eb6f92"/><rect x="15" y="13" width="15" height="9" rx="2.500" fill="#9ccfd8"/><rect x="15" width="15" height="9" rx="2.500" fill="#403d52"/><rect y="13" width="13" height="9" rx="2.500" fill="#403d52"/></svg>';
document.querySelector(".logo")?.insertAdjacentHTML("afterbegin", LOGO);

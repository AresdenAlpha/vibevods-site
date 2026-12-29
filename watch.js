import { LOGO, clock, day, el, face, icon, lasts, list, named, show } from "./site.js";
import { youtube } from "./youtube.js";

const VIEWS = ["all", "bottom", "top", "video"];
const SHOWS = { all: "everything", bottom: "only the bottom bar", top: "only the project rows", video: "only the video" };
const NEAR = 6; // pixels between two markers; closer ones become one
const LEAD = 3; // a marker starts this many seconds before the cut
const $ = id => document.getElementById(id);
const remembered = { // private windows may refuse to remember; that is fine
  get: name => { try { return localStorage.getItem(name); } catch { return null; } },
  set: (name, value) => { try { localStorage.setItem(name, value); } catch { /* not remembered */ } },
};

const query = new URLSearchParams(location.search);
show((main, { videos }) => {
  const video = videos.find(v => v.projects);
  if (!video) { main.append(el("div", { class: "wrap message" }, el("h1", {}, "This stream is not here"), el("p", {}, el("a", { href: "./#streams" }, "See all streams")))); return; }
  const { projects, cuts, start, length } = video;
  document.title = `${named(video)}, ${video.by.name} - VibeVods`;
  const place = t => `${100 * t / length}%`;
  const at = t => projects.filter(p => p.parts.some(([a, b]) => t >= a && t < b));
  const blend = found => found.length ? `linear-gradient(90deg, ${found.map((p, i) => `${p.colour} ${100 * i / found.length}% ${100 * (i + 1) / found.length}%`).join(", ")})` : "#6e6a86";

  const parts = projects.flatMap(project => project.parts.map(([a, b, notes]) => ({ project, a, b, notes }))).sort((x, y) => x.a - y.a);
  const rows = projects.map(project => {
    const needle = el("i", { class: "needle" });
    const blocks = project.parts.map(([a, b]) => el("span", { class: "part", colour: project.colour, style: { left: place(a), width: place(b - a) } }));
    const track = el("div", { class: "lane" }, ...blocks, needle);
    return { project, needle, blocks, track, node: el("div", { class: "row", colour: project.colour }, el("span", { class: "label", title: project.name }, project.name), track) };
  });
  const step = [60, 120, 300, 600, 900, 1800, 3600].find(s => length / s <= 13) ?? 7200, ticks = el("div", { class: "ticks", "aria-hidden": "true" });
  for (let t = Math.ceil(start / step) * step; t <= start + length; t += step) {
    const share = (t - start) / length; if (share > .02 && share < .98) ticks.append(el("span", { style: { left: place(t - start) } }, clock(t).slice(0, -3)));
  }
  const fill = el("div", { class: "fill" }), knob = el("i", { class: "knob" });
  const next = cut => cut.next.map(n => projects[n]);
  const goes = cut => ({ // what a marker does, on the bar and zoomed in
    type: "button", "aria-label": `Cut at ${clock(start + cut.at)}, next: ${list(next(cut).map(p => p.name)) || "nothing"}`,
    onpointerdown: e => e.stopPropagation(), onclick: () => { go(cut.at - LEAD); zoom(null); }, onpointerenter: () => hint(cut.at), onpointerleave: () => hint(null),
  });
  const from = t => () => { go(t); media.play(); };
  const entries = parts.map(({ project, a, b, notes }) => el("li", { colour: project.colour }, el("button", { class: "part-of", type: "button", onclick: from(a) },
    el("i"), el("strong", {}, project.name), el("time", {}, clock(start + a)), el("small", {}, lasts(b - a))),
    notes.length ? el("ul", {}, ...notes.map(note => el("li", {}, el("button", { type: "button", onclick: from(note.at) }, el("time", {}, clock(start + note.at)), el("span", {}, note.text))))) : null));
  // What is going on at a moment: the last note before it, of any project that is on then.
  const doing = t => parts.filter(p => t >= p.a && t < p.b).flatMap(p => p.notes).filter(n => n.at <= t + .5).sort((x, y) => x.at - y.at).at(-1)?.text ?? "";
  const button = (id, label, picture, action, word) => el("button", { id, type: "button", title: label, "aria-label": label, onclick: action }, picture ? icon(picture) : null, word ? el("span", { class: "word" }, word) : null);

  const marks = el("div", { class: "marks" }), zoomed = el("div", { class: "zoomed", role: "group", "aria-label": "Cuts close together" });
  const seek = el("div", { id: "seek" }, el("div", { class: "rail" }, fill), knob, marks, zoomed);
  main.append(el("div", { class: "watch" },
    el("div", {},
      el("div", { id: "player" },
        el("div", { class: "top" }, el("div", { class: "now", id: "now" }), ...rows.map(r => r.node), ticks),
        el("div", { id: "stage" }, el("div", { id: "video" })),
        el("div", { class: "bottom" }, seek, el("div", { class: "buttons" },
          button("play", "Play", "play", () => toggle()), button("back", "Previous cut", "back", () => jump(-1), "Previous"), button("forward", "Next cut", "forward", () => jump(1), "Next"),
          el("span", { id: "time" }), el("span", { id: "coming" }),
          button("captions", "Subtitles", null, () => setCaptions(!captions), null), el("select", { id: "speed", "aria-label": "Speed" }, ...[1, 1.25, 1.5, 2].map(s => el("option", { value: s }, `${s}x`))),
          button("mute", "Mute", "sound", () => setMuted(!muted)), el("input", { id: "volume", type: "range", min: 0, max: 100, value: 100, "aria-label": "Volume" }),
          button("full", "Full screen", "full", () => fullScreen()), button("bars", "Change the view", null, () => nextView())))),
      el("div", { class: "about" }, face(video.by), el("div", {}, el("h1", {}, named(video)),
        el("p", {}, el("a", { href: `creator.html?c=${encodeURIComponent(video.by.id)}` }, video.by.name), `, ${day(video.date)}. `,
          length < video.whole - 60 ? `Sorted from ${clock(start)} to ${clock(start + length)} so far.` : "", " ",
          el("a", { href: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`, target: "_blank", rel: "noopener" }, "Open on YouTube"))))),
    el("aside", {}, el("h2", {}, "Parts of this stream"), el("ol", { id: "parts" }, ...entries), el("div", { class: "ad" }, "Room for an ad"))));
  $("captions").textContent = "CC";
  $("player").style.setProperty("--rows", projects.length); // the video leaves room for them
  $("bars").innerHTML = `${LOGO}<span></span>`;

  // Markers that would touch become one. Point at it and it opens: every piece between two of its cuts is then a block that
  // is wide enough to click. It opens inside the bar, because nothing may be on top of the video.
  let open = null, closing = 0, groups = [], chosen = -1e4; // chosen: when a block was clicked; the marker behind it must not open then
  const zoom = group => {
    clearTimeout(closing); if (group === open) return;
    open = group; seek.classList.toggle("open", !!group); zoomed.replaceChildren(); if (!group) return;
    const wide = seek.clientWidth, last = group.cuts.at(-1), until = cuts[cuts.indexOf(last) + 1]?.at ?? length;
    const pieces = group.cuts.map((cut, i) => ({ cut, end: group.cuts[i + 1]?.at ?? until }));
    // Longer pieces are wider, but not in proportion: the shortest must stay easy to click.
    const weights = pieces.map(p => 1 + Math.min(1.6, Math.sqrt((p.end - p.cut.at) / 400))), sum = weights.reduce((x, y) => x + y);
    const size = Math.min(wide, Math.max(120, sum * 24)), left = Math.min(wide - size, Math.max(0, group.middle - size / 2));
    const a = wide * group.cuts[0].at / length, b = wide * last.at / length;
    Object.assign(zoomed.style, { left: `${left}px`, width: `${size}px` });
    zoomed.append(...pieces.map(({ cut, end }, i) => { const found = next(cut);
      const block = el("button", { ...goes(cut), onclick: () => { go(cut.at); chosen = performance.now(); zoom(null); }, class: "block", style: { flexGrow: weights[i] } }, ...(found.length ? found : [{ colour: "#524f67" }]).map(p => el("i", { colour: p.colour })));
      block.dataset.from = cut.at; block.dataset.to = end; return block; }));
    zoomed.insertAdjacentHTML("beforeend", `<svg aria-hidden="true" width="${size}" height="9"><path d="M1 0 L${a - left} 9 H${Math.max(b, a + 2) - left} L${size - 1} 0Z"/></svg>`);
  };
  const later = () => { clearTimeout(closing); closing = setTimeout(() => zoom(null), 220); };
  zoomed.addEventListener("pointerenter", () => clearTimeout(closing)); zoomed.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") later(); });
  addEventListener("pointerdown", e => { if (!e.target.closest?.(".zoomed, .many")) zoom(null); });
  const arrange = () => {
    const wide = seek.clientWidth, colours = found => [...new Set(found.flatMap(c => next(c).length ? next(c).map(p => p.colour) : ["#6e6a86"]))];
    const group = found => { const middle = wide * (found[0].at + found.at(-1).at) / 2 / length, half = found.length > 1 ? Math.max(20, 9 * colours(found).length + 4) / 2 : 7; return { cuts: found, middle, half }; };
    groups = cuts.map(c => group([c]));
    for (let i = 1; i < groups.length;) { const [a, b] = [groups[i - 1], groups[i]];
      if (b.middle - b.half - a.middle - a.half < NEAR) { groups.splice(i - 1, 2, group([...a.cuts, ...b.cuts])); i = Math.max(1, i - 1); } else i += 1; }
    zoom(null);
    marks.replaceChildren(...groups.map(g => g.node = g.cuts.length === 1
      ? el("button", { ...goes(g.cuts[0]), class: "cut", colour: blend(next(g.cuts[0])), style: { left: `${g.middle}px` } })
      : el("button", { class: "many", type: "button", "aria-label": `${g.cuts.length} cuts close together, from ${clock(start + g.cuts[0].at)}. Open them`, style: { left: `${g.middle}px`, width: `${2 * g.half}px` },
        onpointerdown: e => e.stopPropagation(), onpointermove: e => { if (e.pointerType === "mouse" && !e.buttons && performance.now() - chosen > 600) zoom(g); }, onclick: () => { zoom(g); zoomed.querySelector("button").focus(); } }, ...colours(g.cuts).map(c => el("i", { colour: c })))));
    counted = "";
  };

  let view = "all", captions = remembered.get("captions") === "on", muted = false, hovered = null, followed = "", shown = "", counted = "";
  // Who comes from a link to a moment wants to see it, so then the video starts by itself. After a reload it does not.
  const auto = query.has("t") && performance.getEntriesByType("navigation")[0]?.type === "navigate";
  const asked = Number(query.get("t")), first = asked > 0 && asked < length ? asked : 0;
  const media = youtube($("video"), { id: video.id, start, length, from: first, auto, captions, onproblem: text => {
    $("stage").replaceChildren(el("p", { id: "problem" }, `${text} `, el("a", { href: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}&t=${Math.floor(start)}s` }, "Watch it on YouTube")));
  } });

  new ResizeObserver(arrange).observe(seek);
  const go = (t, dragging = false) => { media.seek(Math.min(length - .05, Math.max(0, t)), dragging); draw(); };
  const toggle = () => { if (media.playing()) { media.pause(); return; } if (media.time() >= length - .1) go(0); media.play(); };
  const jump = way => {
    const t = media.time(), cut = way > 0 ? cuts.find(c => c.at - LEAD > t + .5) : cuts.findLast(c => c.at - LEAD < t - 1.5);
    if (cut) go(cut.at - LEAD); else if (way < 0) go(0);
  };
  const hint = t => { hovered = t; draw(); };
  const setCaptions = on => { captions = on; remembered.set("captions", on ? "on" : "off"); $("captions").setAttribute("aria-pressed", on); $("captions").title = on ? "Turn subtitles off" : "Turn subtitles on"; media.captions(on); };
  const setMuted = on => { muted = on; media.mute(on); $("mute").replaceChildren(icon(on ? "muted" : "sound")); $("mute").title = on ? "Unmute" : "Mute"; };
  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : $("player").requestFullscreen()).catch(error => console.error(error));
  // Each click on the logo goes to the next view. When the bottom bar is hidden, a slim strip with the logo stays under
  // the video, since nothing may be on top of it.
  const setView = name => {
    view = name; document.body.classList.toggle("bare", name !== "all"); document.body.dataset.view = name;
    const next = VIEWS[(VIEWS.indexOf(name) + 1) % VIEWS.length], label = `Showing ${SHOWS[name]}. Click for ${SHOWS[next]} (H)`;
    $("bars").lastChild.textContent = name; $("bars").title = label; $("bars").setAttribute("aria-label", label); scrollTo(0, 0);
  };
  const nextView = () => setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);
  setCaptions(captions); setView("all");

  function draw() {
    const t = media.time(), x = place(t), look = hovered ?? t, found = at(look);
    fill.style.width = knob.style.left = x;
    for (const row of rows) {
      row.needle.style.left = x; row.node.classList.toggle("on", row.project.parts.some(([a, b]) => t >= a && t < b));
      row.blocks.forEach((block, i) => { const [a, b] = row.project.parts[i]; block.classList.toggle("here", t >= a && t < b); });
    }
    const now = parts.findLast(p => t >= p.a && t < p.b), note = now?.notes.findLastIndex(n => n.at <= t + .5) ?? -1;
    entries.forEach((entry, i) => entry.classList.toggle("here", t >= parts[i].a && t < parts[i].b));
    if (`${parts.indexOf(now)} ${note}` !== followed) { // the list keeps up with the video
      followed = `${parts.indexOf(now)} ${note}`; const list = $("parts"), entry = entries[parts.indexOf(now)];
      for (const old of list.querySelectorAll(".now-doing")) old.classList.remove("now-doing");
      const line = entry?.querySelectorAll("ul button")[note]; line?.classList.add("now-doing");
      if (entry && list.scrollHeight > list.clientHeight) list.scrollTo({ top: entry.offsetTop + (line && entry.clientHeight > list.clientHeight ? line.offsetTop - entry.offsetTop - 60 : 0) });
    }
    $("time").textContent = clock(start + t); $("time").dataset.at = Math.floor(t);
    const top = `${hovered === null ? "Now working on" : `At ${clock(start + look)}`}|${found.map(p => p.name)}|${doing(look)}`;
    if (top !== shown) { shown = top; $("now").replaceChildren(el("span", { class: "soft" }, top.split("|")[0]), ...(found.length ? found.map(p => el("b", { colour: p.colour }, p.name)) : [el("span", { class: "soft" }, "something else")]), el("span", { class: "doing" }, doing(look))); }
    const soon = cuts.find(c => c.at > t), left = soon ? Math.ceil(soon.at - t) : 0;
    const coming = hovered !== null ? `${clock(start + look)}: ${list(found.map(p => p.name)) || "something else"}` : !soon ? "No more cuts" : `Next in ${left / 60 | 0}:${String(left % 60).padStart(2, "0")}: ${list(next(soon).map(p => p.name)) || "nothing"}`;
    if (coming !== counted) { counted = coming; $("coming").textContent = coming; for (const g of groups) g.node.classList.toggle("next", g.cuts.includes(soon)); }
    for (const block of zoomed.querySelectorAll(".block")) block.classList.toggle("here", t >= +block.dataset.from && t < +block.dataset.to);
    const state = media.playing() ? "Pause" : "Play";
    if ($("play").title !== state) { $("play").title = state; $("play").setAttribute("aria-label", state); $("play").replaceChildren(icon(state.toLowerCase())); }
  }
  (function loop() { draw(); requestAnimationFrame(loop); })();

  for (const track of [...rows.map(r => r.track), seek]) {
    const when = e => { const b = track.getBoundingClientRect(); return length * Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)); };
    track.addEventListener("pointerdown", e => { track.setPointerCapture(e.pointerId); go(when(e), true); });
    track.addEventListener("pointermove", e => { if (track.hasPointerCapture(e.pointerId)) { hovered = null; go(when(e), true); } else if (!e.target.closest(".cut, .zoomed")) hint(when(e)); });
    track.addEventListener("pointerup", e => { if (track.hasPointerCapture(e.pointerId)) go(when(e)); });
    track.addEventListener("pointerleave", () => hint(null));
  }
  $("speed").onchange = e => { media.speed(+e.target.value); e.target.blur(); };
  $("volume").oninput = e => { if (muted) setMuted(false); media.volume(+e.target.value); };
  $("volume").onchange = e => e.target.blur();
  // After a click on the video the keyboard belongs to YouTube. Take it back so our keys go on working.
  addEventListener("blur", () => setTimeout(() => { if (document.activeElement?.tagName === "IFRAME") { document.activeElement.blur(); focus(); } }, 0));
  // After a mouse click a button would keep the space bar for itself; space should always play and pause.
  $("player").closest(".watch").addEventListener("click", e => { if (e.detail > 0) e.target.closest("button")?.blur(); });
  const keys = { " ": toggle, ArrowLeft: () => go(media.time() - 5), ArrowRight: () => go(media.time() + 5), n: () => jump(1), p: () => jump(-1), c: () => setCaptions(!captions), m: () => setMuted(!muted), f: fullScreen, h: nextView, Escape: () => open ? zoom(null) : setView("all") };
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.("select, input") || (e.key === " " && e.target.closest?.("button, a"))) return;
    const action = keys[e.key]; if (action) { e.preventDefault(); action(); }
  });
}, query.get("v") || "none");

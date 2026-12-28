import { card, clock, day, el, face, icon, lane, list, named, show, watch } from "./site.js";

show((main, { creators, videos }) => {
  const newest = videos.find(v => v.projects);
  const mine = creator => videos.filter(v => v.creator === creator.id);
  const projects = creator => [...new Set(mine(creator).flatMap(v => (v.projects ?? []).map(p => p.name)))];
  main.append(
    el("div", { class: "hero" }, el("div", { class: "wrap" },
      el("h1", {}, "Watch people build games with AI, project by project"),
      el("p", {}, "Streamers jump between games all day. Here every stream shows which game they are working on, so you can go straight to it."),
      newest ? el("div", { class: "big" }, ...newest.projects.map(p => el("div", { class: "row" },
        el("span", { class: "name", style: { color: p.colour } }, p.name), lane(newest, p, true)))) : null,
      newest ? el("div", { class: "under" }, el("a", { class: "go", href: watch(newest) }, icon("play"), "Watch this stream"),
        el("span", { class: "soft" }, `${newest.by.name}, ${day(newest.date)}. Click any part to start there.`)) : null)),
    el("div", { class: "wrap" },
      el("section", { id: "creators", style: { marginTop: 0 } }, el("h2", {}, "Creators"), el("div", { class: "creators" }, ...creators.map(c =>
        el("a", { class: "creator", href: `creator.html?c=${encodeURIComponent(c.id)}` }, face(c), el("div", {}, el("h3", {}, c.name),
          el("p", {}, projects(c).length ? `Working on ${list(projects(c))}` : "Not sorted yet")))))),
      el("section", { id: "streams" }, el("h2", {}, "Latest streams"), el("div", { class: "videos" }, ...videos.map(v => card(v))))));
});

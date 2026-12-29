// The YouTube video with our own controls. Times are ours: 0 is where the sorted part of the stream starts.
// YouTube does not allow anything to be drawn on top of the video, so nothing here does that.
// Their script is asked for at once, while the page still gets the files of the stream.
const script = document.createElement("script"), api = new Promise((done, failed) => { window.onYouTubeIframeAPIReady = done; script.onerror = failed; });
script.src = "https://www.youtube.com/iframe_api";
document.head.append(script);

// With `auto` the video starts by itself, unless the browser does not allow that; then it waits for a click.
export function youtube(holder, { id, start, length, from, auto, captions, onproblem }) {
  let player = null, target = from || null, since = performance.now(), ready = false, live = false, playing = false, able = false, last = 0, wanted = auto, early = null;
  const said = { speed: 1, volume: 100, muted: false, captions };
  const subtitles = () => {
    if (!able) return;
    // An empty track is no subtitles. The language is the first one this video has.
    const first = player.getOption("captions", "tracklist")?.[0]?.languageCode ?? "en";
    player.setOption("captions", "track", said.captions ? { languageCode: first } : {});
  };
  api.then(() => {
    player = new YT.Player(holder, {
      videoId: id, width: "100%", height: "100%",
      playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, autoplay: auto ? 1 : 0, start: Math.floor(start + (from || 0)), origin: location.origin },
      events: {
        onReady: () => {
          ready = true; player.setVolume(said.volume); if (said.muted) player.mute(); player.setPlaybackRate(said.speed);
          // What was clicked before YouTube was there.
          if (early !== null) player.cueVideoById({ videoId: id, startSeconds: start + early });
          if (wanted) player.playVideo();
        },
        onStateChange: ({ data }) => {
          const { PLAYING, PAUSED, ENDED, BUFFERING } = YT.PlayerState, was = live;
          playing = data === PLAYING || data === BUFFERING;
          live = data === PLAYING || data === PAUSED || data === ENDED;
          if (live && !was) since = performance.now();
        },
        onApiChange: () => { able = player.getOptions().includes("captions"); subtitles(); },
        // 101 and 150 mean that the owner does not allow it, but also that YouTube first wants to see the visitor is no robot.
        onError: ({ data }) => onproblem(data === 101 || data === 150 ? "YouTube won't play this video here right now." : `YouTube could not play this video (code ${data}).`),
      },
    });
  }, () => onproblem("YouTube could not be reached. Check your internet connection."));
  return {
    time() {
      // During an ad YouTube tells the time of the ad, so only believe it while the stream itself is on.
      const now = live ? player.getCurrentTime() - start : last;
      // After a jump YouTube needs a moment. Until it is there, show where we are going.
      if (target !== null && live && (Math.abs(now - target) < 1.5 || performance.now() - since > 5000)) target = null;
      if (target !== null) return last = target;
      if (now >= length && playing) player.pauseVideo(); // the rest of this stream is not sorted
      return last = Math.min(length, Math.max(0, now));
    },
    seek(t, dragging) { target = t; since = performance.now(); if (ready) player.seekTo(start + t, !dragging); else early = t; },
    play: () => { wanted = true; if (ready) player.playVideo(); }, pause: () => { wanted = false; if (ready) player.pauseVideo(); }, playing: () => playing,
    speed(s) { said.speed = s; if (ready) player.setPlaybackRate(s); },
    volume(v) { said.volume = v; if (ready) player.setVolume(v); },
    mute(m) { said.muted = m; if (ready) m ? player.mute() : player.unMute(); },
    captions(on) { said.captions = on; subtitles(); },
  };
}

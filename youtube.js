// The YouTube video with our own controls. Times are ours: 0 is where the sorted part of the stream starts.
// YouTube does not allow anything to be drawn on top of the video, so nothing here does that.
export function youtube(holder, { id, start, length, from, captions, onproblem }) {
  let player = null, target = from || null, since = performance.now(), ready = false, begun = false, playing = false, able = false;
  const said = { speed: 1, volume: 100, muted: false, captions };
  const subtitles = () => {
    if (!able) return;
    // An empty track is no subtitles. The language is the first one this video has.
    const first = player.getOption("captions", "tracklist")?.[0]?.languageCode ?? "en";
    player.setOption("captions", "track", said.captions ? { languageCode: first } : {});
  };
  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player(holder, {
      videoId: id, width: "100%", height: "100%",
      playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, start: Math.floor(start + (from || 0)), origin: location.origin },
      events: {
        onReady: () => { ready = true; player.setVolume(said.volume); if (said.muted) player.mute(); player.setPlaybackRate(said.speed); },
        onStateChange: ({ data }) => { playing = data === YT.PlayerState.PLAYING || data === YT.PlayerState.BUFFERING; if (data === YT.PlayerState.PLAYING) begun = true; },
        onApiChange: () => { able = player.getOptions().includes("captions"); subtitles(); },
        onError: ({ data }) => onproblem(data === 101 || data === 150 ? "The owner of this video does not allow it on other sites." : `YouTube could not play this video (code ${data}).`),
      },
    });
  };
  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  script.onerror = () => onproblem("YouTube could not be reached. Check your internet connection.");
  document.head.append(script);
  return {
    time() {
      // After a jump YouTube needs a moment. Until it is there, show where we are going.
      if (target !== null && begun && (Math.abs(player.getCurrentTime() - start - target) < 1.5 || performance.now() - since > 5000)) target = null;
      if (target !== null) return target;
      const t = begun ? player.getCurrentTime() - start : 0;
      if (t >= length && playing) player.pauseVideo(); // the rest of this stream is not sorted
      return Math.min(length, Math.max(0, t));
    },
    seek(t, dragging) { target = t; since = performance.now(); if (ready) { player.seekTo(start + t, !dragging); begun = true; } },
    play: () => { if (ready) player.playVideo(); }, pause: () => { if (ready) player.pauseVideo(); }, playing: () => playing,
    speed(s) { said.speed = s; if (ready) player.setPlaybackRate(s); },
    volume(v) { said.volume = v; if (ready) player.setVolume(v); },
    mute(m) { said.muted = m; if (ready) m ? player.mute() : player.unMute(); },
    captions(on) { said.captions = on; subtitles(); },
  };
}

/** Play pre-generated audio; fall back to speechSynthesis when URL missing or load fails. */

const stopListeners = new Set();
let activeAudio = null;
let activeToggleKey = null;
let voicesPrimed = false;
let stopSpeechRecognition = null;

function playbackKey(audioUrl, playbackRate) {
  return `${audioUrl}|${playbackRate}`;
}

function notifyStopListeners() {
  for (const listener of stopListeners) listener();
}

export function isPlaybackActive() {
  if (activeAudio && !activeAudio.paused && !activeAudio.ended) return true;
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  if (synth?.speaking || synth?.pending) return true;
  return false;
}

/** Practice STT registers stopSpeaking; playback calls this to end listening cleanly. */
export function setSpeechRecognitionStop(fn) {
  stopSpeechRecognition = fn;
}

function stopSttBeforePlayback() {
  stopSpeechRecognition?.();
}

export function subscribePlaybackStop(listener) {
  stopListeners.add(listener);
  return () => stopListeners.delete(listener);
}

function stopActiveAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
}

function pausePlayingVideos(except) {
  if (typeof document === "undefined") return;
  for (const video of document.querySelectorAll("video")) {
    if (video === except || video.paused) continue;
    video.pause();
  }
}

/** Stop sentence audio, full audio, lesson video, speech synthesis, and practice STT. */
export function stopAllPlayback(except) {
  stopSttBeforePlayback();
  stopActiveAudio();
  pausePlayingVideos(except);
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  activeToggleKey = null;
  notifyStopListeners();
}

function trackAudio(audio) {
  activeAudio = audio;
  const release = () => {
    if (activeAudio === audio) activeAudio = null;
    activeToggleKey = null;
    notifyStopListeners();
  };
  audio.addEventListener("ended", release);
  audio.addEventListener("error", release);
}

export function releaseAudio(audio) {
  if (audio && activeAudio === audio) activeAudio = null;
}

export function primeSpeechVoices() {
  if (voicesPrimed || typeof window === "undefined" || !window.speechSynthesis) return;
  voicesPrimed = true;
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener(
    "voiceschanged",
    () => window.speechSynthesis.getVoices(),
    { once: true }
  );
}

function speakWithSynthesis(text, playbackRate = 1) {
  stopSttBeforePlayback();
  if (!window.speechSynthesis) return;
  primeSpeechVoices();

  const synth = window.speechSynthesis;
  const run = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = playbackRate;
    const finish = () => {
      activeToggleKey = null;
      notifyStopListeners();
    };
    utterance.addEventListener("end", finish);
    utterance.addEventListener("error", finish);
    if (synth.paused) synth.resume();
    synth.speak(utterance);
  };

  if (synth.speaking || synth.pending) {
    synth.cancel();
    setTimeout(run, 50);
    return;
  }
  run();
}

export function toggleSpeakWord(text, audioUrl, { playbackRate = 1 } = {}) {
  const key = playbackKey(audioUrl, playbackRate);
  if (activeToggleKey === key && isPlaybackActive()) {
    stopAllPlayback();
    return;
  }
  speakWord(text, audioUrl, { playbackRate });
}

export function speakWord(text, audioUrl, { playbackRate = 1 } = {}) {
  stopAllPlayback();
  activeToggleKey = playbackKey(audioUrl, playbackRate);

  if (!audioUrl) {
    speakWithSynthesis(text, playbackRate);
    return;
  }

  const audio = new Audio(audioUrl);
  audio.playbackRate = playbackRate;
  let clipOk = false;

  const cancelFallback = () => {
    clipOk = true;
    clearTimeout(failTimer);
  };

  const fallback = () => {
    if (clipOk) return;
    clipOk = true;
    clearTimeout(failTimer);
    audio.pause();
    releaseAudio(audio);
    speakWithSynthesis(text, playbackRate);
  };

  trackAudio(audio);
  audio.addEventListener("ended", cancelFallback, { once: true });
  audio.addEventListener("error", fallback, { once: true });
  audio.addEventListener("playing", cancelFallback, { once: true });
  const failTimer = setTimeout(fallback, 800);

  audio.play().catch(fallback);
}

export function playMediaUrl(url, { onEnded, onError } = {}) {
  if (!url) {
    onError?.(new Error("No media URL"));
    return null;
  }

  stopSttBeforePlayback();
  stopAllPlayback();

  const audio = new Audio(url);
  trackAudio(audio);
  audio.addEventListener("ended", () => onEnded?.());
  audio.addEventListener("error", () => onError?.(new Error("Playback failed")));
  audio.play().catch((err) => onError?.(err));
  return audio;
}

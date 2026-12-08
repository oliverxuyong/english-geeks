#!/usr/bin/env node
/**
 * Path A for lesson003.
 * Curated transcript (English + Chinese) is the sentence text.
 * Whisper word timestamps align those lines to the video; ffmpeg cuts the clips.
 *
 *   node scripts/build-lesson003.mjs
 *
 * Requires ffmpeg-static, .venv-spacy (spaCy + a cached Whisper JSON).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import ffmpegStatic from "ffmpeg-static";
import { tokenizeWords, padId, buildWordRecords } from "./lib/tokenize.mjs";
import { emitLessonJs, ensurePublicDir, audioUrl } from "./lib/emitLesson.mjs";
import { GLOSSES } from "./lesson003-glosses.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PYTHON = path.join(ROOT, ".venv-spacy", "bin", "python");
process.env.PYTHON = PYTHON;

const { buildBlanksWithSpacy } = await import("./lib/spacyBlankRules.mjs");

const LESSON_ID = "lesson003";
const MEDIA = "/Users/yxu/Movies/Omi Screen Recorder/Mark_Carney_Press_Dinner_Part1.mp4";
const CAPTIONS = path.join(ROOT, "scripts/lesson003-MarkCarney-PressDinnerSpeechPart1.txt");
const WHISPER_JSON = path.join(ROOT, "scripts/.whisper-out/lesson003-align.json");
const CMUDICT = path.join(ROOT, "scripts/.whisper-out/cmudict.dict");
const FFMPEG = ffmpegStatic;

const PAD_START = 0.05;
const PAD_END = 0.14;

const VOCAB = [
  {
    id: "v001",
    word: "oligopoly",
    ipa: "/ˌɑləˈɡɑpəli/",
    chinese: "寡头垄断",
    english: "a market controlled by a few firms",
    meaningInContext: "加拿大电信几家巨头步调一致，他用这个词开自己的玩笑",
  },
  {
    id: "v002",
    word: "surveillance",
    ipa: "/sərˈveɪləns/",
    chinese: "监视",
    english: "close watching, often by collecting personal data",
    meaningInContext: "用个人数据给不同的人开不同的价，叫 surveillance pricing",
  },
  {
    id: "v003",
    word: "subsidies",
    ipa: "/ˈsʌbsədiz/",
    chinese: "补贴",
    english: "money a government pays to support an industry",
    meaningInContext: "联邦资助新闻业的钱，被他笑成是用来付专机餐费的",
  },
  {
    id: "v004",
    word: "interference",
    ipa: "/ˌɪntərˈfɪrəns/",
    chinese: "干涉",
    english: "unwanted involvement in someone else's affairs",
    meaningInContext: "外国干涉。这里被转用来笑 Postmedia 的美国基金老板",
  },
  {
    id: "v005",
    word: "federalism",
    ipa: "/ˈfɛdərəˌlɪzəm/",
    chinese: "联邦制",
    english: "government that shares power between a nation and its regions",
    meaningInContext: "cooperative federalism，合作联邦制，他用来称呼跟各省省长周旋",
  },
  {
    id: "v006",
    word: "determinism",
    ipa: "/dɪˈtɝmɪˌnɪzəm/",
    chinese: "决定论",
    english: "the view that events follow fixed causes",
    meaningInContext: "他说经济像钟表一样确定，借此炫耀自己是前央行行长",
  },
  {
    id: "v007",
    word: "chemtrails",
    ipa: "/ˈkɛmtreɪlz/",
    chinese: "化学凝结尾",
    english: "a conspiracy theory that aircraft trails are chemical sprays",
    meaningInContext: "他把 Poilievre 漫画成忙着追阴谋论的人",
  },
  {
    id: "v008",
    word: "deprecating",
    ipa: "/ˈdɛprəˌkeɪtɪŋ/",
    chinese: "自贬的",
    english: "tending to make oneself seem unimportant",
    meaningInContext: "self-deprecating，自嘲，记者团晚宴规定要讲的那种笑话",
  },
];

function loadPairs(file) {
  const pairs = [];
  let current = null;
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/[\u4e00-\u9fff]/.test(line)) {
      if (!current) throw new Error(`Chinese line without English: ${line.slice(0, 40)}`);
      current.chinese = line;
      pairs.push(current);
      current = null;
    } else if (current) {
      throw new Error(`Two English lines in a row: ${line.slice(0, 60)}`);
    } else {
      current = { english: line, chinese: "" };
    }
  }
  if (current) throw new Error(`English line without Chinese: ${current.english.slice(0, 60)}`);
  return pairs;
}

function normToken(word) {
  return String(word).toLowerCase().replace(/[^a-z0-9']/g, "");
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const as = a.replace(/'/g, "");
  const bs = b.replace(/'/g, "");
  if (as === bs) return 0.96;
  if (as.length > 3 && bs.length > 3 && (as.startsWith(bs) || bs.startsWith(as))) return 0.84;
  const dist = levenshtein(as, bs);
  return 1 - dist / Math.max(as.length, bs.length);
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Uint16Array(n + 1);
  let curr = new Uint16Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function align(captionTokens, whisperWords) {
  const cap = [];
  const capSent = [];
  captionTokens.forEach((tokens, si) => {
    for (const token of tokens) {
      const n = normToken(token);
      if (!n) continue;
      cap.push(n);
      capSent.push(si);
    }
  });
  const wh = [];
  const whIndex = [];
  whisperWords.forEach((word, wi) => {
    const n = normToken(word.word);
    if (!n) return;
    wh.push(n);
    whIndex.push(wi);
  });

  const n = cap.length;
  const m = wh.length;
  const gap = -0.42;
  const idx = (i, j) => i * (m + 1) + j;
  const dp = new Float32Array((n + 1) * (m + 1));
  const ptr = new Uint8Array((n + 1) * (m + 1));
  for (let i = 1; i <= n; i++) {
    dp[idx(i, 0)] = i * gap;
    ptr[idx(i, 0)] = 2;
  }
  for (let j = 1; j <= m; j++) {
    dp[idx(0, j)] = j * gap;
    ptr[idx(0, j)] = 3;
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sim = similarity(cap[i - 1], wh[j - 1]);
      const subst = sim >= 0.78 ? sim : -0.55;
      const diag = dp[idx(i - 1, j - 1)] + subst;
      const up = dp[idx(i - 1, j)] + gap;
      const left = dp[idx(i, j - 1)] + gap;
      let best = diag;
      let p = 1;
      if (up > best) {
        best = up;
        p = 2;
      }
      if (left > best) {
        best = left;
        p = 3;
      }
      dp[idx(i, j)] = best;
      ptr[idx(i, j)] = p;
    }
  }

  const hits = Array.from({ length: captionTokens.length }, () => []);
  let i = n;
  let j = m;
  let matched = 0;
  while (i > 0 || j > 0) {
    const p = ptr[idx(i, j)];
    if (i > 0 && j > 0 && p === 1) {
      if (similarity(cap[i - 1], wh[j - 1]) >= 0.78) {
        hits[capSent[i - 1]].push(whIndex[j - 1]);
        matched++;
      }
      i--;
      j--;
    } else if (i > 0 && (j === 0 || p === 2)) {
      i--;
    } else {
      j--;
    }
  }
  for (const list of hits) list.sort((a, b) => a - b);
  console.log(`Aligned ${matched}/${cap.length} caption words to Whisper.`);
  return hits;
}

function timingsFromHits(hits, whisperWords, duration) {
  const raw = hits.map((list) => {
    if (!list.length) return null;
    const first = whisperWords[list[0]];
    const last = whisperWords[list[list.length - 1]];
    return {
      start: Math.max(0, first.start - PAD_START),
      end: Math.min(duration, last.end + PAD_END),
    };
  });

  for (let i = 0; i < raw.length; i++) {
    if (raw[i]) continue;
    const prev = raw.slice(0, i).reverse().find(Boolean);
    const next = raw.slice(i + 1).find(Boolean);
    const start = prev ? prev.end : 0;
    const end = next ? next.start : duration;
    raw[i] = { start, end: Math.max(start + 0.4, end) };
    console.warn(`s${padId(i + 1)}: no word match, interpolated ${start.toFixed(2)}–${raw[i].end.toFixed(2)}`);
  }

  for (let i = 0; i < raw.length - 1; i++) {
    if (raw[i].end > raw[i + 1].start) {
      const mid = (raw[i].end + raw[i + 1].start) / 2;
      raw[i].end = mid;
      raw[i + 1].start = mid;
    }
  }
  raw[0].start = 0;
  raw[raw.length - 1].end = duration;
  return raw;
}

const ARPABET = {
  AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ",
  B: "b", CH: "tʃ", D: "d", DH: "ð", EH: "ɛ", ER: "ɝ", EY: "eɪ",
  F: "f", G: "ɡ", HH: "h", IH: "ɪ", IY: "i", JH: "dʒ", K: "k",
  L: "l", M: "m", N: "n", NG: "ŋ", OW: "oʊ", OY: "ɔɪ", P: "p",
  R: "r", S: "s", SH: "ʃ", T: "t", TH: "θ", UH: "ʊ", UW: "u",
  V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ",
};
const VOWELS = new Set(["AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);

function loadCmudict(file) {
  const dict = new Map();
  if (!fs.existsSync(file)) return dict;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line || line.startsWith(";;;")) continue;
    const parts = line.split(" ");
    const word = parts[0].toLowerCase().replace(/\(\d+\)$/, "");
    if (!dict.has(word)) dict.set(word, parts.slice(1));
  }
  return dict;
}

function arpabetToIpa(phones) {
  const items = [];
  for (const p of phones) {
    const m = /^([A-Z]+)([012])?$/.exec(p);
    if (!m) continue;
    const base = m[1];
    const stress = m[2] ?? "0";
    let text = ARPABET[base] ?? "";
    if (base === "AH" && stress === "0") text = "ə";
    else if (base === "ER" && stress === "0") text = "ɚ";
    items.push({ vowel: VOWELS.has(base), stress, text });
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const ph = items[i];
    if (!ph.vowel || ph.stress === "0") continue;
    let k = i - 1;
    while (k >= 0 && !items[k].vowel) k--;
    items.splice(k + 1, 0, { vowel: false, stress: "0", text: ph.stress === "1" ? "ˈ" : "ˌ" });
  }
  return `/${items.map((item) => item.text).join("")}/`;
}

const IPA_OVERRIDE = {
  "12": "/twɛlv/",
  paywall: "/ˈpeɪwɔl/",
  avi: "/ˈɑvi/",
  chemtrails: "/ˈkɛmtreɪlz/",
  doug: "/dʌɡ/",
  "gray's": "/ɡreɪz/",
  "jagmeet's": "/ˈdʒæɡmits/",
  mackenzie: "/məˈkɛnzi/",
  ndp: "/ˌɛn di ˈpi/",
  oligopoly: "/ˌɑləˈɡɑpəli/",
  poilievre: "/ˌpɔliˈɛv/",
  postmedia: "/ˌpoʊstˈmidiə/",
  telcos: "/ˈtɛlkoʊz/",
  wittgenstein: "/ˈvɪtɡənˌstaɪn/",
};

function ipaFor(token, dict) {
  const key = token.toLowerCase();
  if (IPA_OVERRIDE[key]) return IPA_OVERRIDE[key];
  const bare = key.replace(/'/g, "");
  const phones = dict.get(key) ?? dict.get(bare) ?? dict.get(key.replace(/'/g, ""));
  if (!phones) return "";
  return arpabetToIpa(phones);
}

function applyGlosses(lesson, dict) {
  const missing = [];
  for (const sentence of lesson.sentences) {
    for (const word of sentence.words) {
      const key = word.text.toLowerCase();
      const gloss = GLOSSES[key];
      word.ipa = ipaFor(word.text, dict);
      if (gloss) {
        word.chinese = gloss.chinese;
        word.english = gloss.english;
      } else {
        missing.push(`${word.id} ${word.text}`);
      }
    }
  }
  if (missing.length) {
    console.warn(`Missing glosses (${missing.length}):`);
    for (const line of missing) console.warn("  ", line);
  } else {
    console.log("All word glosses filled.");
  }
}

function runFfmpeg(args) {
  const result = spawnSync(FFMPEG, args, { stdio: "inherit" });
  if (result.status !== 0) throw new Error(`ffmpeg failed: ${args.join(" ")}`);
}

function main() {
  if (!fs.existsSync(MEDIA)) throw new Error(`Missing video: ${MEDIA}`);
  if (!fs.existsSync(WHISPER_JSON)) {
    throw new Error(`Missing ${WHISPER_JSON}. Run Whisper on the video first.`);
  }

  const pairs = loadPairs(CAPTIONS);
  console.log(`Captions: ${pairs.length} sentences`);
  const whisper = JSON.parse(fs.readFileSync(WHISPER_JSON, "utf8"));
  const whisperWords = (whisper.segments ?? []).flatMap((seg) => seg.words ?? []);
  const duration = Number(whisper.duration ?? whisperWords.at(-1)?.end ?? 0);
  const tokenLists = pairs.map((p) => tokenizeWords(p.english));
  const hits = align(tokenLists, whisperWords);
  const timings = timingsFromHits(hits, whisperWords, duration);

  const publicDir = ensurePublicDir(LESSON_ID, ROOT);
  const sentences = pairs.map((pair, idx) => {
    const index = idx + 1;
    const tokens = tokenLists[idx];
    const words = buildWordRecords(index, tokens);
    const blanks = buildBlanksWithSpacy(tokens, pair.english);
    const sid = padId(index);
    const timing = timings[idx];
    console.log(
      `s${sid} ${timing.start.toFixed(2)}–${timing.end.toFixed(2)}  ${pair.english.slice(0, 72)}`,
    );
    return {
      id: `s${sid}`,
      index,
      english: pair.english,
      chinese: pair.chinese,
      audioUrl: audioUrl(LESSON_ID, `s${sid}.mp3`),
      words,
      blanks,
      _start: timing.start,
      _end: timing.end,
    };
  });

  const lesson = {
    id: LESSON_ID,
    title: "Press Gallery Dinner",
    subtitle: "国会记者团晚宴",
    briefingDate: "2026-11-21",
    briefing:
      "本课是 2026 年 11 月 21 日，加拿大总理 Mark Carney 在渥太华国会记者团晚宴上的脱口秀，取到他按下“紧急喜剧按钮”为止。他拿媒体、电信寡头、省长、反对党和自己开玩笑。点开译文，括号里是典故、双关和现场才听得懂的潜台词。",
    fullAudioUrl: audioUrl(LESSON_ID, "full.mp3"),
    fullVideoUrl: audioUrl(LESSON_ID, "full.mp4"),
    headerImageUrl: audioUrl(LESSON_ID, "header.png"),
    headerImageAlt: "Mark Carney speaking at the Parliamentary Press Gallery dinner",
    videoPosterUrl: audioUrl(LESSON_ID, "poster.jpg"),
    vocabulary: VOCAB.map((v) => ({
      ...v,
      audioUrl: audioUrl(LESSON_ID, `${v.id}.m4a`),
    })),
    sentences,
  };

  applyGlosses(lesson, loadCmudict(CMUDICT));

  const fullMp3 = path.join(publicDir, "full.mp3");
  const fullMp4 = path.join(publicDir, "full.mp4");
  const poster = path.join(publicDir, "poster.jpg");
  runFfmpeg(["-y", "-i", MEDIA, "-vn", "-acodec", "libmp3lame", "-q:a", "4", fullMp3]);
  runFfmpeg([
    "-y", "-i", MEDIA,
    "-c:v", "libx264", "-crf", "30", "-preset", "veryfast",
    "-vf", "scale=-2:540",
    "-c:a", "aac", "-b:a", "96k",
    "-movflags", "+faststart",
    fullMp4,
  ]);
  runFfmpeg(["-y", "-ss", "24", "-i", MEDIA, "-frames:v", "1", "-q:v", "3", poster]);

  for (const sentence of lesson.sentences) {
    const out = path.join(publicDir, `${sentence.id}.mp3`);
    runFfmpeg([
      "-y", "-i", MEDIA,
      "-ss", String(sentence._start),
      "-to", String(sentence._end),
      "-vn", "-c:a", "libmp3lame", "-q:a", "4",
      out,
    ]);
    delete sentence._start;
    delete sentence._end;
  }

  const outJs = path.join(ROOT, "src/data/lesson003.js");
  emitLessonJs(lesson, outJs);
  console.log("Wrote", outJs);
}

main();

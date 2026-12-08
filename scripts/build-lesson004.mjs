#!/usr/bin/env node
/**
 * Path A for lesson004.
 * Sentence text and times come from scripts/lesson004-sentences.json
 * (Whisper, then hand-fixed). ffmpeg cuts one mp3 per sentence.
 *
 *   node scripts/build-lesson004.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { tokenizeWords, padId, buildWordRecords } from "./lib/tokenize.mjs";
import { emitLessonJs, ensurePublicDir, audioUrl } from "./lib/emitLesson.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FFMPEG = path.join(ROOT, "node_modules/ffmpeg-static/ffmpeg");
const venvPython = path.join(ROOT, ".venv-spacy/bin/python");
if (!process.env.PYTHON && fs.existsSync(venvPython)) {
  process.env.PYTHON = venvPython;
}
const { buildBlanksWithSpacy, isSpacyBlankingAvailable } = await import("./lib/spacyBlankRules.mjs");
const LESSON_ID = "lesson004";
const MEDIA = path.join(ROOT, "sources/lesson004.mp4");
const AUDIO = path.join(ROOT, "sources/lesson004.mp3");

const CHINESE = {
  s001: "你的笑话是怎么想出来的？",
  s002: "我的笑话是怎么想出来的？",
  s003: "哇。",
  s004: "先生，你多大了？",
  s005: "15岁。",
  s006: "好，事情是这样的。",
  s007: "一个人有趣，是因为他先对事情感兴趣。",
  s008: "所以如果你读得很多，又对这个世界感兴趣，就会不断碰到有趣的想法。",
  s009: "笑话就像一个个小谜题。弗洛伊德把它们叫做快乐的贿赂，对吧？",
  s010: "它们用来把人引进那些本来不敢想的念头，并把谈话能说到的范围拉开。",
  s011: "所以我一直在想事情。点子自己冒出来，我就写下来。",
  s012: "好像是有一点天赋，只有一点点。但作为一个人，苦干和手艺每次都会胜过天赋。",
  s013: "你不会输在别人比你更有天赋。",
  s014: "你会输在别人比你更努力。",
  s015: "我就是在苦干。",
  s016: "年轻人，你想做什么？",
  s017: "你不知道自己想做什么。",
  s018: "嗯，不，你还年轻。",
  s019: "你现在还不需要知道。",
  s020: "但去把一件事做精。",
  s021: "做什么都行。",
  s022: "没有什么是浪费时间。",
  s023: "如果你把几何学到很高的程度，人们会说：哦，那没用。",
  s024: "你永远用不上几何，因为说这话的人是傻瓜。",
  s025: "因为他们没明白，重点不在你学的是什么。",
  s026: "重点在你是怎么学的。",
  s027: "你在把注意力交给一件事。",
  s028: "把注意力交给一件事，是可以学会的本事。",
  s029: "教育就是为了这个。",
  s030: "你在学怎么付出注意力。",
  s031: "不管你这辈子做什么，都会用到它。",
  s032: "和别人相处时也用得到，把注意力给他们。",
  s033: "人就是这样爱上对方的。",
  s034: "你要学会把注意力给一个人。",
  s035: "祝你好运。",
};

/** lowercase word → [ipa, chinese, english] */
const GLOSS = {
  how: ["/haʊ/", "怎样", "in what way"],
  do: ["/du/", "做", "perform; also a helping verb"],
  you: ["/ju/", "你", "the person spoken to"],
  come: ["/kʌm/", "来", "move toward here; arise"],
  up: ["/ʌp/", "出来", "into being, in this phrase"],
  with: ["/wɪð/", "用；带有", "together with"],
  your: ["/jɔr/", "你的", "belonging to you"],
  joke: ["/dʒoʊk/", "笑话", "something said to make people laugh"],
  i: ["/aɪ/", "我", "the speaker"],
  my: ["/maɪ/", "我的", "belonging to me"],
  jokes: ["/dʒoʊks/", "笑话", "more than one joke"],
  wow: ["/waʊ/", "哇", "a sound of surprise"],
  what: ["/wʌt/", "什么", "which thing"],
  age: ["/eɪdʒ/", "年龄", "how old someone is"],
  are: ["/ɑr/", "是", "form of be"],
  sir: ["/sɝ/", "先生", "a polite name for a man"],
  "15": ["/fɪfˈtin/", "十五", "the number fifteen"],
  alright: ["/ɔlˈraɪt/", "好吧", "okay"],
  so: ["/soʊ/", "所以", "for that reason"],
  "here's": ["/hɪrz/", "这就是", "here is"],
  the: ["/ðə/", "这；那", "the definite article"],
  thing: ["/θɪŋ/", "事情", "a fact or matter"],
  being: ["/ˈbiɪŋ/", "成为；存在", "the state of existing as"],
  interesting: ["/ˈɪntrəstɪŋ/", "有趣的", "holding one's attention"],
  is: ["/ɪz/", "是", "form of be"],
  downstream: ["/ˈdaʊnˌstrim/", "随之而来", "coming later as a result"],
  of: ["/ʌv/", "的", "belonging to; from"],
  interested: ["/ˈɪntrəstɪd/", "感兴趣的", "wanting to know more"],
  if: ["/ɪf/", "如果", "on the condition that"],
  read: ["/rid/", "阅读", "look at and understand writing"],
  a: ["/ə/", "一个", "one, not specific"],
  lot: ["/lɑt/", "许多", "a large amount"],
  and: ["/ænd/", "和", "also; plus"],
  "you're": ["/jʊr/", "你是", "you are"],
  in: ["/ɪn/", "在…里", "inside; within"],
  world: ["/wɝld/", "世界", "the earth and life on it"],
  "you'll": ["/jul/", "你将会", "you will"],
  across: ["/əˈkrɔs/", "遇到", "so as to find, in come across"],
  ideas: ["/aɪˈdiəz/", "想法", "thoughts or notions"],
  all: ["/ɔl/", "全部", "the whole of"],
  time: ["/taɪm/", "时间", "minutes, hours, years"],
  like: ["/laɪk/", "像", "similar to"],
  little: ["/ˈlɪtəl/", "小的", "small"],
  puzzles: ["/ˈpʌzəlz/", "谜题", "problems that need solving"],
  freud: ["/frɔɪd/", "弗洛伊德", "Sigmund Freud, the psychologist"],
  called: ["/kɔld/", "称作", "gave the name"],
  them: ["/ðɛm/", "它们", "those things"],
  pleasure: ["/ˈplɛʒɚ/", "快乐", "a feeling of enjoyment"],
  bribes: ["/braɪbz/", "贿赂", "gifts meant to persuade someone"],
  right: ["/raɪt/", "对吧", "used to check the listener agrees"],
  "they're": ["/ðɛr/", "它们是", "they are"],
  ways: ["/weɪz/", "方法", "methods"],
  tricking: ["/ˈtrɪkɪŋ/", "哄骗", "making someone believe something by a trick"],
  people: ["/ˈpipəl/", "人们", "human beings"],
  into: ["/ˈɪntu/", "进入", "to the inside of"],
  thinking: ["/ˈθɪŋkɪŋ/", "思考", "using one's mind"],
  unthinkable: ["/ʌnˈθɪŋkəbəl/", "不敢想的", "too shocking to consider"],
  thoughts: ["/θɔts/", "念头", "ideas in the mind"],
  widening: ["/ˈwaɪdənɪŋ/", "加宽", "making wider"],
  overton: ["/ˈoʊvɚtən/", "奥弗顿", "Overton, as in the Overton window"],
  window: ["/ˈwɪndoʊ/", "窗口；范围", "an opening; here, the range of what can be said"],
  conversation: ["/ˌkɑnvɚˈseɪʃən/", "谈话", "talk between people"],
  just: ["/dʒʌst/", "只是", "simply"],
  think: ["/θɪŋk/", "想", "use the mind"],
  about: ["/əˈbaʊt/", "关于", "on the subject of"],
  stuff: ["/stʌf/", "事情", "things in general"],
  these: ["/ðiz/", "这些", "the ones here"],
  things: ["/θɪŋz/", "事情", "facts or objects"],
  occur: ["/əˈkɝ/", "出现", "come into the mind"],
  to: ["/tu/", "向；给", "in the direction of"],
  me: ["/mi/", "我", "the speaker, as object"],
  can: ["/kæn/", "能够", "be able to"],
  write: ["/raɪt/", "写下", "put words on paper"],
  down: ["/daʊn/", "下来", "onto paper, in write down"],
  "it's": ["/ɪts/", "它是", "it is"],
  "there's": ["/ðɛrz/", "有", "there is"],
  bit: ["/bɪt/", "一点", "a small amount"],
  talent: ["/ˈtælənt/", "天赋", "natural ability"],
  tiny: ["/ˈtaɪni/", "极小的", "very small"],
  but: ["/bʌt/", "但是", "however"],
  as: ["/æz/", "作为", "in the role of"],
  man: ["/mæn/", "人", "a person; here, oneself"],
  graft: ["/ɡræft/", "苦干", "hard, steady work"],
  craft: ["/kræft/", "手艺", "skill learned by practice"],
  will: ["/wɪl/", "将会", "expressing the future"],
  beat: ["/bit/", "胜过", "defeat"],
  every: ["/ˈɛvri/", "每一", "each one"],
  never: ["/ˈnɛvɚ/", "永不", "not at any time"],
  be: ["/bi/", "是；成为", "exist as"],
  out: ["/aʊt/", "超出", "beyond, in out-talented"],
  talented: ["/ˈtæləntɪd/", "有天赋的", "having natural ability"],
  by: ["/baɪ/", "被", "who does the action"],
  anyone: ["/ˈɛniˌwʌn/", "任何人", "any person"],
  outworked: ["/aʊtˈwɝkt/", "被比下去", "beaten by someone who works harder"],
  work: ["/wɝk/", "干活", "do labor"],
  hard: ["/hɑrd/", "努力地", "with a lot of effort"],
  want: ["/wɑnt/", "想要", "wish for"],
  young: ["/jʌŋ/", "年轻的", "not old"],
  "don't": ["/doʊnt/", "不", "do not"],
  know: ["/noʊ/", "知道", "have the fact in mind"],
  well: ["/wɛl/", "嗯", "a word that starts a remark"],
  no: ["/noʊ/", "不", "a negative answer"],
  need: ["/nid/", "需要", "must have"],
  yet: ["/jɛt/", "还", "up to now"],
  get: ["/ɡɛt/", "变得；获得", "become, or obtain"],
  good: ["/ɡʊd/", "擅长的", "skilled"],
  at: ["/æt/", "在", "used before the skill"],
  something: ["/ˈsʌmθɪŋ/", "某件事", "a thing not named"],
  it: ["/ɪt/", "它", "that thing"],
  "doesn't": ["/ˈdʌzənt/", "并不", "does not"],
  matter: ["/ˈmætɚ/", "要紧", "be important"],
  nothing: ["/ˈnʌθɪŋ/", "没有什么", "not anything"],
  waste: ["/weɪst/", "浪费", "a use that brings nothing"],
  study: ["/ˈstʌdi/", "学习", "spend time learning"],
  geometry: ["/dʒiˈɑmətri/", "几何", "the math of shapes"],
  high: ["/haɪ/", "高的", "far up; advanced"],
  level: ["/ˈlɛvəl/", "水平", "a degree of skill"],
  go: ["/ɡoʊ/", "说", "say, in people go"],
  oh: ["/oʊ/", "哦", "a sound of reaction"],
  "that's": ["/ðæts/", "那是", "that is"],
  pointless: ["/ˈpɔɪntlɪs/", "没用的", "without a purpose"],
  going: ["/ˈɡoʊɪŋ/", "将要", "about to"],
  because: ["/bɪˈkɔz/", "因为", "for the reason that"],
  idiots: ["/ˈɪdiəts/", "傻瓜", "foolish people"],
  they: ["/ðeɪ/", "他们", "those people"],
  realize: ["/ˈriəˌlaɪz/", "明白", "come to understand"],
  not: ["/nɑt/", "不", "a negative"],
  studying: ["/ˈstʌdiɪŋ/", "学习", "the act of studying"],
  giving: ["/ˈɡɪvɪŋ/", "给予", "handing something over"],
  attention: ["/əˈtɛnʃən/", "注意力", "careful notice"],
  skill: ["/skɪl/", "技能", "an ability you can learn"],
  that: ["/ðæt/", "那个", "the thing just mentioned"],
  learn: ["/lɝn/", "学习", "gain knowledge or skill"],
  education: ["/ˌɛdʒəˈkeɪʃən/", "教育", "teaching and schooling"],
  for: ["/fɔr/", "为了", "with the purpose of"],
  learning: ["/ˈlɝnɪŋ/", "学习", "the process of learning"],
  give: ["/ɡɪv/", "给予", "hand over"],
  whatever: ["/wətˈɛvɚ/", "无论什么", "no matter what"],
  life: ["/laɪf/", "人生", "the time one is alive"],
  other: ["/ˈʌðɚ/", "其他的", "not this one"],
  fall: ["/fɔl/", "陷入", "come into, in fall in love"],
  love: ["/lʌv/", "爱", "a strong warm feeling"],
  someone: ["/ˈsʌmˌwʌn/", "某人", "a person not named"],
  luck: ["/lʌk/", "运气", "chance that turns out well"],
};

const VOCAB = [
  ["v001", "downstream", "随之而来", "coming later as a result", "有趣是先感兴趣的结果，他用 downstream 说这个先后"],
  ["v002", "bribes", "贿赂", "gifts meant to persuade someone", "弗洛伊德把笑话叫做 pleasure bribes，用快乐把人引进一个想法"],
  ["v003", "graft", "苦干", "hard, steady work", "他说苦干和手艺会胜过天赋"],
  ["v004", "craft", "手艺", "skill learned by practice", "和 graft 并列，指练出来的本事"],
  ["v005", "talent", "天赋", "natural ability", "他承认有一点天赋，但认为苦干更重要"],
  ["v006", "outworked", "被比下去", "beaten by someone who works harder", "你不会输给更有天赋的人，会输给更努力的人"],
  ["v007", "geometry", "几何", "the math of shapes", "他拿几何举例：学什么不重要，怎么学才重要"],
  ["v008", "attention", "注意力", "careful notice", "他把教育说成学会把注意力给一件事、给一个人"],
];

function glossFor(token) {
  const key = token.toLowerCase();
  const hit = GLOSS[key];
  if (!hit) throw new Error(`Missing gloss for ${token}`);
  return { ipa: hit[0], chinese: hit[1], english: hit[2] };
}

function runFfmpeg(args) {
  const result = spawnSync(FFMPEG, args, { stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed: ${args.join(" ")}`);
  }
}

function main() {
  const dataOnly = process.argv.includes("--data-only");
  const rows = JSON.parse(
    fs.readFileSync(path.join(__dirname, "lesson004-sentences.json"), "utf8"),
  );
  const publicDir = ensurePublicDir(LESSON_ID, ROOT);
  if (!dataOnly) {
    fs.copyFileSync(AUDIO, path.join(publicDir, "full.mp3"));
    fs.copyFileSync(MEDIA, path.join(publicDir, "full.mp4"));
  }

  const sentences = rows.map((row, idx) => {
    const index = idx + 1;
    const tokens = tokenizeWords(row.english);
    const words = buildWordRecords(index, tokens).map((word) => ({
      ...word,
      ...glossFor(word.text),
    }));
    if (!isSpacyBlankingAvailable()) {
      throw new Error(
        "spaCy blanking is required (blank_out_designated_words.py levels 2/4/5). " +
          "Do not fall back to blankRules.mjs. Set PYTHON to .venv-spacy/bin/python.",
      );
    }
    const blanks = buildBlanksWithSpacy(tokens, row.english);
    const sid = padId(index);
    const start = Math.max(0, row.start);
    const end = row.end;
    if (!dataOnly) {
      const out = path.join(publicDir, `s${sid}.mp3`);
      runFfmpeg([
        "-y",
        "-i",
        AUDIO,
        "-ss",
        String(start),
        "-to",
        String(end),
        "-c:a",
        "libmp3lame",
        "-q:a",
        "4",
        out,
      ]);
    }
    console.log(`s${sid} ${start.toFixed(2)}–${end.toFixed(2)}  ${row.english.slice(0, 72)}`);
    return {
      id: `s${sid}`,
      index,
      english: row.english,
      chinese: CHINESE[row.id],
      audioUrl: audioUrl(LESSON_ID, `s${sid}.mp3`),
      words,
      blanks,
    };
  });

  if (sentences.some((s) => !s.chinese)) {
    throw new Error("A sentence is missing its Chinese line.");
  }

  const lesson = {
    id: LESSON_ID,
    title: "How Do You Come Up with Your Jokes?",
    subtitle: "笑话是怎么想出来的",
    briefing:
      "Jimmy Carr 回答别人问他笑话是怎么想出来的，然后对一个 15 岁的年轻人说：先把一件事做精。教育是在学怎么把注意力给出去。",
    fullAudioUrl: audioUrl(LESSON_ID, "full.mp3"),
    fullVideoUrl: audioUrl(LESSON_ID, "full.mp4"),
    headerImageUrl: audioUrl(LESSON_ID, "header.png"),
    headerImageAlt: "Jimmy Carr speaking",
    vocabulary: VOCAB.map(([id, word, chinese, english, meaningInContext]) => {
      const gloss = glossFor(word);
      return {
        id,
        word,
        ipa: gloss.ipa,
        chinese,
        english,
        meaningInContext,
        audioUrl: audioUrl(LESSON_ID, `${id}.m4a`),
      };
    }),
    sentences,
  };

  const outJs = path.join(ROOT, "src/data/lesson004.js");
  emitLessonJs(lesson, outJs);
  console.log("Lesson module:", outJs);
  console.log("sentences", sentences.length, "words", sentences.reduce((n, s) => n + s.words.length, 0));
}

main();

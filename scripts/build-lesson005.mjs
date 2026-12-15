#!/usr/bin/env node
/**
 * Path A for lesson005.
 * Sentence text and times come from scripts/lesson005-sentences.json.
 * ffmpeg cuts one mp3 per sentence.
 *
 *   node scripts/build-lesson005.mjs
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
const LESSON_ID = "lesson005";
const MEDIA = path.join(ROOT, "sources/lesson005.mp4");
const AUDIO = path.join(ROOT, "sources/lesson005.mp3");

const CHINESE = {
  s001: "没错，那个让他们可以胡来、却不用承担后果的制度，已经辜负了他们。",
  s002: "嗯，而且我觉得，说真的，Mamdani 今天的话里最刺人的，就是他宣布现在还要再花 1.5 亿美元，据说用来对付无家可归、精神健康，以及这些孩子本该得到的改造。",
  s003: "他暗示我们不知道怎么制止犯罪，这才是最侮辱人的。",
  s004: "事实上，纽约市本身就是怎么制止犯罪的一个绝佳例子。",
  s005: "好几届政府试过各种不同的办法，而做对了的那一届是鲁迪·朱利安尼。",
  s006: "而且他证明了，你确实可以靠把人关起来，走出一场犯罪危机。",
  s007: "我们完全知道该怎么解决。",
  s008: "办法就是把警力部署到你知道会发案的社区。",
  s009: "然后你说：管它呢，我们不在乎被抓的人结果是不是不均衡。",
  s010: "办法就是第一次就重判。",
  s011: "办法就是，如果你一再犯案，你就得一直关着。",
  s012: "我是说，大家有没有意识到，哪怕是“十振出局”的法律，也比我们现在强得多？",
  s013: "大家意识到了吗？",
  s014: "这完全荒唐。",
  s015: "所以我再说一遍，谁要是暗示我们别无选择，只能再花一亿美元去琢磨怎么解决犯罪，那才叫荒唐。",
  s016: "而实际上，这让 Mamdani 可以一边装出关心犯罪危机的样子，一边让那些左派活动人士把那 1.5 亿美元铲进自己的口袋。",
  s017: "什么也不会变好。",
};

/** lowercase word → [ipa, chinese, english] */
const GLOSS = {
  "10": ["/tɛn/", "十", "the number ten"],
  "100": ["/ˈhʌndrəd/", "一百", "one hundred"],
  "150": ["/ə ˈhʌndrəd ˈfɪfti/", "一百五十", "one hundred fifty"],
  a: ["/ə/", "一个", "one, not specific"],
  about: ["/əˈbaʊt/", "关于", "on the subject of"],
  act: ["/ækt/", "行事", "behave"],
  activists: ["/ˈæktɪvɪsts/", "活动人士", "people who campaign for a cause"],
  actually: ["/ˈæktʃəli/", "确实", "in fact"],
  additional: ["/əˈdɪʃənl/", "额外的", "more, on top of what there is"],
  administration: ["/ədˌmɪnɪˈstreɪʃən/", "一届政府", "one government in office"],
  administrations: ["/ədˌmɪnɪˈstreɪʃənz/", "几届政府", "more than one government"],
  again: ["/əˈɡɛn/", "再一次", "one more time"],
  all: ["/ɔl/", "全部", "the whole of"],
  allowing: ["/əˈlaʊɪŋ/", "让", "making it possible for"],
  allows: ["/əˈlaʊz/", "允许", "lets someone do something"],
  an: ["/ən/", "一个", "one, before a vowel sound"],
  and: ["/ænd/", "和", "also; plus"],
  announcement: ["/əˈnaʊnsmənt/", "宣布", "a public statement"],
  another: ["/əˈnʌðɚ/", "又一个", "one more"],
  apparently: ["/əˈpɛrəntli/", "据说", "as it seems"],
  are: ["/ɑr/", "是", "form of be"],
  arrested: ["/əˈrɛstɪd/", "被逮捕", "taken by the police"],
  be: ["/bi/", "是；成为", "exist as"],
  better: ["/ˈbɛtɚ/", "更好", "improved"],
  but: ["/bʌt/", "但是", "however"],
  called: ["/kɔld/", "叫做", "given the name"],
  can: ["/kæn/", "能够", "be able to"],
  care: ["/kɛr/", "在乎", "feel concern"],
  choice: ["/tʃɔɪs/", "选择", "the chance to choose"],
  city: ["/ˈsɪti/", "城市", "a large town"],
  comments: ["/ˈkɑmɛnts/", "言论", "things said"],
  committed: ["/kəˈmɪtɪd/", "犯下", "done, of a crime"],
  completely: ["/kəmˈplitli/", "完全地", "entirely"],
  consequence: ["/ˈkɑnsɪkwəns/", "后果", "a result you have to face"],
  crime: ["/kraɪm/", "犯罪", "an act that breaks the law"],
  crisis: ["/ˈkraɪsɪs/", "危机", "a time of severe trouble"],
  different: ["/ˈdɪfrənt/", "不同的", "not the same"],
  disparate: ["/ˈdɪspɚət/", "不均衡的", "markedly unequal"],
  do: ["/du/", "做", "perform; also a helping verb"],
  dollars: ["/ˈdɑlɚz/", "美元", "US money"],
  "don't": ["/doʊnt/", "不", "do not"],
  enriching: ["/ɪnˈrɪtʃɪŋ/", "让人发财", "making someone richer"],
  even: ["/ˈivɪn/", "哪怕", "used to stress a surprising case"],
  exactly: ["/ɪɡˈzæktli/", "确切地", "in a precise way"],
  example: ["/ɪɡˈzæmpəl/", "例子", "a case that shows something"],
  fact: ["/fækt/", "事实", "something true"],
  failed: ["/feɪld/", "辜负", "let someone down"],
  figure: ["/ˈfɪɡjɚ/", "弄清楚", "work out"],
  first: ["/fɝst/", "第一", "before all others"],
  fool: ["/ful/", "傻瓜", "a silly person; here, acting wildly"],
  get: ["/ɡɛt/", "变得", "become"],
  getting: ["/ˈɡɛtɪŋ/", "得到", "receiving"],
  giuliani: ["/ˌdʒuliˈɑni/", "朱利安尼", "Rudy Giuliani, a former New York mayor"],
  giving: ["/ˈɡɪvɪŋ/", "给予", "handing out"],
  going: ["/ˈɡoʊɪŋ/", "将要", "about to"],
  got: ["/ɡɑt/", "做到", "succeeded in"],
  had: ["/hæd/", "有过", "the past of have"],
  harsh: ["/hɑrʃ/", "严厉的", "severe"],
  has: ["/hæz/", "已经", "form of have"],
  have: ["/hæv/", "有", "possess; also a helping verb"],
  he: ["/hi/", "他", "the man spoken about"],
  health: ["/hɛlθ/", "健康", "the condition of the body and mind"],
  his: ["/hɪz/", "他的", "belonging to him"],
  homelessness: ["/ˈhoʊmləsnəs/", "无家可归", "the state of having no home"],
  honestly: ["/ˈɑnɪstli/", "说真的", "to speak frankly"],
  how: ["/haʊ/", "怎样", "in what way"],
  i: ["/aɪ/", "我", "the speaker"],
  if: ["/ɪf/", "如果", "on the condition that"],
  improvement: ["/ɪmˈpruvmənt/", "改进", "a change for the better"],
  in: ["/ɪn/", "在…里", "inside; within"],
  insane: ["/ɪnˈseɪn/", "荒唐的", "wildly unreasonable"],
  insinuation: ["/ɪnˌsɪnjuˈeɪʃən/", "暗指", "an unpleasant hint"],
  insulting: ["/ɪnˈsʌltɪŋ/", "侮辱人的", "rude and offensive"],
  into: ["/ˈɪntu/", "进入", "to the inside of"],
  is: ["/ɪz/", "是", "form of be"],
  it: ["/ɪt/", "它", "that thing"],
  "it's": ["/ɪts/", "这是", "it is"],
  itself: ["/ɪtˈsɛlf/", "本身", "that thing, and no other"],
  jail: ["/dʒeɪl/", "把人关起来", "put people in prison"],
  kids: ["/kɪdz/", "孩子", "children; here, the young offenders"],
  know: ["/noʊ/", "知道", "have the fact in mind"],
  law: ["/lɔ/", "法律", "a rule made by government"],
  leftist: ["/ˈlɛftɪst/", "左派的", "of the political left"],
  locked: ["/lɑkt/", "关着", "kept shut in"],
  making: ["/ˈmeɪkɪŋ/", "使得", "causing"],
  mamdani: ["/mɑmˈdɑni/", "曼达尼", "Zohran Mamdani, the New York mayor"],
  "mamdani's": ["/mɑmˈdɑniz/", "曼达尼的", "belonging to Mamdani"],
  mean: ["/min/", "意思是", "used to explain what you are saying"],
  meaningful: ["/ˈminɪŋfəl/", "有意义的", "having real importance"],
  mental: ["/ˈmɛntl/", "精神的", "of the mind"],
  million: ["/ˈmɪljən/", "百万", "a thousand thousands"],
  most: ["/moʊst/", "最", "to the greatest degree"],
  multiple: ["/ˈmʌltəpəl/", "多个", "more than one"],
  neighborhoods: ["/ˈneɪbɚˌhʊdz/", "社区", "areas of a city"],
  new: ["/nu/", "新的", "here, part of the name New York"],
  no: ["/noʊ/", "没有", "not any"],
  "nothing's": ["/ˈnʌθɪŋz/", "什么也不会", "nothing is"],
  now: ["/naʊ/", "现在", "at this time"],
  of: ["/ʌv/", "的", "belonging to; from"],
  oh: ["/oʊ/", "哦", "a sound of reaction"],
  on: ["/ɑn/", "在…上", "touching the surface of"],
  one: ["/wʌn/", "一个", "a single"],
  out: ["/aʊt/", "出去", "away from the inside"],
  outcomes: ["/ˈaʊtˌkʌmz/", "结果", "the ways things turn out"],
  own: ["/oʊn/", "自己的", "belonging to oneself"],
  part: ["/pɑrt/", "部分", "a piece of a whole"],
  people: ["/ˈpipəl/", "人们", "human beings"],
  pockets: ["/ˈpɑkɪts/", "口袋", "places money is kept"],
  police: ["/pəˈlis/", "警察", "the force that enforces the law"],
  presence: ["/ˈprɛzəns/", "部署", "being there"],
  pretend: ["/prɪˈtɛnd/", "假装", "act as if something is true"],
  prime: ["/praɪm/", "绝佳的", "the best example"],
  proved: ["/pruvd/", "证明了", "showed to be true"],
  realize: ["/ˈriəˌlaɪz/", "意识到", "come to understand"],
  really: ["/ˈriəli/", "实际上", "in truth"],
  rehabilitation: ["/ˌriəˌbɪlɪˈteɪʃən/", "改造", "training meant to change an offender"],
  ridiculous: ["/rɪˈdɪkjələs/", "荒唐的", "deserving to be laughed at"],
  right: ["/raɪt/", "对的", "correct"],
  rudy: ["/ˈrudi/", "鲁迪", "the first name of Giuliani"],
  say: ["/seɪ/", "说", "speak words"],
  sentences: ["/ˈsɛntənsɪz/", "刑期", "punishments set by a court"],
  should: ["/ʃʊd/", "应该", "used to say what is right"],
  shovel: ["/ˈʃʌvəl/", "铲", "move something in heaps"],
  so: ["/soʊ/", "所以", "for that reason"],
  solve: ["/sɑlv/", "解决", "find the answer to"],
  spend: ["/spɛnd/", "花", "pay out money"],
  stay: ["/steɪ/", "保持", "remain"],
  stop: ["/stɑp/", "制止", "make something end"],
  strategies: ["/ˈstrætədʒiz/", "办法", "plans of action"],
  strike: ["/straɪk/", "一次犯案", "one offense, in a strike law"],
  strikes: ["/straɪks/", "多次犯案", "repeated offenses"],
  sure: ["/ʃʊr/", "确定", "certain"],
  system: ["/ˈsɪstəm/", "制度", "an organized set of rules"],
  take: ["/teɪk/", "拿走", "get hold of"],
  target: ["/ˈtɑrɡɪt/", "针对", "aim at"],
  targeting: ["/ˈtɑrɡɪtɪŋ/", "把…对准", "aiming something at"],
  thanks: ["/θæŋks/", "多亏", "because of"],
  that: ["/ðæt/", "那个", "the thing just mentioned"],
  "that's": ["/ðæts/", "那是", "that is"],
  the: ["/ðə/", "这；那", "the definite article"],
  their: ["/ðɛr/", "他们的", "belonging to them"],
  them: ["/ðɛm/", "他们", "those people"],
  these: ["/ðiz/", "这些", "the ones here"],
  thing: ["/θɪŋ/", "事情", "a fact or matter"],
  think: ["/θɪŋk/", "认为", "have an opinion"],
  time: ["/taɪm/", "次", "an occasion"],
  to: ["/tu/", "去；向", "used before a verb"],
  today: ["/təˈdeɪ/", "今天", "on this day"],
  tried: ["/traɪd/", "试过", "attempted"],
  up: ["/ʌp/", "起来", "into a closed state, in locked up"],
  very: ["/ˈvɛri/", "非常", "used to stress the following word"],
  wants: ["/wɑnts/", "想要", "wishes for"],
  was: ["/wʌz/", "是", "past of be"],
  way: ["/weɪ/", "方法", "a manner of doing something"],
  we: ["/wi/", "我们", "the speaker and others"],
  well: ["/wɛl/", "嗯", "a word that starts a remark"],
  what: ["/wʌt/", "什么", "which thing"],
  when: ["/wɛn/", "当…时", "at the time that"],
  where: ["/wɛr/", "在那里", "in the place that"],
  while: ["/waɪl/", "同时", "at the same time as"],
  who: ["/hu/", "那些人", "the people that"],
  "who's": ["/huz/", "谁被", "who is"],
  without: ["/wɪˈðaʊt/", "没有", "not having"],
  would: ["/wʊd/", "会", "used for a supposed result"],
  yeah: ["/jɛ/", "对", "yes"],
  yes: ["/jɛs/", "是的", "an affirmative answer"],
  york: ["/jɔrk/", "约克", "part of the name New York"],
  you: ["/ju/", "你", "the person spoken to; people in general"],
  your: ["/jɔr/", "你的", "belonging to you"],
};

const VOCAB = [
  ["v001", "consequence", "后果", "a result you have to face", "她说制度让人胡来，却没有后果"],
  ["v002", "insulting", "侮辱人的", "rude and offensive", "她觉得市长的话最刺人"],
  ["v003", "insinuation", "暗指", "an unpleasant hint", "暗指大家不知道怎么制止犯罪"],
  ["v004", "rehabilitation", "改造", "training meant to change an offender", "她说这些孩子本该得到改造"],
  ["v005", "disparate", "不均衡的", "markedly unequal", "她说执法不必在乎抓人结果均不均衡"],
  ["v006", "administration", "一届政府", "one government in office", "她说朱利安尼那一届政府做对了"],
  ["v007", "ridiculous", "荒唐的", "deserving to be laughed at", "她说现在的状况完全荒唐"],
  ["v008", "activists", "活动人士", "people who campaign for a cause", "她说钱会被左派活动人士拿走"],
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
    fs.readFileSync(path.join(__dirname, "lesson005-sentences.json"), "utf8"),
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
    title: "We Know Exactly How to Solve It",
    subtitle: "制止犯罪，办法其实就在那儿",
    briefingDate: "2026-12-14",
    briefing:
      "Kaylee McGhee White 在福克斯新闻上谈纽约市长 Mamdani：他宣布还要再花钱对付无家可归和精神健康。她说这是在暗示人们不知道怎么制止犯罪，而纽约自己就有过做成的例子。",
    fullAudioUrl: audioUrl(LESSON_ID, "full.mp3"),
    fullVideoUrl: audioUrl(LESSON_ID, "full.mp4"),
    headerImageUrl: audioUrl(LESSON_ID, "header.png"),
    headerImageAlt: "Kaylee McGhee White on Fox News",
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

  const outJs = path.join(ROOT, "src/data/lesson005.js");
  emitLessonJs(lesson, outJs);
  console.log("Lesson module:", outJs);
  console.log("sentences", sentences.length, "words", sentences.reduce((n, s) => n + s.words.length, 0));
}

main();

#!/usr/bin/env node
/**
 * Regenerate sentence blanks in an existing lesson using spaCy blank_out_designated_words.
 * Usage: node scripts/apply-spacy-blanks.mjs [lessonId]
 * Default lessonId: lesson001 → src/data/lesson001.js
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const venvPython = path.join(root, ".venv-spacy/bin/python");
if (!process.env.PYTHON && fs.existsSync(venvPython)) {
  process.env.PYTHON = venvPython;
}

const { buildBlanksWithSpacy, isSpacyBlankingAvailable } = await import("./lib/spacyBlankRules.mjs");

const lessonId = process.argv[2] ?? "lesson001";
const lessonPath = path.join(root, "src/data", `${lessonId}.js`);

if (!isSpacyBlankingAvailable()) {
  console.error(
    "spaCy blanking is required. blankRules.mjs must not be used for a finished lesson.\n" +
      "Run: export PYTHON=\"$(pwd)/.venv-spacy/bin/python\" && node scripts/apply-spacy-blanks.mjs " +
      lessonId,
  );
  process.exit(1);
}

const mod = await import(lessonPath);
const lesson = mod[lessonId];

for (const s of lesson.sentences) {
  const tokens = s.words.map((w) => w.text);
  s.blanks = buildBlanksWithSpacy(tokens, s.english);
}

fs.writeFileSync(lessonPath, `export const ${lessonId} = ${JSON.stringify(lesson, null, 2)};\n`);
console.log("Updated blanks in", lessonPath);

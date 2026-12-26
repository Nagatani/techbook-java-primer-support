/**
 * 手がかりの説明と候補（検索で決まる部分）を採点する。モデルは使わないので数秒で終わる。
 *
 *   npm run test:guide               全問
 *   npm run test:guide -- --set dev  調整用の質問だけ
 */
import fs from 'node:fs';
import { gradeResult, summarize } from '../eval/grade.mjs';
import { QUESTIONS } from '../eval/questions.mjs';
import { FaqIndex, parseFaq } from '../src/lib/faq.ts';
import { buildGuide } from '../src/lib/guide.ts';
import { ErrorNoteIndex } from '../src/lib/notes.ts';
import { TextbookSearchEngine } from '../src/lib/search.ts';

const i = process.argv.indexOf('--set');
const only = i >= 0 ? process.argv[i + 1] : null;
const load = (name) =>
  JSON.parse(fs.readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8'));
const engine = new TextbookSearchEngine(load('textbook.json'));
const notes = new ErrorNoteIndex(load('error-notes.json'));
const faq = parseFaq(fs.readFileSync(new URL('../content/faq.md', import.meta.url), 'utf8'));
for (const f of faq) {
  if (!engine.getById(f.sectionId)) throw new Error(`content/faq.md の「${f.title}」の節 ${f.sectionId} がありません`);
}
const faqIndex = new FaqIndex(faq);

for (const set of ['dev', 'test', 'holdout', 'holdout2', 'holdout3', 'holdout4'].filter((s) => !only || s === only)) {
  const rows = QUESTIONS.filter((q) => q.set === set).map((item) => {
    const result = buildGuide(item.q, engine, notes, faqIndex);
    return { item, result, outOfScope: !!item.outOfScope, ...gradeResult(item, result) };
  });
  for (const r of rows) {
    const { guide, choices } = r.result;
    const got = guide ? `${guide.kind} ${guide.title ?? ''}` : `候補 ${choices.map((c) => c.title).join(' ｜ ')}`;
    console.log(`${r.outcome.padEnd(7)} [${set}] ${r.item.q} -> ${got}`);
  }
  console.log(`${set}: ${summarize(rows)}\n`);
}

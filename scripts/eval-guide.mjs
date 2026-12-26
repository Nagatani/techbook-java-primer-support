/**
 * 手がかりの説明（検索で決まる部分）を採点する。モデルは使わないので数秒で終わる。
 *
 *   npm run test:guide               全問
 *   npm run test:guide -- --set dev  調整用の質問だけ
 */
import fs from 'node:fs';
import { grade } from '../eval/grade.mjs';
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
const count = (list, f) => `${list.filter(f).length}/${list.length}`;

for (const set of ['dev', 'test', 'holdout', 'holdout2', 'holdout3'].filter((s) => !only || s === only)) {
  const rows = QUESTIONS.filter((q) => q.set === set).map((item) => {
    const guide = buildGuide(item.q, engine, notes, faqIndex);
    return { item, guide, ...grade(item, guide) };
  });
  for (const r of rows) {
    const why = [
      ...r.missing.map((m) => `不足 ${m}`),
      ...r.wrong.map((w) => `誤り ${w}`),
      r.section === false && `節 ${r.guide?.matchedId}`,
    ].filter(Boolean);
    const got = `${r.guide?.kind ?? 'なし'} ${r.guide?.title ?? ''}`;
    console.log(`${r.ok ? 'OK' : 'NG'} [${set}] ${r.item.q} -> ${got}${why.length ? `  <- ${why.join(' / ')}` : ''}`);
  }
  const inScope = rows.filter((r) => !r.item.outOfScope);
  const outScope = rows.filter((r) => r.item.outOfScope);
  console.log(
    `${set}: 要点 ${count(inScope, (r) => r.ok)}  節 ${count(inScope, (r) => r.section)}  範囲外 ${count(outScope, (r) => r.ok)}\n`
  );
}

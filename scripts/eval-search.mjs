import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextbookSearchEngine } from '../src/lib/search.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataPath = path.resolve(__dirname, '../public/data/textbook.json');

const entries = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const engine = new TextbookSearchEngine(entries);

// Representative beginner questions with expected chapter/section prefixes
const BENCHMARK = [
  { q: 'ループが止まらなくなった', expect: ['ch02-05'] },
  { q: '配列の要素を全部表示したい', expect: ['ch02-06'] },
  { q: '文字列を==で比較したら結果がおかしい', expect: ['ch02-08'] },
  { q: 'NullPointerExceptionが出た', expect: ['ch04-07', 'ch09-09', 'ch13-01'] },
  { q: 'cannot find symbol というエラーが出た', expect: ['ch02-11', 'ch01-'] },
  { q: 'セミコロンを忘れてコンパイルエラーになった', expect: ['ch02-11', 'ch02-02'] },
  { q: '継承とオーバーライドの違いが分からない', expect: ['ch05-03', 'ch05-'] },
  { q: '抽象クラスとインターフェイスの違い', expect: ['ch07-'] },
  { q: 'ArrayListに要素を追加したい', expect: ['ch09-'] },
  { q: 'HashMapでキーから値を取得したい', expect: ['ch09-'] },
  { q: 'ラムダ式の書き方が分からない', expect: ['ch11-'] },
  { q: 'Stream APIでfilterやmapを使いたい', expect: ['ch12-'] },
  { q: 'try-catchで例外を処理したい', expect: ['ch13-'] },
  { q: 'ファイルを1行ずつ読み込みたい', expect: ['ch14-02', 'ch14-01'] },
  { q: 'JUnitでユニットテストを書きたい', expect: ['ch21-'] },
];

let top1Hits = 0;
let top3Hits = 0;

for (const item of BENCHMARK) {
  const results = engine.search(item.q, 3);
  const ids = results.map((r) => r.entry.id);
  const match = (id) => item.expect.some((prefix) => id.startsWith(prefix));
  const isTop1 = ids[0] ? match(ids[0]) : false;
  const isTop3 = ids.some(match);
  if (isTop1) top1Hits += 1;
  if (isTop3) top3Hits += 1;

  const mark = isTop1 ? 'PASS(1)' : isTop3 ? 'PASS(3)' : 'MISS   ';
  const summary = results.map((r) => `${r.entry.id}:${r.entry.section.slice(0, 14)}`).join(' | ');
  console.log(`${mark}  ${item.q}\n        -> ${summary}`);
}

console.log(`\nTop-1: ${top1Hits}/${BENCHMARK.length} (${Math.round((top1Hits / BENCHMARK.length) * 100)}%)`);
console.log(`Top-3: ${top3Hits}/${BENCHMARK.length} (${Math.round((top3Hits / BENCHMARK.length) * 100)}%)`);

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextbookSearchEngine } from '../src/lib/search.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataPath = path.resolve(__dirname, '../public/data/textbook.json');

const entries = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const engine = new TextbookSearchEngine(entries);

// 35 realistic beginner pitfalls extracted from the textbook's chapters and common-errors sections
const BENCHMARK = [
  // Ch1: Setup & first program
  { q: 'クラス名とファイル名が一致しないと言われる', expect: ['ch01-08', 'ch02-11'] },
  { q: 'mainメソッドが見つからないとエラーが出る', expect: ['ch01-08', 'ch01-06'] },
  { q: 'JDKが見つからないと言われた', expect: ['ch01-08', 'ch01-04', 'app-a-'] },
  { q: 'NumberFormatExceptionが出た', expect: ['ch01-08', 'ch02-09'] },

  // Ch2: Basic syntax
  { q: 'Integerとintの使い分けについておしえてください', expect: ['ch09-03', 'ch02-01', 'ch02-04'] },
  { q: 'ループが止まらなくなった', expect: ['ch02-05'] },
  { q: '整数同士の割り算で小数にならない', expect: ['ch02-04', 'ch02-03'] },
  { q: '配列の要素を全部表示したい', expect: ['ch02-06'] },
  { q: '配列の範囲外アクセスでエラーが出た', expect: ['ch02-06'] },
  { q: '文字列を==で比較したら結果がおかしい', expect: ['ch02-08', 'ch03-11'] },
  { q: 'cannot find symbol というエラーが出た', expect: ['ch02-11'] },
  { q: 'セミコロンを忘れてコンパイルエラーになった', expect: ['ch02-11', 'ch02-02'] },

  // Ch3-4: OOP basics & encapsulation
  { q: 'staticメソッドからフィールドを参照できない', expect: ['ch03-08', 'ch03-13'] },
  { q: 'クラスとインスタンスの違いが分からない', expect: ['ch03-03', 'ch03-06', 'ch03-13'] },
  { q: 'privateなフィールドにアクセスできない', expect: ['ch03-07', 'ch04-'] },
  { q: 'NullPointerExceptionが出た', expect: ['ch04-07', 'ch09-09'] },
  { q: 'コンストラクターのエラーが直らない', expect: ['ch04-07', 'ch04-'] },

  // Ch5-6: Inheritance & immutability
  { q: 'super()の呼び出しでエラーになった', expect: ['ch05-08', 'ch05-'] },
  { q: '継承とオーバーライドの違いが分からない', expect: ['ch05-03', 'ch05-'] },
  { q: 'キャストしたらClassCastExceptionが出た', expect: ['ch05-08', 'ch05-', 'ch09-09'] },
  { q: 'finalの変数に再代入できない', expect: ['ch06-07', 'ch06-'] },
  { q: 'BigDecimalで計算や比較をしたい', expect: ['ch06-07', 'ch06-'] },

  // Ch7-8: Abstract, interface, special classes
  { q: '抽象クラスをnewしたらエラーになった', expect: ['ch07-08', 'ch07-02'] },
  { q: '抽象クラスとインターフェイスの違い', expect: ['ch07-04', 'ch07-03', 'ch07-02'] },
  { q: 'recordの値をgetで呼んだらエラーが出た', expect: ['ch08-05', 'ch08-'] },

  // Ch9-12: Collections, generics, lambda, Stream
  { q: 'forループ中にリストを削除したらConcurrentModificationException', expect: ['ch09-09', 'ch09-06'] },
  { q: '不変リストに追加したらUnsupportedOperationExceptionが出た', expect: ['ch09-09', 'ch06-07'] },
  { q: 'HashMapでキーから値を取得したい', expect: ['ch09-'] },
  { q: 'equalsとhashCodeの両方を書く理由', expect: ['ch09-09', 'ch05-06'] },
  { q: 'ラムダ式の書き方が分からない', expect: ['ch11-'] },
  { q: 'ラムダ式の中から外のローカル変数を変更できない', expect: ['ch11-06', 'ch18-06', 'ch08-05'] },
  { q: 'Stream APIでfilterやmapを使いたい', expect: ['ch12-'] },
  { q: 'Streamの終端操作を忘れて動かない', expect: ['ch12-05', 'ch12-'] },

  // Ch13-14: Exceptions & File I/O
  { q: 'try-catchで例外を処理したい', expect: ['ch13-'] },
  { q: 'ファイルを1行ずつ読み込みたい', expect: ['ch14-02', 'ch14-01'] },
  { q: 'ファイルが文字化けする（UTF-8）', expect: ['ch14-09', 'ch14-02'] },

  // Ch15-24: Threads, GUI, JUnit, Build, DB
  { q: 'デッドロックが起きて止まる', expect: ['ch15-08', 'ch15-'] },
  { q: 'GUIでボタンやコンポーネントが表示されない', expect: ['ch17-03', 'ch17-'] },
  { q: 'ボタンを押すと画面が固まる', expect: ['ch18-06', 'ch19-05'] },
  { q: 'JUnitでユニットテストを書きたい', expect: ['ch21-'] },
  { q: 'メイン・マニフェスト属性がありませんと出た', expect: ['ch23-04', 'ch23-'] },
  { q: 'データベースでcommitを忘れて変更が消えた', expect: ['ch24-09', 'ch24-'] },
];

let top1Hits = 0;
let top3Hits = 0;
const misses = [];

for (const item of BENCHMARK) {
  const results = engine.search(item.q, 3);
  const ids = results.map((r) => r.entry.id);
  const match = (id) => item.expect.some((prefix) => id.startsWith(prefix));
  const isTop1 = ids[0] ? match(ids[0]) : false;
  const isTop3 = ids.some(match);
  if (isTop1) top1Hits += 1;
  if (isTop3) top3Hits += 1;

  if (!isTop1) {
    misses.push({
      mark: isTop3 ? 'TOP3' : 'MISS',
      q: item.q,
      expect: item.expect.join(','),
      got: results.map((r) => `${r.entry.id}:${r.entry.section.slice(0, 14)}`).join(' | '),
    });
  }
}

console.log(`Questions: ${BENCHMARK.length}`);
console.log(`Top-1: ${top1Hits}/${BENCHMARK.length} (${Math.round((top1Hits / BENCHMARK.length) * 100)}%)`);
console.log(`Top-3: ${top3Hits}/${BENCHMARK.length} (${Math.round((top3Hits / BENCHMARK.length) * 100)}%)`);

if (misses.length > 0) {
  console.log('\n--- Non-Top-1 ---');
  for (const m of misses) {
    console.log(`${m.mark}  ${m.q} (expect: ${m.expect})\n      -> ${m.got}`);
  }
}

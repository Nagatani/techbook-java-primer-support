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
  { q: 'クラス名とファイル名が一致しないと言われる', expect: ['ch01-09', 'ch02-12'] },
  { q: 'mainメソッドが見つからないとエラーが出る', expect: ['ch01-09', 'ch01-07'] },
  { q: 'JDKが見つからないと言われた', expect: ['ch01-09', 'ch01-05', 'app-a-'] },
  { q: 'NumberFormatExceptionが出た', expect: ['ch01-09', 'ch02-10'] },

  // Ch2: Basic syntax
  { q: 'Integerとintの使い分けについておしえてください', expect: ['ch09-04', 'ch02-02', 'ch02-05'] },
  { q: 'ループが止まらなくなった', expect: ['ch02-06'] },
  { q: '整数同士の割り算で小数にならない', expect: ['ch02-05', 'ch02-04'] },
  { q: '配列の要素を全部表示したい', expect: ['ch02-07'] },
  { q: '配列の範囲外アクセスでエラーが出た', expect: ['ch02-07'] },
  { q: '文字列を==で比較したら結果がおかしい', expect: ['ch02-09', 'ch03-12'] },
  { q: 'cannot find symbol というエラーが出た', expect: ['ch02-12'] },
  { q: 'セミコロンを忘れてコンパイルエラーになった', expect: ['ch02-12', 'ch02-03'] },

  // Ch3-4: OOP basics & encapsulation
  { q: 'staticメソッドからフィールドを参照できない', expect: ['ch03-09', 'ch03-14'] },
  { q: 'クラスとインスタンスの違いが分からない', expect: ['ch03-04', 'ch03-07', 'ch03-14'] },
  { q: 'privateなフィールドにアクセスできない', expect: ['ch03-08', 'ch04-'] },
  { q: 'NullPointerExceptionが出た', expect: ['ch04-08', 'ch09-10'] },
  { q: 'コンストラクターのエラーが直らない', expect: ['ch04-08', 'ch04-'] },

  // Ch5-6: Inheritance & immutability
  { q: 'super()の呼び出しでエラーになった', expect: ['ch05-09', 'ch05-'] },
  { q: '継承とオーバーライドの違いが分からない', expect: ['ch05-04', 'ch05-'] },
  { q: 'キャストしたらClassCastExceptionが出た', expect: ['ch05-09', 'ch05-', 'ch09-10'] },
  { q: 'finalの変数に再代入できない', expect: ['ch06-08', 'ch06-'] },
  { q: 'BigDecimalで計算や比較をしたい', expect: ['ch06-08', 'ch06-'] },

  // Ch7-8: Abstract, interface, special classes
  { q: '抽象クラスをnewしたらエラーになった', expect: ['ch07-09', 'ch07-03'] },
  { q: '抽象クラスとインターフェイスの違い', expect: ['ch07-05', 'ch07-04', 'ch07-03'] },
  { q: 'recordの値をgetで呼んだらエラーが出た', expect: ['ch08-06', 'ch08-'] },

  // Ch9-12: Collections, generics, lambda, Stream
  { q: 'forループ中にリストを削除したらConcurrentModificationException', expect: ['ch09-10', 'ch09-07'] },
  { q: '不変リストに追加したらUnsupportedOperationExceptionが出た', expect: ['ch09-10', 'ch06-08'] },
  { q: 'HashMapでキーから値を取得したい', expect: ['ch09-'] },
  { q: 'equalsとhashCodeの両方を書く理由', expect: ['ch09-10', 'ch05-07'] },
  { q: 'ラムダ式の書き方が分からない', expect: ['ch11-'] },
  { q: 'ラムダ式の中から外のローカル変数を変更できない', expect: ['ch11-07', 'ch18-07', 'ch08-06'] },
  { q: 'Stream APIでfilterやmapを使いたい', expect: ['ch12-'] },
  { q: 'Streamの終端操作を忘れて動かない', expect: ['ch12-06', 'ch12-'] },

  // Ch13-14: Exceptions & File I/O
  { q: 'try-catchで例外を処理したい', expect: ['ch13-'] },
  { q: 'ファイルを1行ずつ読み込みたい', expect: ['ch14-03', 'ch14-02'] },
  { q: 'ファイルが文字化けする（UTF-8）', expect: ['ch14-10', 'ch14-03'] },

  // Ch15-24: Threads, GUI, JUnit, Build, DB
  { q: 'デッドロックが起きて止まる', expect: ['ch15-09', 'ch15-'] },
  { q: 'GUIでボタンやコンポーネントが表示されない', expect: ['ch17-04', 'ch17-'] },
  { q: 'ボタンを押すと画面が固まる', expect: ['ch18-07', 'ch19-06'] },
  { q: 'JUnitでユニットテストを書きたい', expect: ['ch21-'] },
  { q: 'メイン・マニフェスト属性がありませんと出た', expect: ['ch23-05', 'ch23-'] },
  { q: 'データベースでcommitを忘れて変更が消えた', expect: ['ch24-10', 'ch24-'] },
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

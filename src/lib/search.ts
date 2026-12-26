import MiniSearch from 'minisearch';
import type { SearchResult, TextbookEntry } from '../types';

const ASCII_WORD_RE = /[a-zA-Z0-9_]+/g;
const CJK_RUN_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]+/g;

// Beginner phrasing -> textbook terminology expansion
const SYNONYMS: Array<{ patterns: string[]; excludePatterns?: string[]; expand: string[] }> = [
  {
    patterns: ['ループ', '繰り返し', 'まわす', '回す', '止まらない', '無限'],
    expand: ['制御構造', 'while', 'for', '繰り返し', 'ループ'],
  },
  {
    patterns: ['条件', '分岐', 'もし', '場合分け'],
    expand: ['if', 'switch', '条件分岐'],
  },
  {
    patterns: ['割り算', '小数', '切り捨て', '型変換', 'キャスト'],
    expand: ['型変換', 'キャスト', 'int', 'double', '算術演算子'],
  },
  {
    patterns: ['配列', '要素', '全部表示', '一覧'],
    expand: ['配列', '拡張for', 'for', 'length', 'ArrayIndexOutOfBoundsException'],
  },
  {
    patterns: ['文字列', '文字'],
    expand: ['文字列', 'equals', 'String'],
  },
  {
    patterns: ['ぬるぽ', 'null', 'NullPointerException'],
    expand: ['NullPointerException', 'null', 'エラー'],
  },
  {
    patterns: ['エラー', '動かない', 'コンパイル', '落ちる', 'クラッシュ'],
    expand: ['エラー'],
  },
  {
    patterns: ['例外'],
    expand: ['例外', 'try', 'catch', 'Exception'],
  },
  {
    patterns: ['表示', '出力', 'プリント', '画面に出'],
    expand: ['println', '出力'],
  },
  {
    patterns: ['入力', 'キーボード', '読み込み'],
    expand: ['Scanner', 'parseInt', '入力'],
  },
  {
    patterns: ['リスト', '可変長', '追加'],
    expand: ['ArrayList', 'List', 'コレクション'],
  },
  {
    patterns: ['マップ', '辞書', '連想配列', 'キー'],
    expand: ['Map', 'HashMap', 'コレクション'],
  },
  {
    patterns: ['セット', '重複'],
    expand: ['Set', 'HashSet', 'コレクション'],
  },
  {
    patterns: ['ファイル', '保存', '読み書き', 'csv'],
    excludePatterns: ['ファイル名', 'クラス名'],
    expand: ['ファイルI/O', 'Files', 'BufferedReader', 'Path', 'CSV'],
  },
  {
    patterns: ['スレッド', '並列', '並行', '同時'],
    expand: ['マルチスレッド', 'Thread', 'ExecutorService', 'synchronized'],
  },
  {
    patterns: ['画面', 'ボタン', 'ウィンドウ', 'gui', 'クリック'],
    expand: ['GUI', 'Swing', 'JFrame', 'イベント', 'ActionListener'],
  },
  {
    patterns: ['テスト', 'junit', '検証'],
    expand: ['ユニットテスト', 'JUnit', 'テスト'],
  },
  {
    patterns: ['db', 'データベース', 'sql', 'テーブル'],
    expand: ['データベース', 'JDBC', 'SQL'],
  },
  {
    patterns: ['継承', '親クラス', '子クラス', 'オーバーライド'],
    expand: ['継承', 'extends', 'ポリモーフィズム', 'オーバーライド'],
  },
  {
    patterns: ['インターフェース', 'インターフェイス', '実装'],
    expand: ['インターフェイス', 'implements', '抽象クラス'],
  },
];

const STOP_BIGRAMS = new Set([
  'のよ', 'よう', 'たい', 'ない', 'です', 'ます', 'した', 'して', 'から',
  'まで', 'こと', 'もの', 'とき', 'ため', 'それ', 'これ', 'あれ', 'どの',
  'ここ', 'そこ', 'あそ', 'どこ', 'ある', 'いる', 'なる', 'する', 'でき',
  'って', 'った', 'んで', 'んだ', 'けど', 'ても', 'でも', 'では', 'には',
  'とは', 'のは', 'のが', 'のを', 'のに', 'ので', 'だけ', 'など', 'おり',
  'ませ', 'せん', 'なか', 'かっ', 'くな', 'られ', 'れる', 'が出', '出た',
  '言わ', 'われ', '起き', 'きて', 'たら', 'なら', 'しま', 'いま', 'まし',
  '方法', 'やり', '方わ', 'わか', 'らな', '教え', 'えて', 'くだ', 'ださ',
  'さい', '分か', 'なっ', 'てし', 'おか', 'かし', 'しい', '結果',
]);

function normalizeText(text: string): string {
  return text.normalize('NFKC').toLowerCase();
}

/**
 * Custom tokenizer optimized for mixed Japanese + Java identifier text.
 * - Extracts full ASCII words/identifiers (e.g., NullPointerException, ArrayList, if)
 * - Extracts 2-grams from Japanese runs so substring matches work cleanly
 */
export function tokenizeJapanese(text: string): string[] {
  const normalized = normalizeText(text);
  const tokens: string[] = [];

  const asciiMatches = normalized.match(ASCII_WORD_RE);
  if (asciiMatches) {
    for (const word of asciiMatches) {
      if (word.length >= 1) {
        tokens.push(word);
      }
    }
  }

  const cjkRuns = normalized.match(CJK_RUN_RE);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      if (run.length === 1) {
        tokens.push(run);
        continue;
      }
      // Also include short whole words (2..6 chars) for exact boost
      if (run.length <= 6) {
        tokens.push(run);
      }
      for (let i = 0; i <= run.length - 2; i += 1) {
        const bg = run.slice(i, i + 2);
        if (!STOP_BIGRAMS.has(bg)) {
          tokens.push(bg);
        }
      }
    }
  }

  return tokens;
}

function expandQuery(rawQuery: string): string {
  const qLower = normalizeText(rawQuery);
  const extras: string[] = [];

  for (const rule of SYNONYMS) {
    if (
      rule.excludePatterns &&
      rule.excludePatterns.some((ep) => qLower.includes(normalizeText(ep)))
    ) {
      continue;
    }
    if (rule.patterns.some((p) => qLower.includes(normalizeText(p)))) {
      extras.push(...rule.expand);
    }
  }

  if (extras.length === 0) return rawQuery;
  return `${rawQuery} ${extras.join(' ')}`;
}

interface IndexedDoc {
  id: string;
  chapter: string;
  section: string;
  location: string;
  keywordsText: string;
  subheadingsText: string;
  summary: string;
}

const META_SECTION_PENALTY = 0.55;
const RELATIVE_SCORE_THRESHOLD = 0.18;

export class TextbookSearchEngine {
  private readonly miniSearch: MiniSearch<IndexedDoc>;
  private readonly entryMap: Map<string, TextbookEntry>;

  constructor(entries: TextbookEntry[]) {
    this.entryMap = new Map(entries.map((e) => [e.id, e]));

    this.miniSearch = new MiniSearch<IndexedDoc>({
      fields: ['section', 'keywordsText', 'subheadingsText', 'chapter', 'summary'],
      storeFields: ['id'],
      tokenize: tokenizeJapanese,
      processTerm: (term) => term,
      searchOptions: {
        boost: {
          section: 4.0,
          keywordsText: 3.6,
          subheadingsText: 2.8,
          chapter: 1.8,
          summary: 1.3,
        },
        prefix: (term) => /^[a-z0-9_]+$/.test(term) && term.length >= 2,
        fuzzy: (term) => (/^[a-z0-9_]+$/.test(term) && term.length >= 5 ? 0.2 : false),
        combineWith: 'OR',
      },
    });

    const docs: IndexedDoc[] = entries.map((e) => ({
      id: e.id,
      chapter: e.chapter,
      section: e.section,
      location: e.location,
      keywordsText: e.keywords.join(' '),
      subheadingsText: (e.subheadings ?? []).join(' '),
      summary: e.summary,
    }));

    this.miniSearch.addAll(docs);
  }

  search(query: string, limit = 3): SearchResult[] {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const expanded = expandQuery(trimmed);
    const rawResults = this.miniSearch.search(expanded);

    // Down-rank summary/exercise meta sections so explanatory sections lead
    const adjusted: SearchResult[] = [];
    for (const r of rawResults) {
      const entry = this.entryMap.get(String(r.id));
      if (!entry) continue;
      const multiplier = entry.isMetaSection ? META_SECTION_PENALTY : 1.0;
      adjusted.push({ entry, score: r.score * multiplier });
    }

    adjusted.sort((a, b) => b.score - a.score);

    if (adjusted.length === 0) return [];
    const topScore = adjusted[0].score;
    const minScore = topScore * RELATIVE_SCORE_THRESHOLD;

    // Keep strong matches; drop noisy tail results beyond relative threshold
    return adjusted
      .filter((r, idx) => idx === 0 || r.score >= minScore)
      .slice(0, limit);
  }

  getById(id: string): TextbookEntry | undefined {
    return this.entryMap.get(id);
  }

  get count(): number {
    return this.entryMap.size;
  }
}

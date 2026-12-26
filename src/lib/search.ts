import MiniSearch from 'minisearch';
import type { SearchResult, TextbookEntry } from '../types';

const ASCII_WORD_RE = /[a-zA-Z0-9_]+/g;
const CJK_RUN_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]+/g;
const HIRAGANA_ONLY_RE = /^[\u3040-\u309f]+$/;

type SegmenterLike = {
  segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }>;
};

const jaSegmenter: SegmenterLike | null =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('ja', { granularity: 'word' })
    : null;

// Conversational stopwords & particles stripped during query preprocessing
const JP_STOPWORDS = new Set([
  'の', 'と', 'を', 'は', 'が', 'に', 'で', 'へ', 'も', 'や', 'か', 'ね', 'よ',
  'から', 'まで', 'より', 'など', 'だけ', 'ほど', 'くらい', 'ぐらい', 'ずつ',
  'こと', 'もの', 'とき', 'ため', 'よう', 'そう', 'それ', 'これ', 'あれ',
  'ここ', 'そこ', 'あそこ', 'どこ', 'どれ', 'どの', '何', 'なに', 'なん',
  'ある', 'いる', 'なる', 'する', 'できる', 'れる', 'られる', 'せる',
  'です', 'ます', 'ました', 'ません', 'でした', 'たい', 'ない', 'なく',
  'しない', 'したら', 'すれば', 'なら', 'たら', 'ても', 'でも', 'けど',
  'ので', 'のに', 'とは', 'には', 'では', 'には', 'という', 'って', 'った',
  'について', 'お', 'し', 'て', 'た', 'だ', 'な', 'い', 'え', 'えて', 'くだ',
  'さい', 'ください', 'おしえ', 'おしえて', '教え', '教えて', '分', '分か',
  'わから', '分からない', 'わからない', '言', 'われ', 'われる', '出', '出た',
  '結果', 'おかしい', '起き', '起きて', '忘れ', '忘れて', '忘れ', '名', '中',
]);

// Generic question/intent terms dropped ONLY when specific technical terms exist
const GENERIC_QUESTION_WORDS = new Set([
  '使い分け', '使い分ける', '違い', '比較', '方法', 'やり方', '書き方',
  '使い方', '意味', '理由', '原因', '対処', '確認', '質問', '相談',
  '問題', '内容', '場合', '部分', '箇所', 'エラー', '出', '出た',
]);

// Beginner phrasing -> textbook terminology expansion
const SYNONYMS: Array<{ patterns: string[]; excludePatterns?: string[]; expand: string[] }> = [
  {
    patterns: ['クラス名とファイル名', 'ファイル名とクラス名'],
    expand: ['クラス名とファイル名の不一致', 'よくあるエラーと対処法'],
  },
  {
    patterns: ['範囲外', 'arrayindexoutofboundsexception'],
    expand: ['ArrayIndexOutOfBoundsException', '配列', '範囲外'],
  },
  {
    patterns: ['integer', 'ラッパー', 'ボクシング', 'オートボクシング'],
    expand: ['Integer', 'ラッパークラス', 'オートボクシング', 'プリミティブ型', '基本データ型'],
  },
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
    patterns: ['ぬるぽ', 'null', 'nullpointerexception'],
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
  'さい', '分か', 'なっ', 'てし', 'おか', 'かし', 'しい', '結果', 'につ',
  'つい', 'いて', 'おし', 'しえ',
]);

function normalizeText(text: string): string {
  return text.normalize('NFKC').toLowerCase();
}

/**
 * Custom tokenizer optimized for mixed Japanese + Java identifier text.
 * - Uses browser-native Intl.Segmenter('ja', { granularity: 'word' }) when available (0 KB overhead)
 * - Extracts full ASCII words/identifiers (e.g., NullPointerException, Integer, int)
 * - Adds 2-grams for Japanese compound words so partial matches still work cleanly
 */
export function tokenizeJapanese(text: string): string[] {
  const normalized = normalizeText(text);
  const tokens: string[] = [];

  if (jaSegmenter) {
    for (const seg of jaSegmenter.segment(normalized)) {
      if (!seg.isWordLike) continue;
      const word = seg.segment.trim();
      if (!word) continue;

      if (/^[a-z0-9_]+$/.test(word)) {
        tokens.push(word);
        continue;
      }

      if (JP_STOPWORDS.has(word)) continue;
      if (word.length === 1 && HIRAGANA_ONLY_RE.test(word)) continue;

      tokens.push(word);

      // Also emit 2-grams for longer CJK words so compound mismatches still hit
      if (word.length >= 3 && CJK_RUN_RE.test(word)) {
        CJK_RUN_RE.lastIndex = 0;
        for (let i = 0; i <= word.length - 2; i += 1) {
          const bg = word.slice(i, i + 2);
          if (!STOP_BIGRAMS.has(bg)) {
            tokens.push(bg);
          }
        }
      }
    }
    return tokens;
  }

  // Fallback for environments without Intl.Segmenter
  const asciiMatches = normalized.match(ASCII_WORD_RE);
  if (asciiMatches) {
    for (const word of asciiMatches) {
      if (word.length >= 1) tokens.push(word);
    }
  }

  const cjkRuns = normalized.match(CJK_RUN_RE);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      if (run.length === 1) {
        tokens.push(run);
        continue;
      }
      if (run.length <= 6) tokens.push(run);
      for (let i = 0; i <= run.length - 2; i += 1) {
        const bg = run.slice(i, i + 2);
        if (!STOP_BIGRAMS.has(bg)) tokens.push(bg);
      }
    }
  }

  return tokens;
}

/**
 * Returns core technical/content terms extracted from the query (for LLM guardrails).
 */
export function extractCoreTerms(rawQuery: string): string[] {
  const normalized = normalizeText(rawQuery);
  const terms: string[] = [];
  const seen = new Set<string>();

  const push = (t: string) => {
    if (!t || seen.has(t)) return;
    seen.add(t);
    terms.push(t);
  };

  if (jaSegmenter) {
    for (const seg of jaSegmenter.segment(normalized)) {
      if (!seg.isWordLike) continue;
      const word = seg.segment.trim();
      if (!word) continue;
      if (/^[a-z0-9_]+$/.test(word)) {
        if (word.length >= 2) push(word);
        continue;
      }
      if (JP_STOPWORDS.has(word) || GENERIC_QUESTION_WORDS.has(word)) continue;
      if (word.length === 1 && HIRAGANA_ONLY_RE.test(word)) continue;
      push(word);
    }
  } else {
    const ascii = normalized.match(ASCII_WORD_RE) ?? [];
    for (const w of ascii) {
      if (w.length >= 2) push(w);
    }
  }

  return terms;
}

/**
 * Extracts meaningful query keywords using Japanese word segmentation
 * before passing to MiniSearch. Generic words like 「使い分け」「教えて」
 * are dropped whenever specific technical terms are present.
 */
export function preprocessQuery(rawQuery: string): string {
  const normalized = normalizeText(rawQuery);
  const specificTerms: string[] = [];
  const genericTerms: string[] = [];

  if (jaSegmenter) {
    for (const seg of jaSegmenter.segment(normalized)) {
      if (!seg.isWordLike) continue;
      const word = seg.segment.trim();
      if (!word) continue;

      if (/^[a-z0-9_]+$/.test(word)) {
        specificTerms.push(word);
        continue;
      }

      if (JP_STOPWORDS.has(word)) continue;
      if (word.length === 1 && HIRAGANA_ONLY_RE.test(word)) continue;

      if (GENERIC_QUESTION_WORDS.has(word)) {
        genericTerms.push(word);
      } else {
        specificTerms.push(word);
      }
    }
  }

  const baseTerms =
    specificTerms.length > 0
      ? specificTerms
      : genericTerms.length > 0
        ? genericTerms
        : [rawQuery];

  const baseQuery = baseTerms.join(' ');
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

  // 記号は単語として切り出されないので、意味のわかる語に置き換える
  if (/\d\s*\/\s*\d/.test(qLower)) extras.push('割り算', '型変換', '整数');
  if (qLower.includes('==')) extras.push('==とequalsの違い', 'equals', '参照');

  if (extras.length === 0) return baseQuery;
  return `${baseQuery} ${extras.join(' ')}`;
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

    const processed = preprocessQuery(trimmed);
    const rawResults = this.miniSearch.search(processed);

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

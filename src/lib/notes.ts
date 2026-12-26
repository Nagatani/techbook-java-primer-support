import MiniSearch from 'minisearch';
import type { ErrorNote, TextbookEntry } from '../types';
import type { TextbookSearchEngine } from './search.ts';
import { extractCoreTerms, tokenizeJapanese } from './search.ts';

// 1位との差が大きいメモは、別の話題のことが多いので渡さない
const RELATIVE_SCORE_THRESHOLD = 0.45;
const MAX_NOTES = 3;
const MAX_CANDIDATES = 5;

interface IndexedNote {
  id: string;
  title: string;
  body: string;
  terms: string;
}

/** 付録P（よくあるエラーと対処法）から作った対処メモの検索 */
export class ErrorNoteIndex {
  private readonly miniSearch: MiniSearch<IndexedNote>;
  private readonly noteMap: Map<string, ErrorNote>;

  constructor(notes: ErrorNote[]) {
    this.noteMap = new Map(notes.map((n) => [n.id, n]));
    this.miniSearch = new MiniSearch<IndexedNote>({
      fields: ['title', 'body', 'terms'],
      tokenize: tokenizeJapanese,
      processTerm: (term) => term,
      searchOptions: {
        boost: { title: 2, body: 1, terms: 1 },
        // クラス名やメソッド名は、日本語の一般的な語より手がかりになる
        boostTerm: (term) => (/^[a-z][a-z0-9_.]{2,}$/.test(term) ? 4 : 1),
        combineWith: 'OR',
      },
    });
    this.miniSearch.addAll(
      notes.map((n) => ({
        id: n.id,
        title: n.title,
        body: [n.message ?? '', ...n.points, ...n.fixes].join(' '),
        terms: n.terms,
      }))
    );
  }

  search(query: string, limit = MAX_NOTES): ErrorNote[] {
    // 言い換えで広げた語は話題がずれやすいので、質問に出てきた語だけで探す
    const terms = extractCoreTerms(query);
    if (terms.length === 0) return [];
    const hits = this.miniSearch.search(terms.join(' '));
    // 2語以上の質問で1語しか当たらないメモは、たまたま当たった可能性が高い
    const needed = Math.min(2, terms.length);
    return hits
      .filter((h) => h.queryTerms.length >= needed && h.score >= hits[0].score * RELATIVE_SCORE_THRESHOLD)
      .slice(0, limit)
      .map((h) => this.noteMap.get(String(h.id)))
      .filter((n): n is ErrorNote => n !== undefined);
  }
}

export interface AdviceMaterials {
  candidates: TextbookEntry[];
  /** 節の検索でも同じ章が見つかったメモ */
  notes: ErrorNote[];
  /** メモの検索だけで見つかったもの。話題がずれていることが多い */
  weakNotes: ErrorNote[];
}

const chapterOf = (sectionId: string) => sectionId.slice(0, 4);

/** 説明に使う節の候補と対処メモを選ぶ。メモが指す節は、検索の候補になくても加える */
export function selectMaterials(
  query: string,
  engine: TextbookSearchEngine,
  noteIndex: ErrorNoteIndex | null
): AdviceMaterials {
  const found = engine.search(query, MAX_CANDIDATES).map((r) => r.entry);
  const hits = noteIndex?.search(query) ?? [];
  const chapters = new Set(found.map((e) => chapterOf(e.id)));
  const notes = hits.filter((n) => chapters.has(chapterOf(n.sectionId)));
  const weakNotes = hits.filter((n) => !chapters.has(chapterOf(n.sectionId)));
  const extra = [...new Set(notes.map((n) => n.sectionId))]
    .filter((id) => !found.some((e) => e.id === id))
    .map((id) => engine.getById(id))
    .filter((e): e is TextbookEntry => e !== undefined);
  return { candidates: [...found.slice(0, MAX_CANDIDATES - extra.length), ...extra], notes, weakNotes };
}

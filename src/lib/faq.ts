import type { FaqItem } from '../types';
import { extractCoreTerms, tokenizeJapanese } from './search.ts';

/** content/faq.md を読む。書き方の誤りは、気づけるようにエラーにする */
export function parseFaq(markdown: string): FaqItem[] {
  return markdown
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const [title, ...lines] = part.trim().split('\n');
      const field = (name: string) =>
        lines.find((l) => l.startsWith(`${name}:`))?.slice(name.length + 1).trim();
      const section = field('節')?.match(/^(\d+)\.(\d+)$/);
      const phrases = field('言い回し')?.split(' / ').map((p) => p.trim()).filter(Boolean) ?? [];
      const answer = lines.filter((l) => !/^(?:節|言い回し):/.test(l)).join('').trim();
      if (!section || phrases.length === 0 || !answer) {
        throw new Error(`content/faq.md の「${title}」に、節・言い回し・説明のどれかがありません`);
      }
      const sectionId = `ch${section[1].padStart(2, '0')}-${section[2].padStart(2, '0')}`;
      return { title: title.trim(), sectionId, phrases, answer };
    });
}

// 点数（最大2）がこれより低いものは、別の話題のことが多いので使わない
const MIN_SCORE = 1.3;
// 候補として並べる下限。学生が選ぶので、低めにする
const MIN_SUGGEST_SCORE = 0.4;
const ANSWER_WEIGHT = 1;

const IDENTIFIER_RE = /^[a-z][a-z0-9_]{2,}$/;
// 「教えて」「どういう意味」のような、話題を表さない語
const FILLER_RE = /^(?:[ぁ-ん]+|意味|使う|使い方|違い|違う|使い分け|理由|場合)$/;

const termsOf = (text: string) => new Set([...extractCoreTerms(text), ...tokenizeJapanese(text)]);

/** よくある質問の検索。似たものがなければ何も返さない */
export class FaqIndex {
  private readonly items: Array<{
    item: FaqItem;
    terms: Set<string>;
    phrases: Array<Set<string>>;
    answer: Set<string>;
  }>;
  private readonly df = new Map<string, number>();

  constructor(faq: FaqItem[]) {
    this.items = faq.map((item) => {
      const phrases = [item.title, ...item.phrases].map(termsOf);
      return {
        item,
        phrases,
        terms: new Set(phrases.flatMap((p) => [...p])),
        answer: termsOf(item.answer),
      };
    });
    for (const { terms } of this.items) {
      for (const t of terms) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    }
  }

  private weight(term: string): number {
    if (FILLER_RE.test(term)) return 0.3;
    return Math.log(1 + this.items.length / (this.df.get(term) ?? 0.5));
  }

  private sum(terms: Iterable<string>): number {
    let total = 0;
    for (const t of terms) total += this.weight(t);
    return total;
  }

  /** 点数の高い順。coverage は質問の語が言い回しに出てくる割合 */
  rank(query: string): Array<{ item: FaqItem; score: number; coverage: number }> {
    const q = termsOf(query);
    const total = this.sum(q);
    if (total === 0) return [];
    return this.items
      .map(({ item, terms, phrases }) => {
        const coverage = this.sum([...q].filter((t) => terms.has(t))) / total;
        // いちばん近い言い回しとの重なり（両方の語に対する割合）
        const closest = Math.max(
          ...phrases.map((p) => (2 * this.sum([...q].filter((t) => p.has(t)))) / (total + this.sum(p)))
        );
        return { item, coverage, score: coverage + closest };
      })
      .sort((a, b) => b.score - a.score);
  }

  /**
   * 自信はないが、近そうなもの（最大 limit 件）。
   * 言い回しにない言葉でも、説明の本文に出てくれば手がかりにする
   */
  suggest(query: string, limit: number): FaqItem[] {
    const q = [...termsOf(query)];
    const total = this.sum(q);
    const answers = new Map(this.items.map((i) => [i.item, i]));
    return this.rank(query)
      .map(({ item, score }) => {
        const { terms, answer } = answers.get(item)!;
        const inAnswer = this.sum(q.filter((t) => !terms.has(t) && answer.has(t)));
        return { item, score: score + (ANSWER_WEIGHT * inAnswer) / total };
      })
      .filter((r) => r.score >= MIN_SUGGEST_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((r) => r.item);
  }

  find(query: string): FaqItem | null {
    const best = this.rank(query)[0];
    if (!best || best.score < MIN_SCORE) return null;
    // 質問に出てきたクラス名やメソッド名が言い回しにないものは、別の話題とみなす
    const known = this.items.find((i) => i.item === best.item)?.terms;
    const unknown = [...termsOf(query)].some((t) => IDENTIFIER_RE.test(t) && !known?.has(t));
    return unknown ? null : best.item;
  }
}

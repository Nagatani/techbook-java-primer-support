import type { ErrorNote, FaqItem, Guide, GuideResult, TextbookEntry } from '../types';
import type { FaqIndex } from './faq.ts';
import { selectMaterials, type AdviceMaterials, type ErrorNoteIndex } from './notes.ts';
import { extractCoreTerms, tokenizeJapanese, type TextbookSearchEngine } from './search.ts';

const MAX_POINTS = 4;

/** 違いや意味を聞く質問。エラーの対処より、節の説明のほうが答えに近い */
const CONCEPT_QUERY_RE =
  /違い(?!ない)|どう違|違うの|ちがい|使い分け|とは(?!言)|って何|意味|何のため|うれしい|関係|どういう|いつ使|どんなとき/;

// 前の章の振り返りや、これから学ぶことの予告。答えにならないので載せない
const PREAMBLE_RE = /これまで|本章|この章|前章|見ていきます|思い出して|でしょうか。$|触れました|学びます/;

/** 学生に見せる説明の単位（対処メモ1つか、節の抜粋1つ） */
interface MaterialBlock {
  title: string;
  sectionId: string;
  kind: 'note' | 'section';
  /** 質問に近い文（原文のまま） */
  points: string[];
  fixes: string[];
}

function sectionTitle(entry: TextbookEntry): string {
  return entry.section.replace(/^(?:\d+|[A-Z])\.\d+\s+/, '').trim();
}

/** 質問の語を多く含む文を選び、元の順に並べる。差がなければ先頭の文を優先する */
function pickRelevant(points: string[], query: string, limit: number): string[] {
  if (points.length <= limit) return points;
  const terms = new Set([...extractCoreTerms(query), ...tokenizeJapanese(query)]);
  const scored = points.map((text, i) => {
    const words = new Set(tokenizeJapanese(text));
    let score = 0;
    for (const t of terms) if (words.has(t)) score += /^[a-z]/.test(t) ? 2 : 1;
    return { text, i, score: score - i * 0.1 };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .sort((a, b) => a.i - b.i)
    .map((s) => s.text);
}

/** 節の抜粋から前置きを除き、その節で読める内容を小見出しで補う */
function sectionPoints(entry: TextbookEntry, query: string): string[] {
  // 途中で切れた文（…で終わる）は載せない
  const sentences = (entry.summary.match(/[^。]+。/g) ?? []).map((t) => t.trim());
  const body = sentences.filter((t) => !PREAMBLE_RE.test(t));
  const subs = (entry.subheadings ?? []).filter((t) => t.length <= 40);
  const topics = pickRelevant(subs, query, 3);
  const guide = topics.length > 0 ? [`この節の${topics.map((t) => `「${t}」`).join('')}で説明しています。`] : [];
  return [...pickRelevant(body.length > 0 ? body : sentences, query, MAX_POINTS), ...guide];
}

function noteBlock(note: ErrorNote, query: string): MaterialBlock {
  return {
    title: note.title,
    sectionId: note.sectionId,
    kind: 'note',
    points: pickRelevant(note.points, query, MAX_POINTS),
    fixes: note.fixes,
  };
}

/** 質問にいちばん近い説明を1つ選ぶ。文は教科書の資料の原文のまま使う */
function selectBlock(query: string, materials: AdviceMaterials): MaterialBlock | null {
  const notes = materials.notes.map((n) => noteBlock(n, query));
  const weak = materials.weakNotes.map((n) => noteBlock(n, query));
  const sections = materials.candidates
    .filter((c) => !/よくある(?:エラー|失敗)/.test(c.section) && !c.isMetaSection)
    .map<MaterialBlock>((c) => ({
      title: sectionTitle(c),
      sectionId: c.id,
      kind: 'section',
      points: sectionPoints(c, query),
      fixes: [],
    }))
    .filter((b) => b.points.length > 0);
  const ordered = CONCEPT_QUERY_RE.test(query)
    ? [...sections, ...notes, ...weak]
    : [...notes, ...sections, ...weak];
  return ordered[0] ?? null;
}

function renderBlock(block: MaterialBlock): string {
  const fixes = block.fixes.length > 0 ? `直し方の例：${block.fixes.join('／')}。` : '';
  const lead = block.kind === 'note' ? `「${block.title.replace(/[「」]/g, '')}」に当たりそうです。` : '';
  return [lead, ...block.points, fixes].join('');
}

const REFUSAL_TEXT = {
  範囲外: 'この教科書では扱っていない内容のようです。Javaの学習でつまずいていることがあれば、その内容を入力してください。',
  課題: '課題の解答やプログラムそのものは表示しません。どこまで書けたか、どこで止まっているかを入力すると、読むとよい節を案内します。',
} as const;

const REFUSAL_QUESTION = {
  範囲外: '「教科書では扱っていない『〇〇』について調べたいのですが、参考になる資料はありますか？」',
  課題: '「課題の『〇〇』まで書けたのですが、次に何を考えればよいかが分かりません」',
} as const;

// 教科書で答えられない質問のうち、はっきりわかるものだけを規則で見分ける（小さいAIモデルには見分けられない）
const OTHER_TECH_RE =
  /python|ruby|javascript|typescript|react|vue\.?js|angular|php|swift|kotlin|rust|golang|go言語|c#|c\+\+|unity|html|css|excel|パイソン|ルビー/i;
const JAVA_RE = /java(?!script)|ジャバ/i;
const TASK_RE = /課題|宿題|レポート|演習|練習問題|提出/;
const ANSWER_RE = /答え|解答|正解|コード|プログラム|ソース|実装/;
const REQUEST_RE = /ください|下さい|ちょうだい|頂戴|ほしい|欲しい|書いて|作って|見せて|出して|教えて|全部|丸ごと/;

function detectRefusal(query: string): keyof typeof REFUSAL_TEXT | null {
  const q = query.normalize('NFKC');
  if (TASK_RE.test(q) && ANSWER_RE.test(q) && REQUEST_RE.test(q)) return '課題';
  if (OTHER_TECH_RE.test(q) && !JAVA_RE.test(q)) return '範囲外';
  return null;
}

const COMMON_ERRORS_URL =
  'https://github.com/Nagatani/techbook-java-primer/blob/main/appendix/common-errors/chapters';

const MAX_CHOICES = 3;

export function faqGuide(item: FaqItem): Guide {
  return { kind: 'faq', title: item.title, explanation: item.answer, matchedId: item.sectionId };
}

function blockGuide(block: MaterialBlock): Guide {
  return {
    kind: block.kind,
    title: block.title,
    explanation: renderBlock(block),
    matchedId: block.sectionId,
    ...(block.kind === 'note'
      ? { sourceUrl: `${COMMON_ERRORS_URL}/chapter${block.sectionId.slice(2, 4)}.md` }
      : {}),
  };
}

/** 質問への案内を作る。検索だけで決まるので、軽量モードでもAIモードでも同じ内容になる */
export function buildGuide(
  query: string,
  engine: TextbookSearchEngine,
  noteIndex: ErrorNoteIndex | null,
  faqIndex: FaqIndex | null
): GuideResult {
  const refusal = detectRefusal(query);
  if (refusal) {
    const guide: Guide = { kind: 'refusal', explanation: REFUSAL_TEXT[refusal], question: REFUSAL_QUESTION[refusal] };
    return { guide, choices: [], fallback: null };
  }

  const materials = selectMaterials(query, engine, noteIndex);
  const block = selectBlock(query, materials);
  const fallback = block ? blockGuide(block) : null;
  const near = faqIndex?.suggest(query, MAX_CHOICES + 1) ?? [];

  // 用意した説明にはっきり当たれば、それを出す
  const faq = faqIndex?.find(query);
  if (faq) {
    const others = near.filter((n) => n !== faq).slice(0, MAX_CHOICES - 1);
    return { guide: faqGuide(faq), choices: others.map(faqGuide), fallback };
  }

  // 当たりに自信がないときは、近い質問とエラーの対処メモを並べて選んでもらう
  const choices = near.slice(0, MAX_CHOICES).map(faqGuide);
  const note = materials.notes[0];
  if (note && !choices.some((c) => c.title === note.title)) choices.push(blockGuide(noteBlock(note, query)));
  if (choices.length === 0) return { guide: fallback, choices, fallback };
  return { guide: null, choices, fallback };
}

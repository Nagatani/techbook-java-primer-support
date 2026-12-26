import type { QuestionTemplate, TextbookEntry } from '../types';

function cleanSectionTitle(section: string): string {
  return section.replace(/^(?:\d+|[A-Z])\.\d+\s+/, '').trim();
}

export function buildQuestionTemplates(
  query: string,
  topEntry?: TextbookEntry
): QuestionTemplate[] {
  const topic = topEntry ? cleanSectionTitle(topEntry.section) : query.trim().slice(0, 24) || '〇〇';
  const chapterLabel = topEntry ? topEntry.chapter : '該当する章';
  const isErrorQuery = /エラー|例外|Exception|動かない|止まら|落ち|バグ/i.test(query);

  if (isErrorQuery) {
    return [
      {
        label: 'エラーの原因を聞く',
        text: `「${topic}」を読んで試したのですが、『（出たエラーや症状）』の原因が分かりません。どこを確認すればよいですか？`,
      },
      {
        label: '考え方を確認する',
        text: `${chapterLabel}の「${topic}」について、『自分の想定と実際の動きが違う理由』が分かりません。`,
      },
      {
        label: '穴埋めテンプレート',
        text: `「『〇〇』のやり方が分かりません（${topic}の△△まで試しました）」`,
      },
    ];
  }

  return [
    {
      label: '書き方・使い方を聞く',
      text: `「『${topic}』の書き方・使い方が分かりません」`,
    },
    {
      label: '自分の疑問を当てはめる',
      text: `${chapterLabel}の「${topic}」を読んだのですが、『（分からない箇所）』の意味が分かりません。`,
    },
    {
      label: '穴埋めテンプレート',
      text: `「『〇〇』を実装したいのですが、△△の部分の考え方が分かりません」`,
    },
  ];
}

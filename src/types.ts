export interface TextbookEntry {
  id: string;
  type: 'chapter' | 'appendix';
  chapter: string;
  section: string;
  location: string;
  keywords: string[];
  summary: string;
  subheadings?: string[];
  isMetaSection?: boolean;
}

/** 付録P（よくあるエラーと対処法）の1項目。AIモードで原因と対処の根拠にする */
export interface ErrorNote {
  id: string;
  sectionId: string;
  title: string;
  message?: string;
  points: string[];
  fixes: string[];
  /** コードに出てくる名前。検索だけに使う */
  terms: string;
}

/** content/faq.md の1件。よくある質問への説明 */
export interface FaqItem {
  title: string;
  sectionId: string;
  phrases: string[];
  answer: string;
}

export interface SearchResult {
  entry: TextbookEntry;
  score: number;
}

export type AppMode = 'light' | 'ai';

export type WebGPUState = 'checking' | 'supported' | 'unsupported';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ModelProgress {
  status: ModelStatus;
  percent: number;
  text: string;
  error?: string;
}

export interface QuestionTemplate {
  label: string;
  text: string;
}

/** 検索で選んだ、質問への案内。説明は教科書の資料の原文 */
export interface Guide {
  kind: 'faq' | 'note' | 'section' | 'refusal';
  title?: string;
  explanation: string;
  matchedId?: string;
  /** 詳しい説明とコード例があるページ */
  sourceUrl?: string;
  /** 教科書で答えられない質問に添える、決まった質問文 */
  question?: string;
}

export interface GuideResult {
  /** 自信を持って出せる説明。なければ choices から選んでもらう */
  guide: Guide | null;
  choices: Guide[];
  /** 候補がどれも違うときの、検索による説明 */
  fallback: Guide | null;
}

export interface ChatTurn {
  id: string;
  query: string;
  timestamp: number;
  mode: AppMode;
  results: SearchResult[];
  /** 表示する説明。候補から選ぶのを待っている間は空 */
  guide?: Guide;
  /** 近い質問の候補。guide があるときは「ほかの近い質問」 */
  choices: Guide[];
  /** 候補や一覧から学生が選んだ説明（自動で選んだものではない） */
  isPicked?: boolean;
  /** 学生が候補を選ぶのを待っている */
  isChoosing?: boolean;
  /** 「どれも違う」を選んだときに使う、検索による説明 */
  fallback?: Guide;
  aiQuestion?: string;
  aiError?: string;
  isGenerating?: boolean;
  templates: QuestionTemplate[];
}

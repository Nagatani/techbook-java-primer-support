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

export interface ChatTurn {
  id: string;
  query: string;
  timestamp: number;
  mode: AppMode;
  results: SearchResult[];
  guide?: Guide;
  aiQuestion?: string;
  aiError?: string;
  isGenerating?: boolean;
  templates: QuestionTemplate[];
}

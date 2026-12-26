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

export interface AIAdvice {
  matchedId: string;
  chapterSection: string;
  explanation?: string;
  taQuestion: string;
  rawText?: string;
}

export interface ChatTurn {
  id: string;
  query: string;
  timestamp: number;
  mode: AppMode;
  results: SearchResult[];
  aiAdvice?: AIAdvice;
  aiError?: string;
  isGenerating?: boolean;
  templates: QuestionTemplate[];
}

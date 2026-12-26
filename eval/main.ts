// アプリと同じ検索とAIの処理を、scripts/eval-llm.mjs から呼べるようにする（開発用）
import { TextbookSearchEngine } from '../src/lib/search';
import faqMarkdown from '../content/faq.md?raw';
import { FaqIndex, parseFaq } from '../src/lib/faq';
import { buildGuide } from '../src/lib/guide';
import { ErrorNoteIndex } from '../src/lib/notes';
import { generateTAQuestion, initWebLLM } from '../src/lib/webllm';
import type { ErrorNote, TextbookEntry } from '../src/types';

let engine: TextbookSearchEngine | null = null;
let noteIndex: ErrorNoteIndex | null = null;

const api = {
  async init(modelId: string) {
    const entries = (await (await fetch('/data/textbook.json')).json()) as TextbookEntry[];
    engine = new TextbookSearchEngine(entries);
    const notes = (await (await fetch('/data/error-notes.json')).json()) as ErrorNote[];
    noteIndex = new ErrorNoteIndex(notes);
    await initWebLLM((p) => console.log(`[model] ${p.percent}% ${p.text}`), modelId);
  },
  async ask(query: string) {
    if (!engine) throw new Error('init を先に呼ぶ');
    const result = buildGuide(query, engine, noteIndex, new FaqIndex(parseFaq(faqMarkdown)));
    // 候補から選んでもらうときは、先頭を選んだものとして質問文を作る
    const picked = result.guide ?? result.choices[0] ?? null;
    if (!picked || picked.kind === 'refusal') return { ...result, question: picked?.question ?? '', ms: 0 };
    const started = performance.now();
    const question = await generateTAQuestion(query, picked);
    return { ...result, question, ms: Math.round(performance.now() - started) };
  },
};

declare global {
  interface Window {
    evalApi: typeof api;
  }
}
window.evalApi = api;

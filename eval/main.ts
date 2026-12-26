// アプリと同じ検索とAIの処理を、scripts/eval-llm.mjs から呼べるようにする（開発用）
import { TextbookSearchEngine } from '../src/lib/search';
import { generateTAQuestion, initWebLLM } from '../src/lib/webllm';
import type { TextbookEntry } from '../src/types';

let engine: TextbookSearchEngine | null = null;

const api = {
  async init(modelId: string) {
    const entries = (await (await fetch('/data/textbook.json')).json()) as TextbookEntry[];
    engine = new TextbookSearchEngine(entries);
    await initWebLLM((p) => console.log(`[model] ${p.percent}% ${p.text}`), modelId);
  },
  async ask(query: string) {
    if (!engine) throw new Error('init を先に呼ぶ');
    const candidates = engine.search(query, 5).map((r) => r.entry);
    const started = performance.now();
    const advice = await generateTAQuestion(query, candidates);
    return {
      candidateIds: candidates.map((c) => c.id),
      advice,
      ms: Math.round(performance.now() - started),
    };
  },
};

declare global {
  interface Window {
    evalApi: typeof api;
  }
}
window.evalApi = api;

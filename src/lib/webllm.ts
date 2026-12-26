import { extractCoreTerms } from './search';
import type { Guide, ModelProgress, WebGPUState } from '../types';

export interface ModelOption {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: 'Qwen3.5-2B-q4f16_1-MLC',
    label: '高精度: Qwen3.5-2B（推奨・初回約1.3GB）',
    shortLabel: 'Qwen3.5-2B',
    description: '日本語の解説精度・指示追従性が高いモデル（必要VRAM 約2.2GB）',
  },
  {
    id: 'Qwen3.5-0.8B-q4f16_1-MLC',
    label: '軽量: Qwen3.5-0.8B（低スペックPC向け・初回約1GB）',
    shortLabel: 'Qwen3.5-0.8B',
    description: 'メモリ少なめ・ノートPC向け（必要VRAM 約1.6GB）',
  },
];

export const DEFAULT_MODEL_ID = AVAILABLE_MODELS[0].id;

type EngineInstance = {
  chat: {
    completions: {
      create: (params: {
        messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        temperature?: number;
        max_tokens?: number;
        extra_body?: { enable_thinking?: boolean };
        seed?: number;
        stop?: string[];
        response_format?: { type: 'grammar'; grammar: string };
      }) => Promise<{ choices: Array<{ message?: { content?: string | null } }> }>;
    };
  };
  unload: () => Promise<void>;
};

let cachedEngine: EngineInstance | null = null;
let loadedModelId: string | null = null;

export async function detectWebGPU(): Promise<WebGPUState> {
  if (typeof navigator === 'undefined') return 'unsupported';
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown | null> };
  };
  if (!nav.gpu) return 'unsupported';

  try {
    const adapter = await nav.gpu.requestAdapter();
    return adapter ? 'supported' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export async function initWebLLM(
  onProgress: (progress: ModelProgress) => void,
  modelId = DEFAULT_MODEL_ID
): Promise<void> {
  if (cachedEngine && loadedModelId === modelId) {
    onProgress({
      status: 'ready',
      percent: 100,
      text: 'AIサポートの準備ができました',
    });
    return;
  }

  onProgress({
    status: 'loading',
    percent: 1,
    text: 'WebLLMランタイムを読み込んでいます...',
  });

  try {
    const webllm = await import('@mlc-ai/web-llm');

    if (cachedEngine) {
      await cachedEngine.unload().catch(() => {});
      cachedEngine = null;
      loadedModelId = null;
    }

    const engine = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback: (report) => {
        const rawProgress = typeof report.progress === 'number' ? report.progress : 0;
        const percent = Math.max(0, Math.min(100, Math.round(rawProgress * 100)));
        onProgress({
          status: 'loading',
          percent,
          text: report.text || 'モデルを読み込んでいます...',
        });
      },
    });

    cachedEngine = engine as unknown as EngineInstance;
    loadedModelId = modelId;

    onProgress({
      status: 'ready',
      percent: 100,
      text: 'AIサポートの準備ができました（ローカル推論）',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'モデルの読み込みに失敗しました。';
    onProgress({
      status: 'error',
      percent: 0,
      text: 'モデルの読み込みに失敗しました',
      error: message,
    });
    throw err;
  }
}

export function getLoadedModelId(): string | null {
  return loadedModelId;
}

export function isWebLLMReady(): boolean {
  return cachedEngine !== null;
}

const SYSTEM_PROMPT = `あなたは大学の「Javaプログラミング入門」の学習サポート係です。学生のつまずきと、関係する教科書の説明を読み、学生がTAに聞くときの質問を1文で書きます。

- 学生のつまずきに出てきた言葉を使い、何が分からないのかを具体的に書く
- 説明は質問を具体的にするためだけに使う。答えやコードは書かない`;

const EXAMPLES: Array<{ user: string; assistant: string }> = [
  {
    user: `学生のつまずき: NullPointerExceptionが出た
教科書の説明: nullの変数に対してメソッドを呼ぶと発生します。どの参照がnullだったかがメッセージに表示されます。`,
    assistant: '質問例: 「NullPointerExceptionのメッセージに出た変数が、なぜnullのままなのかが分かりません」',
  },
  {
    user: `学生のつまずき: 拡張forと通常のforの使い分けが分かりません
教科書の説明: 要素を順に取り出すだけなら拡張for文、番号を使う処理なら通常のfor文を使います。`,
    assistant: '質問例: 「拡張for文では書けず、通常のfor文が必要になるのはどんなときかが分かりません」',
  },
];

const EXPLANATION_CHARS = 300;

// 書き出しを固定し、コードの記号（波括弧・セミコロンなど）を出せなくする。
// 日本語の文字は除外の指定が効かないので、終わりの」は生成側の stop で止める
const QUESTION_GRAMMAR = 'root ::= "質問例: 「" [^\\n`{};]{6,80}';

const CODE_LEAK_RE =
  /(?:```|public\s+class|private\s+\w+|System\.out\.|new\s+[A-Z]\w*\s*\(|(?:for|while|if)\s*\([^)]*\)\s*\{|try\s*\{|\breturn\s+[^;]+;)/i;

function sanitizeOutput(text: string): string {
  // Remove any thinking blocks or accidental fenced code blocks
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```[\s\S]*?```/g, '')
    .trim();
}

function buildQueryAnchoredQuestion(query: string, topic: string): string {
  const trimmed = query
    .trim()
    .replace(/[。？?！!]+$/g, '')
    .replace(/(?:について)?(?:おしえて|教えて)(?:ください)?$/g, '')
    .replace(/(?:が)?(?:分かりません|わかりません)$/g, '')
    .replace(/を$/, '')
    .trim();

  if (trimmed.length >= 4 && trimmed.length <= 42) {
    return `「『${trimmed}』が分かりません」`;
  }

  return `「『${topic || query.trim().slice(0, 40)}』の書き方・考え方が分かりません」`;
}

function normalizeTaQuestion(rawQuestion: string, query: string, topic: string): string {
  let q = rawQuestion.replace(/[「」]/g, '').replace(/[。\s]+$/, '').trim();
  if (/(?:理由|原因|方法|違い|対処法|使い分け|書き方|使い方|しくみ|仕組み|意味|直し方|か)$/.test(q)) {
    q = `${q}が分かりません`;
  } else if (!/(?:ません|ない|ですか|ますか|たいです|ください)$/.test(q)) {
    // 途中で切れた文や、質問になっていない文は使わない
    return buildQueryAnchoredQuestion(query, topic);
  }

  // Fix doubled endings like 「『〜が分かりません』が分かりません」
  q = q
    .replace(/(?:が)?(?:分かりません|わかりません)(』|」)/g, '$1')
    .replace(/(?:が分かりません|がわかりません){2,}/g, 'が分かりません')
    .trim();

  // Ensure wrapping quotes for consistent display
  if (!q.startsWith('「')) q = `「${q}`;
  if (!q.endsWith('」')) q = `${q}」`;

  // Guardrail 1: reject accidental code
  if (CODE_LEAK_RE.test(q) || q.includes('`')) {
    return buildQueryAnchoredQuestion(query, topic);
  }

  // Guardrail 2: ensure the TA question actually reflects the student's topic
  const coreTerms = extractCoreTerms(query);
  if (coreTerms.length > 0) {
    const qLower = q.normalize('NFKC').toLowerCase();
    const hasOverlap = coreTerms.some((term) => qLower.includes(term));
    if (!hasOverlap) {
      return buildQueryAnchoredQuestion(query, topic);
    }
  }

  // Enforce brevity
  if (q.length > 110) {
    q = `${q.slice(0, 106)}…」`;
  }

  return q;
}

/** 案内の説明を踏まえて、TA・講師への質問文を作る */
export async function generateTAQuestion(query: string, guide: Guide): Promise<string> {
  if (!cachedEngine) {
    throw new Error('AIモデルがまだ読み込まれていません。');
  }

  const response = await cachedEngine.chat.completions.create({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      ...EXAMPLES.flatMap((e) => [
        { role: 'user' as const, content: e.user },
        { role: 'assistant' as const, content: e.assistant },
      ]),
      {
        role: 'user',
        content: `学生のつまずき: ${query}\n教科書の説明: ${guide.explanation.slice(0, EXPLANATION_CHARS)}`,
      },
    ],
    temperature: 0,
    seed: 0,
    max_tokens: 80,
    stop: ['」'],
    extra_body: { enable_thinking: false },
    response_format: { type: 'grammar', grammar: QUESTION_GRAMMAR },
  });

  const raw = sanitizeOutput(response.choices[0]?.message?.content ?? '');
  const question = raw.match(/質問例\s*[:：]\s*「?([^」\n]+)/)?.[1] ?? '';
  return normalizeTaQuestion(question, query, guide.title ?? '');
}

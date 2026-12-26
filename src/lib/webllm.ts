import type { AIAdvice, ModelProgress, TextbookEntry, WebGPUState } from '../types';

export const DEFAULT_MODEL_ID = 'Qwen3.5-0.8B-q4f16_1-MLC';

type EngineInstance = {
  chat: {
    completions: {
      create: (params: {
        messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        temperature?: number;
        max_tokens?: number;
        extra_body?: { enable_thinking?: boolean };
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

export function isWebLLMReady(): boolean {
  return cachedEngine !== null;
}

const SYSTEM_PROMPT = `あなたは大学の「Javaプログラミング入門」講義の学習案内アシスタントです。
【厳守ルール】
1. 課題の答え・解決手順・完成コード・サンプルコードを一切書かないでください。バッククォートを使ったコードブロックも禁止です。
2. 必ず提供された「教科書の候補（最大3件）」の中から最も関連する1件だけを選びます。
3. 出力は次の2行のみにしてください。余計な挨拶や解説は書かないでください。
1行目: ID: <候補のID>
2行目: 質問例: 「『<学生がTA・講師に聞くべき具体的な疑問を1フレーズ>』が分かりません」

【出力例1】
学生の質問: ループが止まらなくなった
候補:
- [ch02-05] 第2章 Java基本文法 / 2.5 制御構造（if文・switch式・for文・while文）
出力:
ID: ch02-05
質問例: 「『while文やfor文でループが終了する条件の書き方』が分かりません」

【出力例2】
学生の質問: 文字列を==で比べたらfalseになった
候補:
- [ch02-08] 第2章 Java基本文法 / 2.8 文字列処理（equalsでの比較、Stringメソッド）
出力:
ID: ch02-08
質問例: 「『Javaで文字列同士をequalsで比較する理由と書き方』が分かりません」

【出力例3】
学生の質問: 親クラスのメソッドを子クラスで書き換えたい
候補:
- [ch05-03] 第5章 継承とポリモーフィズム / 5.3 メソッドのオーバーライド
出力:
ID: ch05-03
質問例: 「『子クラスで親クラスのメソッドをオーバーライドする手順』が分かりません」`;

function sanitizeOutput(text: string): string {
  // Remove any thinking blocks or accidental fenced code blocks
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```[\s\S]*?```/g, '')
    .trim();
}

function parseAdvice(raw: string, candidates: TextbookEntry[]): AIAdvice {
  const cleaned = sanitizeOutput(raw);
  const fallback = candidates[0];

  const idMatch = cleaned.match(/ID\s*[:：]\s*([a-z0-9-]+)/i);
  const matched =
    (idMatch && candidates.find((c) => c.id.toLowerCase() === idMatch[1].toLowerCase())) ||
    fallback;

  const qMatch = cleaned.match(/質問例\s*[:：]\s*(.+)/);
  let taQuestion = qMatch ? qMatch[1].trim() : '';

  if (!taQuestion) {
    // Try extracting quoted sentence from raw text
    const quoted = cleaned.match(/「[^」]{6,90}」/);
    if (quoted) {
      taQuestion = quoted[0];
    } else {
      const cleanSec = matched.section.replace(/^(?:\d+|[A-Z])\.\d+\s+/, '').trim();
      taQuestion = `「『${cleanSec}』の書き方・考え方が分かりません」`;
    }
  }

  // Ensure wrapping quotes for consistent display
  if (!taQuestion.startsWith('「')) {
    taQuestion = `「${taQuestion}`;
  }
  if (!taQuestion.endsWith('」')) {
    taQuestion = `${taQuestion}」`;
  }

  // Enforce brevity (no code dumps)
  if (taQuestion.length > 100) {
    taQuestion = `${taQuestion.slice(0, 96)}…」`;
  }

  return {
    matchedId: matched.id,
    chapterSection: `${matched.chapter} ${matched.section}`,
    taQuestion,
    rawText: cleaned,
  };
}

export async function generateTAQuestion(
  query: string,
  candidates: TextbookEntry[]
): Promise<AIAdvice> {
  if (!cachedEngine) {
    throw new Error('AIモデルがまだ読み込まれていません。');
  }
  if (candidates.length === 0) {
    throw new Error('該当する教科書の候補が見つかりませんでした。');
  }

  const candidatesText = candidates
    .map(
      (c) =>
        `- [${c.id}] ${c.chapter} / ${c.section}\n  要約: ${c.summary.slice(0, 120)}`
    )
    .join('\n');

  const userPrompt = `学生の質問: ${query}

教科書の候補:
${candidatesText}

最も関連する1件のIDと、TA・講師への短い質問例（1文）だけを出力してください。コードや答えは絶対に書かないでください。`;

  const response = await cachedEngine.chat.completions.create({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.2,
    max_tokens: 120,
    extra_body: { enable_thinking: false },
  });

  const content = response.choices[0]?.message?.content ?? '';
  return parseAdvice(content, candidates);
}

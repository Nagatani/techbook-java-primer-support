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
1. 課題の答え・解決手順・完成コード・サンプルコードを一切書かないでください。バッククォートやコード片も禁止です。
2. 必ず提供された「教科書の候補（最大5件）」の中から、学生の疑問に最も合う1件のIDだけを選びます。
3. 出力は次の2行のみにしてください。余計な挨拶や解説は書かないでください。
1行目: ID: <候補のID>
2行目: 質問例: 「『<学生がTA・講師に聞くべき具体的な疑問を1フレーズ>』が分かりません」

【出力例1：制御構造・症状】
学生の質問: ループが止まらなくなった
出力:
ID: ch02-05
質問例: 「『while文やfor文でループが終了する条件の書き方』が分かりません」

【出力例2：比較・期待と違う結果】
学生の質問: 文字列を==で比べたらfalseになった
出力:
ID: ch02-08
質問例: 「『Javaで文字列同士をequalsで比較する理由と書き方』が分かりません」

【出力例3：エラー・例外】
学生の質問: NullPointerExceptionが出た
出力:
ID: ch04-07
質問例: 「『NullPointerExceptionが出る原因と確認すべき箇所』が分かりません」

【出力例4：概念の違い】
学生の質問: 抽象クラスとインターフェイスの違いが分からない
出力:
ID: ch07-04
質問例: 「『抽象クラスとインターフェイスを使い分ける基準』が分かりません」

【出力例5：実装の糸口】
学生の質問: ファイルを1行ずつ読み込みたい
出力:
ID: ch14-02
質問例: 「『テキストファイルを1行ずつ読み込むときの基本的な流れ』が分かりません」`;

const CODE_LEAK_RE =
  /(?:```|public\s+class|private\s+\w+|System\.out\.|new\s+[A-Z]\w*\s*\(|(?:for|while|if)\s*\([^)]*\)\s*\{|try\s*\{|\breturn\s+[^;]+;)/i;

function sanitizeOutput(text: string): string {
  // Remove any thinking blocks or accidental fenced code blocks
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```[\s\S]*?```/g, '')
    .trim();
}

function buildFallbackQuestion(entry: TextbookEntry): string {
  const cleanSec = entry.section.replace(/^(?:\d+|[A-Z])\.\d+\s+/, '').trim();
  return `「『${cleanSec}』の書き方・考え方が分かりません」`;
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
    taQuestion = quoted ? quoted[0] : buildFallbackQuestion(matched);
  }

  // Guardrail: reject accidental code or direct answers
  if (CODE_LEAK_RE.test(taQuestion) || taQuestion.includes('`')) {
    taQuestion = buildFallbackQuestion(matched);
  }

  // Ensure wrapping quotes for consistent display
  if (!taQuestion.startsWith('「')) {
    taQuestion = `「${taQuestion}`;
  }
  if (!taQuestion.endsWith('」')) {
    taQuestion = `${taQuestion}」`;
  }

  // Enforce brevity (no long answer dumps)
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
    .slice(0, 5)
    .map((c) => {
      const subs = (c.subheadings ?? []).slice(0, 6).join(' / ');
      const kws = c.keywords.slice(0, 8).join(', ');
      return [
        `- [${c.id}] ${c.chapter} / ${c.section}`,
        subs ? `  小見出し: ${subs}` : '',
        kws ? `  キーワード: ${kws}` : '',
        `  抜粋: ${c.summary.slice(0, 140)}`,
      ]
        .filter(Boolean)
        .join('\n');
    })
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
    temperature: 0.15,
    max_tokens: 120,
    extra_body: { enable_thinking: false },
  });

  const content = response.choices[0]?.message?.content ?? '';
  return parseAdvice(content, candidates);
}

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

const SYSTEM_PROMPT = `あなたは大学の「Javaプログラミング入門」講義の学習サポートアシスタントです。
【役割とルール】
1. 基礎的な概念・用語の違い・考えるヒントには、簡潔で分かりやすい日本語（2〜3文）で答えてください。
2. 課題の完成コード・そのまま貼り付けられる解答プログラム・複数行のコードブロックは書かないでください（単語レベルの短い用語・型名・メソッド名は文中で使って構いません）。
3. 必ず提供された「教科書の候補（最大5件）」から最も関連する1件のIDを選び、次の3行フォーマットだけを出力してください。

ID: <候補のID>
要点: <質問への基礎的な回答・考え方のヒントを2〜3文で簡潔に>
質問例: 「『<さらに分からないときにTA・講師へ聞く具体的な疑問>』が分かりません」

【出力例1：用語の使い分け】
学生の質問: Integerとintの使い分けについて教えてください
出力:
ID: ch09-03
要点: intは数値そのものを扱う基本データ型で、通常の計算やループのカウンターに向いています。Integerはintをオブジェクトとして扱うラッパークラスで、ListやMapなどのコレクションやnullを表したいときに使います。
質問例: 「『オートボクシングが起きる場面とnullを扱うときの注意点』が分かりません」

【出力例2：制御構造・症状】
学生の質問: ループが止まらなくなった
出力:
ID: ch02-05
要点: 無限ループは、繰り返しを続ける条件がいつまでもfalseにならないときに起きます。条件で使う変数がループの中で正しく更新されているか、比較演算子の向きが逆になっていないかを確認してみてください。
質問例: 「『while文やfor文の終了条件が満たされない原因』が分かりません」

【出力例3：比較・期待と違う結果】
学生の質問: 文字列を==で比べたらfalseになった
出力:
ID: ch02-08
要点: Javaでは、==は「同じオブジェクトを指しているか（参照）」を比べ、文字の中身が同じかはequalsメソッドで比べます。同じ文字に見えても別のオブジェクトとして作られていると、==はfalseになることがあります。
質問例: 「『==とequalsの使い分けと、equalsで比較する書き方』が分かりません」

【出力例4：エラー・例外】
学生の質問: NullPointerExceptionが出た
出力:
ID: ch04-07
要点: NullPointerExceptionは、null（何も参照していない状態）の変数に対してメソッドを呼んだり、フィールドへアクセスしたときに起きます。エラーメッセージに出ている行番号の変数に、値が正しく代入されているか確認してみましょう。
質問例: 「『NullPointerExceptionが出ている行で、どの変数がnullになっているかの調べ方』が分かりません」`;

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

  const expMatch = cleaned.match(/要点\s*[:：]\s*([\s\S]*?)(?=\n\s*質問例\s*[:：]|$)/);
  let explanation = expMatch ? expMatch[1].trim() : '';
  if (explanation) {
    // Strip any accidental inline code blocks or excessive length
    explanation = explanation.replace(/\n+/g, ' ').trim();
    if (CODE_LEAK_RE.test(explanation)) {
      explanation = '';
    } else if (explanation.length > 260) {
      explanation = `${explanation.slice(0, 256)}…`;
    }
  }

  const qMatch = cleaned.match(/質問例\s*[:：]\s*(.+)/);
  let taQuestion = qMatch ? qMatch[1].trim() : '';

  if (!taQuestion) {
    const quoted = cleaned.match(/「[^」]{6,90}」/);
    taQuestion = quoted ? quoted[0] : buildFallbackQuestion(matched);
  }

  // Guardrail: reject accidental code or direct answers in TA question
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

  // Enforce brevity
  if (taQuestion.length > 110) {
    taQuestion = `${taQuestion.slice(0, 106)}…」`;
  }

  return {
    matchedId: matched.id,
    chapterSection: `${matched.chapter} ${matched.section}`,
    explanation: explanation || undefined,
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

上の候補から最も関連する1件のIDを選び、基礎的な考え方のヒント（要点・2〜3文）と、さらに分からないときにTA・講師へ聞く質問例（1文）を出力してください。課題の完成コードやコードブロックは書かないでください。`;

  const response = await cachedEngine.chat.completions.create({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.25,
    max_tokens: 260,
    extra_body: { enable_thinking: false },
  });

  const content = response.choices[0]?.message?.content ?? '';
  return parseAdvice(content, candidates);
}

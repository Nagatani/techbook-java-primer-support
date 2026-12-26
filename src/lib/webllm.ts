import { extractCoreTerms } from './search';
import type { AIAdvice, ModelProgress, TextbookEntry, WebGPUState } from '../types';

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

const SYSTEM_PROMPT = `あなたは大学の「Javaプログラミング入門」講義の学習サポートアシスタントです。
【役割とルール】
1. 基礎的な概念・用語の違い・考えるヒントには、簡潔で正確な日本語（2〜3文）で答えてください。
2. 抜粋に別の話題が書かれていても、それに引きずられず「学生の質問そのもの」に答えてください。不確かな内容は推測で言い切らず「教科書で確認しましょう」と伝えてください。
3. 課題の完成コード・そのまま貼り付けられる解答プログラム・複数行のコードブロックは書かないでください（単語レベルの型名やメソッド名は文中で使って構いません）。
4. 出力は次の3行フォーマットだけにしてください。

ID: <最も関連する候補のID>
要点: <学生の質問への基礎的な回答・考え方のヒント（2〜3文）>
質問例: 「『<元の質問の用語を含めた具体的な疑問>』が分かりません」

【出力例1：使い分け】
学生の質問: Integerとintの使い分けについて教えてください
出力:
ID: ch09-04
要点: intは数値そのものを扱う基本データ型で、通常の計算やカウンターに向いています。Integerはintをオブジェクトとして扱うラッパークラスで、ListやMapなどのコレクションやnullを扱うときに使います。
質問例: 「『Integerとintの使い分けとオートボクシングの注意点』が分かりません」

【出力例2：ループの使い分け】
学生の質問: 拡張forと通常のforの使い分けが分かりません
出力:
ID: ch02-07
要点: 拡張for文は配列やコレクションの要素を先頭から順に取り出すだけでよいときに簡潔に書けます。添字（インデックス）を使いたいときや、要素を逆順・飛び飛びで処理したいときは通常のfor文を使います。
質問例: 「『拡張for文と通常のfor文をどう使い分ければよいか』が分かりません」

【出力例3：制御構造・症状】
学生の質問: ループが止まらなくなった
出力:
ID: ch02-06
要点: 無限ループは、繰り返しを続ける条件がいつまでもfalseにならないときに起きます。条件で使う変数がループの中で正しく更新されているか、比較演算子の向きが逆になっていないかを確認してみてください。
質問例: 「『while文やfor文の終了条件が満たされない原因』が分かりません」

【出力例4：エラー・例外】
学生の質問: NullPointerExceptionが出た
出力:
ID: ch04-08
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

function buildQueryAnchoredQuestion(query: string, entry: TextbookEntry): string {
  const trimmed = query
    .trim()
    .replace(/[。？?！!]+$/g, '')
    .replace(/(?:について)?(?:おしえて|教えて)(?:ください)?$/g, '')
    .replace(/(?:が)?(?:分かりません|わかりません)$/g, '')
    .trim();

  if (trimmed.length >= 4 && trimmed.length <= 42) {
    return `「『${trimmed}』が分かりません」`;
  }

  const cleanSec = entry.section.replace(/^(?:\d+|[A-Z])\.\d+\s+/, '').trim();
  return `「『${cleanSec}』の書き方・考え方が分かりません」`;
}

function normalizeTaQuestion(rawQuestion: string, query: string, entry: TextbookEntry): string {
  let q = rawQuestion.trim();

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
    return buildQueryAnchoredQuestion(query, entry);
  }

  // Guardrail 2: ensure the TA question actually reflects the student's topic
  const coreTerms = extractCoreTerms(query);
  if (coreTerms.length > 0) {
    const qLower = q.normalize('NFKC').toLowerCase();
    const hasOverlap = coreTerms.some((term) => qLower.includes(term));
    if (!hasOverlap) {
      return buildQueryAnchoredQuestion(query, entry);
    }
  }

  // Enforce brevity
  if (q.length > 110) {
    q = `${q.slice(0, 106)}…」`;
  }

  return q;
}

function parseAdvice(raw: string, candidates: TextbookEntry[], query: string): AIAdvice {
  const cleaned = sanitizeOutput(raw);
  const fallback = candidates[0];

  const idMatch = cleaned.match(/ID\s*[:：]\s*([a-z0-9-]+)/i);
  const matched =
    (idMatch && candidates.find((c) => c.id.toLowerCase() === idMatch[1].toLowerCase())) ||
    fallback;

  const expMatch = cleaned.match(/要点\s*[:：]\s*([\s\S]*?)(?=\n\s*質問例\s*[:：]|$)/);
  let explanation = expMatch ? expMatch[1].trim() : '';
  if (explanation) {
    explanation = explanation.replace(/\n+/g, ' ').trim();
    if (CODE_LEAK_RE.test(explanation)) {
      explanation = '';
    } else if (explanation.length > 280) {
      explanation = `${explanation.slice(0, 276)}…`;
    }
  }

  const qMatch = cleaned.match(/質問例\s*[:：]\s*(.+)/);
  let taQuestion = qMatch ? qMatch[1].trim() : '';

  if (!taQuestion) {
    const quoted = cleaned.match(/「[^」]{6,90}」/);
    taQuestion = quoted ? quoted[0] : buildQueryAnchoredQuestion(query, matched);
  }

  taQuestion = normalizeTaQuestion(taQuestion, query, matched);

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
        `  抜粋: ${c.summary.slice(0, 120)}`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const userPrompt = `学生の質問: ${query}

教科書の候補:
${candidatesText}

上の候補から最も関連する1件のIDを選び、学生の質問そのものに対する基礎的な要点（2〜3文）と、元の質問の用語を含めたTA・講師への質問例（1文）を出力してください。課題の完成コードやコードブロックは書かないでください。`;

  const response = await cachedEngine.chat.completions.create({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.2,
    max_tokens: 280,
    extra_body: { enable_thinking: false },
  });

  const content = response.choices[0]?.message?.content ?? '';
  return parseAdvice(content, candidates, query);
}

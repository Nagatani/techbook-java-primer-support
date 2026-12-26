import { useEffect, useMemo, useRef, useState } from 'react';
import { CopyButton } from './components/CopyButton';
import { FaqList, type FaqChapter } from './components/FaqList';
import { Header } from './components/Header';
import { ResultCard } from './components/ResultCard';
import faqMarkdown from '../content/faq.md?raw';
import { FaqIndex, parseFaq } from './lib/faq';
import { buildGuide, faqGuide } from './lib/guide';
import { ErrorNoteIndex } from './lib/notes';
import { TextbookSearchEngine } from './lib/search';
import { buildQuestionTemplates } from './lib/templates';
import type {
  ChatTurn,
  ErrorNote,
  FaqItem,
  Guide,
  TextbookEntry,
} from './types';
import styles from './App.module.css';

const FAQ = parseFaq(faqMarkdown);
const FAQ_INDEX = new FaqIndex(FAQ);

/** よくある質問を、案内する節の章でまとめる（content/faq.md の順のまま） */
function groupFaqByChapter(engine: TextbookSearchEngine): FaqChapter[] {
  const groups = new Map<string, FaqItem[]>();
  for (const item of FAQ) {
    const chapter = engine.getById(item.sectionId)?.chapter;
    if (!chapter) continue;
    groups.set(chapter, [...(groups.get(chapter) ?? []), item]);
  }
  return [...groups].map(([chapter, items]) => ({ chapter, items }));
}

const SAMPLE_QUESTIONS = [
  'ループが止まらなくなった',
  '配列の要素を全部表示したい',
  '文字列を==で比較したら結果がおかしい',
  'NullPointerExceptionが出た',
  '継承とオーバーライドの違いが分からない',
  'ファイルを1行ずつ読み込みたい',
];

function formatLocationDisplay(entry: TextbookEntry): string {
  return `${entry.chapter}（${entry.section}）`;
}

export function App() {
  const [engine, setEngine] = useState<TextbookSearchEngine | null>(null);
  const [noteIndex, setNoteIndex] = useState<ErrorNoteIndex | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');

  const faqChapters = useMemo(() => (engine ? groupFaqByChapter(engine) : []), [engine]);
  const faqListRef = useRef<HTMLDetailsElement | null>(null);
  const latestTurnRef = useRef<HTMLDivElement | null>(null);
  const prevTurnCountRef = useRef<number>(0);

  useEffect(() => {
    let active = true;

    const dataUrl = `${import.meta.env.BASE_URL}data/textbook.json`;
    fetch(dataUrl)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: textbook.json の読み込みに失敗しました`);
        }
        return res.json() as Promise<TextbookEntry[]>;
      })
      .then((entries) => {
        if (!active) return;
        setEngine(new TextbookSearchEngine(entries));
      })
      .catch((err) => {
        if (!active) return;
        setDataError(err instanceof Error ? err.message : '教科書データの読み込みに失敗しました');
      });

    // 対処メモが読めなくても、節の検索だけで動く
    fetch(`${import.meta.env.BASE_URL}data/error-notes.json`)
      .then((res) => (res.ok ? (res.json() as Promise<ErrorNote[]>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((notes) => {
        if (active) setNoteIndex(new ErrorNoteIndex(notes));
      })
      .catch((err) => console.warn('対処メモを読み込めませんでした', err));

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (turns.length > prevTurnCountRef.current) {
      latestTurnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    prevTurnCountRef.current = turns.length;
  }, [turns.length]);

  /** 説明を表示する。説明に使った節を検索結果の先頭に出す（上位3件になければ加える） */
  const withGuide = (turn: ChatTurn, guide: Guide | undefined, isPicked = false): ChatTurn => {
    if (!engine) return turn;
    const found = engine.search(turn.query, 3);
    const matchedEntry = guide?.matchedId ? engine.getById(guide.matchedId) : undefined;
    const results = matchedEntry
      ? [
          found.find((r) => r.entry.id === matchedEntry.id) ?? { entry: matchedEntry, score: 0 },
          ...found.filter((r) => r.entry.id !== matchedEntry.id),
        ].slice(0, 3)
      : found;
    return {
      ...turn,
      results,
      guide,
      isPicked,
      isChoosing: false,
      templates: buildQuestionTemplates(turn.query, results[0]?.entry),
    };
  };

  const newTurn = (query: string): ChatTurn => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    query,
    timestamp: Date.now(),
    results: [],
    choices: [],
    templates: [],
  });

  const submitQuery = (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query || !engine) return;

    setInput('');
    const { guide, choices, fallback } = buildGuide(query, engine, noteIndex, FAQ_INDEX);
    const turn: ChatTurn = { ...newTurn(query), choices, fallback: fallback ?? undefined };
    const isChoosing = guide === null && choices.length > 0;
    const shown = isChoosing ? { ...turn, isChoosing } : withGuide(turn, guide ?? undefined);
    setTurns((prev) => [...prev, shown]);
  };

  const handleSelectFaq = (item: FaqItem) => {
    const shown = withGuide(newTurn(item.title), faqGuide(item), true);
    setTurns((prev) => [...prev, shown]);
  };

  const openFaqList = () => {
    const list = faqListRef.current;
    if (!list) return;
    list.open = true;
    list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    list.querySelector('summary')?.focus({ preventScroll: true });
  };

  const handleChoose = (turn: ChatTurn, guide: Guide | undefined) => {
    // 「どれも違う」のあとの説明は、検索が自動で選んだもの
    const shown = withGuide(turn, guide, guide !== turn.fallback);
    setTurns((prev) => prev.map((t) => (t.id === turn.id ? shown : t)));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuery(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submitQuery(input);
    }
  };

  return (
    <div className={styles.app}>
      <Header indexCount={engine?.count ?? 0} />

      <main className={styles.main}>
        <section className={styles.intro}>
          <h2 className={styles.introTitle}>教科書のどこを読めばよいか＆TAへの聞き方を探す</h2>
          <p className={styles.introText}>
            つまずいている内容を入力すると、教科書の中から関連度の高い節（上位3件）を案内し、
            TAや講師にそのまま聞ける質問文の例を表示します。
          </p>
          <div className={styles.policyBox}>
            <strong>このツールの役割：</strong>
            課題の完成コードや直接の解答は表示しません。「教科書の該当箇所」と「手がかりになる説明」、「TA・講師への質問文」を案内します。
          </div>

          <div className={styles.sampleSection}>
            <span className={styles.sampleLabel}>質問の例（クリックして試せます）</span>
            <div className={styles.sampleChips}>
              {SAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={styles.chip}
                  onClick={() => submitQuery(q)}
                  disabled={!engine}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {faqChapters.length > 0 && (
            <FaqList
              ref={faqListRef}
              chapters={faqChapters}
              onSelect={(item) => handleSelectFaq(item)}
            />
          )}
        </section>

        {dataError && (
          <div className={styles.loadError} role="alert">
            {dataError}
          </div>
        )}

        {turns.length > 0 && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={() => setTurns([])}
          >
            履歴をクリア
          </button>
        )}

        <section className={styles.timeline} aria-live="polite">
          {turns.map((turn, turnIndex) => {
            const isRefusal = turn.guide?.kind === 'refusal';
            const otherChoices = turn.choices.filter((c) => c.title !== turn.guide?.title);
            const matchedEntry = isRefusal ? undefined : turn.results[0]?.entry;
            const primaryQuestion =
              turn.guide?.question || turn.templates[0]?.text || '';
            const isLatestTurn = turnIndex === turns.length - 1;

            return (
              <div
                key={turn.id}
                className={styles.turn}
                ref={isLatestTurn ? latestTurnRef : undefined}
              >
                <div className={styles.userBubbleWrap}>
                  <div className={styles.userBubble}>{turn.query}</div>
                </div>

                {turn.results.length === 0 && !turn.guide && !turn.isChoosing ? (
                  <div className={styles.resultsCard}>
                    <div className={styles.assistantMeta}>
                      <span className={styles.badge}>
                        検索結果
                      </span>
                      <span>
                        {new Date(turn.timestamp).toLocaleTimeString('ja-JP', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className={styles.noResults}>
                      該当する教科書の節が見つかりませんでした。もう少し短いキーワード（例：<code>for</code>、<code>配列</code>、<code>equals</code>、<code>例外</code>）で試してみてください。
                    </p>
                    <div className={styles.choiceMore}>
                      <button type="button" className={styles.chip} onClick={openFaqList}>
                        よくある質問の一覧から探す
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className={styles.guideCard}>
                      <div className={styles.assistantMeta}>
                        <span className={styles.badge}>
                          {turn.isChoosing ? '質問の確認' : '教科書からの案内'}
                        </span>
                        <span>
                          {new Date(turn.timestamp).toLocaleTimeString('ja-JP', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      {turn.isChoosing ? (
                        <div className={styles.choiceBox}>
                          <p className={styles.choiceLead}>近い質問はこちらですか？</p>
                          <div className={styles.choiceList}>
                            {turn.choices.map((c) => (
                              <button
                                key={c.title}
                                type="button"
                                className={styles.choice}
                                onClick={() => handleChoose(turn, c)}
                              >
                                {c.title}
                              </button>
                            ))}
                            <button
                              type="button"
                              className={`${styles.choice} ${styles.choiceNone}`}
                              onClick={() => handleChoose(turn, turn.fallback)}
                            >
                              どれも違う（教科書から探した説明を見る）
                            </button>
                            <button
                              type="button"
                              className={`${styles.choice} ${styles.choiceNone}`}
                              onClick={openFaqList}
                            >
                              よくある質問の一覧から探す
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {turn.guide && (
                            <div className={styles.explanationBox}>
                              <span className={styles.explanationLabel}>
                                {isRefusal
                                  ? 'ご案内'
                                  : turn.guide.kind === 'faq'
                                    ? `よくある質問：${turn.guide.title}`
                                    : '手がかりになる説明（教科書の資料から）'}
                              </span>
                              <p className={styles.explanationText}>{turn.guide.explanation}</p>
                              {!isRefusal && (!turn.isPicked || turn.guide.sourceUrl) && (
                                <p className={styles.explanationNote}>
                                  {turn.guide.sourceUrl && (
                                    <>
                                      <a href={turn.guide.sourceUrl} target="_blank" rel="noopener noreferrer">
                                        コード例と詳しい説明（付録P） ↗
                                      </a>
                                      <br />
                                    </>
                                  )}
                                  {!turn.isPicked &&
                                    '※ 質問の言葉から自動で選んだ説明です。症状と違うときは、下の検索結果のほかの節も見てください。'}
                                </p>
                              )}
                            </div>
                          )}

                          <div className={styles.guidanceBox}>
                            {matchedEntry && (
                              <p className={styles.guidanceText}>
                                詳しくは教科書の{' '}
                                <strong>{formatLocationDisplay(matchedEntry)}</strong>{' '}
                                に記載があります。
                                <br />
                                読んで分からないところは、次のようにTAもしくは講師に聞いてみましょう。
                              </p>
                            )}

                            {primaryQuestion && (
                              <div className={styles.questionRow}>
                                <span className={styles.questionText}>{primaryQuestion}</span>
                                <CopyButton text={primaryQuestion} label="質問文をコピー" />
                              </div>
                            )}
                          </div>
                        </>
                      )}

                      {!turn.isChoosing && !isRefusal && (otherChoices.length > 0 || turn.guide?.kind !== 'faq') && (
                        <div className={styles.choiceMore}>
                          <span>知りたいことと違うときは：</span>
                          {otherChoices.map((c) => (
                            <button
                              key={c.title}
                              type="button"
                              className={styles.chip}
                              onClick={() => handleChoose(turn, c)}
                            >
                              {c.title}
                            </button>
                          ))}
                          <button type="button" className={styles.chip} onClick={openFaqList}>
                            一覧から探す
                          </button>
                        </div>
                      )}

                      {!isRefusal && !turn.isChoosing && (
                        <div className={styles.templateSection}>
                          <h3 className={styles.sectionHeading}>
                            TA・講師への質問テンプレート（そのままコピーして編集できます）
                          </h3>
                          <div className={styles.templateList}>
                            {turn.templates.map((tpl) => (
                              <div key={tpl.label} className={styles.templateItem}>
                                <div className={styles.templateBody}>
                                  <span className={styles.templateLabel}>{tpl.label}</span>
                                  <span className={styles.templateText}>{tpl.text}</span>
                                </div>
                                <CopyButton text={tpl.text} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {!isRefusal && !turn.isChoosing && turn.results.length > 0 && (
                    <div className={styles.resultsCard}>
                      <div className={styles.resultsCardHeader}>
                        <h3 className={styles.sectionHeading}>
                          教科書の検索結果（関連度上位{turn.results.length}件）
                        </h3>
                        <span className={styles.badge}>
                          全文検索
                        </span>
                      </div>
                      <div className={styles.resultsList}>
                        {turn.results.map((res, idx) => (
                          <ResultCard
                            key={res.entry.id}
                            entry={res.entry}
                            rank={idx + 1}
                            highlighted={matchedEntry?.id === res.entry.id}
                          />
                        ))}
                      </div>
                    </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </section>
      </main>

      <div className={styles.composerWrap}>
        <form className={styles.composer} onSubmit={handleFormSubmit}>
          <textarea
            className={styles.input}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="例：ループが止まらなくなった / 配列の要素を全部表示したい"
            aria-label="困っていることや探したい内容を入力"
            disabled={!engine}
          />
          <button
            type="submit"
            className={styles.submitBtn}
            disabled={!engine || !input.trim()}
          >
            案内を表示
          </button>
        </form>
        <p className={styles.composerHint}>
          Enterで送信 / Shift+Enterで改行 — 検索はすべてブラウザ内で完結します
        </p>
      </div>
    </div>
  );
}

export default App;

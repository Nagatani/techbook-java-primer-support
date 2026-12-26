import { AVAILABLE_MODELS } from '../lib/webllm';
import type { AppMode, ModelProgress, WebGPUState } from '../types';
import styles from './Header.module.css';

interface HeaderProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  webgpuState: WebGPUState;
  modelProgress: ModelProgress;
  selectedModelId: string;
  loadedModelId: string | null;
  onSelectModel: (modelId: string) => void;
  onEnableAI: () => void;
  indexCount: number;
}

export function Header({
  mode,
  onModeChange,
  webgpuState,
  modelProgress,
  selectedModelId,
  loadedModelId,
  onSelectModel,
  onEnableAI,
  indexCount,
}: HeaderProps) {
  const isUnsupported = webgpuState === 'unsupported';
  const isLoading = modelProgress.status === 'loading';
  const isReady = modelProgress.status === 'ready';
  const isError = modelProgress.status === 'error';
  const needsLoad = !isReady || loadedModelId !== selectedModelId;
  const loadedShortLabel =
    AVAILABLE_MODELS.find((m) => m.id === loadedModelId)?.shortLabel || 'AIモデル';

  const statusBarClass = [
    styles.statusBar,
    isReady && mode === 'ai' ? styles.statusReady : '',
    isUnsupported ? styles.statusWarning : '',
    isError ? styles.statusError : '',
  ]
    .filter(Boolean)
    .join(' ');

  const dotClass = [
    styles.dot,
    isReady && mode === 'ai' ? styles.dotReady : '',
    isLoading ? styles.dotLoading : '',
    isUnsupported ? styles.dotWarning : '',
    isError ? styles.dotError : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.topRow}>
          <div className={styles.brand}>
            <h1 className={styles.title}>教科書ガイド＆TA質問サポート</h1>
            <p className={styles.subtitle}>
              <span>
                『大学2年生のための実践的プログラミング入門 Java』対応（全{indexCount || '—'}節）
              </span>
              <a
                className={styles.siteLink}
                href="https://nagatani.github.io/techbook-java-primer/"
                target="_blank"
                rel="noopener noreferrer"
              >
                書籍サポートサイト ↗
              </a>
            </p>
          </div>

          <div className={styles.controls}>
            <div className={styles.modeToggle} role="group" aria-label="動作モードの切り替え">
              <button
                type="button"
                className={`${styles.modeBtn} ${mode === 'light' ? styles.modeBtnActive : ''}`}
                onClick={() => onModeChange('light')}
              >
                軽量モード
              </button>
              <button
                type="button"
                className={`${styles.modeBtn} ${mode === 'ai' ? styles.modeBtnActive : ''}`}
                onClick={() => onModeChange('ai')}
                disabled={isUnsupported}
                title={isUnsupported ? 'お使いのブラウザはWebGPU非対応です' : 'WebLLMでTAへの質問文を自動生成します'}
              >
                AIモード
              </button>
            </div>
          </div>
        </div>

        <div className={statusBarClass}>
          {isLoading ? (
            <div className={styles.progressWrap}>
              <div className={styles.progressHeader}>
                <span className={styles.progressText}>
                  モデル読み込み中：{modelProgress.text}
                </span>
                <strong>{modelProgress.percent}%</strong>
              </div>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-valuenow={modelProgress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={styles.progressFill}
                  style={{ width: `${modelProgress.percent}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              <div className={styles.statusInfo}>
                <span className={dotClass} aria-hidden="true" />
                {isUnsupported ? (
                  <span>
                    このブラウザはWebGPU非対応のため、<strong>軽量モード</strong>で動作します（検索＋質問テンプレートは利用できます）。
                  </span>
                ) : isError ? (
                  <span>
                    AIモデルの読み込みに失敗しました：{modelProgress.error || '軽量モードをご利用ください'}
                  </span>
                ) : isReady && mode === 'ai' ? (
                  <span>
                    <strong>AIモード稼働中</strong>（{loadedShortLabel}・ブラウザ内ローカル推論）
                  </span>
                ) : isReady && mode === 'light' ? (
                  <span>
                    <strong>軽量モード</strong>で表示中（{loadedShortLabel}は読み込み済みです）
                  </span>
                ) : (
                  <span>
                    現在は<strong>軽量モード（通信量ほぼゼロ）</strong>です。AIサポートは必要なときだけ有効にできます。
                  </span>
                )}
              </div>

              {!isUnsupported && (
                <div className={styles.actionGroup}>
                  <select
                    className={styles.modelSelect}
                    value={selectedModelId}
                    onChange={(e) => onSelectModel(e.target.value)}
                    aria-label="使用するAIモデル"
                  >
                    {AVAILABLE_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  {needsLoad && (
                    <button
                      type="button"
                      className={styles.enableBtn}
                      onClick={onEnableAI}
                    >
                      {isReady ? '選択モデルを読み込む' : 'AIサポートを有効にする'}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}

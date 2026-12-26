import styles from './Header.module.css';

interface HeaderProps {
  indexCount: number;
}

export function Header({ indexCount }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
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
    </header>
  );
}

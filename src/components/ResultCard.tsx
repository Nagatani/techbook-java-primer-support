import type { TextbookEntry } from '../types';
import styles from './ResultCard.module.css';

interface ResultCardProps {
  entry: TextbookEntry;
  rank: number;
  highlighted?: boolean;
}

export function ResultCard({ entry, rank, highlighted = false }: ResultCardProps) {
  return (
    <article className={`${styles.card} ${highlighted ? styles.cardHighlighted : ''}`}>
      <div className={styles.header}>
        <div className={styles.badgeRow}>
          <span className={styles.rankBadge}>
            {highlighted ? 'おすすめの該当箇所' : `候補 ${rank}`}
          </span>
          {entry.type === 'appendix' && (
            <span className={styles.appendixBadge}>付録</span>
          )}
        </div>
        <span className={styles.location}>{entry.location}</span>
      </div>

      <div className={styles.chapter}>{entry.chapter}</div>
      <h4 className={styles.title}>{entry.section}</h4>
      <p className={styles.summary}>{entry.summary}</p>

      {entry.keywords.length > 0 && (
        <div className={styles.keywords} aria-label="関連キーワード">
          {entry.keywords.slice(0, 6).map((kw) => (
            <span key={kw} className={styles.keyword}>
              {kw}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

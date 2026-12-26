import type { Ref } from 'react';
import type { FaqItem } from '../types';
import styles from './FaqList.module.css';

export interface FaqChapter {
  chapter: string;
  items: FaqItem[];
}

interface FaqListProps {
  chapters: FaqChapter[];
  disabled: boolean;
  onSelect: (item: FaqItem) => void;
  ref?: Ref<HTMLDetailsElement>;
}

/** よくある質問の章ごとの一覧。質問をうまく言葉にできないときに、近いものを探せるようにする */
export function FaqList({ chapters, disabled, onSelect, ref }: FaqListProps) {
  const total = chapters.reduce((n, c) => n + c.items.length, 0);
  return (
    <details className={styles.list} ref={ref}>
      <summary className={styles.summary}>よくある質問の一覧から探す（{total}件）</summary>
      <div className={styles.chapters}>
        {chapters.map(({ chapter, items }) => (
          <details key={chapter} className={styles.chapter}>
            <summary className={styles.chapterSummary}>
              {chapter}
              <span className={styles.count}>（{items.length}件）</span>
            </summary>
            <ul className={styles.items}>
              {items.map((item) => (
                <li key={item.title}>
                  <button
                    type="button"
                    className={styles.item}
                    disabled={disabled}
                    onClick={() => onSelect(item)}
                  >
                    {item.title}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </details>
  );
}

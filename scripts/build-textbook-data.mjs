import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let sourceDir = process.env.TEXTBOOK_DIR || path.resolve(ROOT_DIR, '../techbook-java-primer');
  let outputPath = path.resolve(ROOT_DIR, 'public/data/textbook.json');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === '--source' || arg === '-s') && argv[i + 1]) {
      sourceDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if ((arg === '--out' || arg === '-o') && argv[i + 1]) {
      outputPath = path.resolve(argv[i + 1]);
      i += 1;
    }
  }

  return { sourceDir, outputPath };
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(text) {
  return decodeHtmlEntities(
    text
      .replace(/<span class="footnote">[\s\S]*?<\/span>/g, '')
      .replace(/<span class="listing-number">[\s\S]*?<\/span>/g, '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  );
}

function stripMarkdown(text) {
  return stripTags(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_{1,2}([^_]+)_{1,2}/g, '$1')
    .replace(/^>\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseH1(rawLine, fallbackTitle) {
  const cleaned = rawLine.replace(/^#\s+/, '').trim();
  const bMatch = cleaned.match(/<b>([^<]+)<\/b>/i);
  const spanMatch = cleaned.match(/<span>([^<]+)<\/span>/i);
  const smallMatch = cleaned.match(/<small>([^<]+)<\/small>/i);

  const rawLabel = bMatch ? bMatch[1].trim() : '';
  const title = spanMatch ? spanMatch[1].trim() : stripMarkdown(cleaned) || fallbackTitle;
  const subtitle = smallMatch ? smallMatch[1].trim() : '';

  return { rawLabel, title, subtitle };
}

function parseGlossary(glossaryPath) {
  const byChapter = new Map();
  const byAppendix = new Map();
  const allTerms = [];

  if (!fs.existsSync(glossaryPath)) {
    return { byChapter, byAppendix, allTerms };
  }

  const content = fs.readFileSync(glossaryPath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    const match = line.match(/^-\s+\*\*([^*]+)\*\*\s*[-–—]\s*(.+)$/);
    if (!match) continue;
    const rawTerm = match[1].trim();
    const refs = match[2].trim();

    // Clean short term for keyword matching
    const cleanTerm = rawTerm
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+(クラス|インターフェイス|キーワード|メソッド|パターン|フレームワーク|文|演算子)$/g, '')
      .trim();

    const entry = { rawTerm, cleanTerm: cleanTerm || rawTerm };
    allTerms.push(entry);

    const chMatches = [...refs.matchAll(/第(\d+)章/g)];
    for (const cm of chMatches) {
      const chNum = Number(cm[1]);
      if (!byChapter.has(chNum)) byChapter.set(chNum, []);
      byChapter.get(chNum).push(entry);
    }

    const appMatches = [...refs.matchAll(/付録([A-Z])/g)];
    for (const am of appMatches) {
      const letter = am[1];
      if (!byAppendix.has(letter)) byAppendix.set(letter, []);
      byAppendix.get(letter).push(entry);
    }
  }

  return { byChapter, byAppendix, allTerms };
}

function parseAppendixOrder(sourceDir) {
  const tocPath = path.join(sourceDir, 'manuscripts', 'table-of-contents.md');
  const ordered = [];
  if (fs.existsSync(tocPath)) {
    const content = fs.readFileSync(tocPath, 'utf8');
    const regex = /\[付録([A-Z])[^\]]*\]\((appendix-[^)]+\.md)\)/g;
    let m;
    while ((m = regex.exec(content)) !== null) {
      ordered.push({ letter: m[1], file: m[2] });
    }
  }
  return ordered;
}

function splitMarkdownSections(markdown) {
  const lines = markdown.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  let h1Line = '';
  const sections = [];
  let current = null;

  for (const line of lines) {
    const fenceMatch = line.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const token = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = token;
      } else if (token === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      if (current) current.lines.push(line);
      continue;
    }

    if (!inFence) {
      if (!h1Line && /^#\s+/.test(line)) {
        h1Line = line;
        continue;
      }
      const h2Match = line.match(/^##\s+(.+)$/);
      if (h2Match) {
        if (current) sections.push(current);
        current = {
          heading: stripMarkdown(h2Match[1]),
          rawHeading: h2Match[1].trim(),
          lines: [],
        };
        continue;
      }
    }

    if (current) {
      current.lines.push(line);
    }
  }

  if (current) sections.push(current);
  return { h1Line, sections };
}

function stripCodeBlocks(lines) {
  const out = [];
  let inFence = false;
  let fenceChar = '';
  for (const line of lines) {
    const fenceMatch = line.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const token = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = token;
      } else if (token === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (!inFence) out.push(line);
  }
  return out;
}

function extractInlineCodeKeywords(text) {
  const counts = new Map();
  const matches = text.matchAll(/`([^`\n]{2,40})`/g);
  for (const m of matches) {
    const token = m[1].trim();
    // Skip URLs, long shell commands, Japanese prose sentences, or pure numbers
    if (
      token.includes('http://') ||
      token.includes('https://') ||
      token.includes(' ') ||
      /^\d+$/.test(token) ||
      /^[^\w\u3040-\u30ff\u4e00-\u9faf]+$/.test(token) ||
      (token.length > 12 && /[\u3040-\u30ff\u4e00-\u9faf]/.test(token))
    ) {
      continue;
    }
    // Trim trailing parentheses or semicolons like equals() -> equals
    const normalized = token.replace(/^[.@]+/, '').replace(/\(\)$/, '').replace(/[;,]+$/, '');
    if (normalized.length < 2 || normalized.length > 35) continue;
    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  }

  const ignored = new Set([
    'true', 'false', 'void', 'main', 'args', 'System.out.println',
    'System.out.print', 'java', 'javac', 'com', 'org', 'example',
    'foo', 'bar', 'baz', 'name', 'value', 'item', 'data', 'result',
    'count', 'index', 'temp', 'tmp', 'str', 'num', 'obj', 'key',
    'val', 'len', 'size', 'msg', 'err', 'out', 'src', 'bin', 'lib',
    'md', 'txt', 'csv', 'json', 'xml', 'html', 'css',
  ]);

  return [...counts.entries()]
    .filter(([k]) => !ignored.has(k))
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);
}

function extractSubheadings(linesNoCode) {
  const subs = [];
  for (const line of linesNoCode) {
    const m = line.match(/^###\s+(.+)$/);
    if (m) {
      const cleaned = stripMarkdown(m[1]).replace(/^\d+[.\s、）)]+/, '').trim();
      if (cleaned && cleaned.length >= 2) subs.push(cleaned);
    }
  }
  return subs;
}

function buildSummary(linesNoCode, heading, subheadings) {
  const paragraphs = [];
  const bullets = [];
  let currentPara = [];

  const flushPara = () => {
    if (currentPara.length > 0) {
      const joined = stripMarkdown(currentPara.join(' '));
      if (
        joined.length >= 16 &&
        !/^サンプルコード\d/.test(joined) &&
        !/^図\d/.test(joined) &&
        !/^表\d/.test(joined) &&
        !/^https?:\/\//.test(joined)
      ) {
        paragraphs.push(joined);
      }
      currentPara = [];
    }
  };

  for (const rawLine of linesNoCode) {
    const line = rawLine.trim();
    if (!line) {
      flushPara();
      continue;
    }
    if (
      line.startsWith('#') ||
      line.startsWith('|') ||
      line.startsWith('<div') ||
      line.startsWith('</div') ||
      line.startsWith('<figure') ||
      line.startsWith('</figure') ||
      line.startsWith('<figcaption') ||
      line.startsWith('![') ||
      line.startsWith('---') ||
      line.startsWith('<span class="listing-number"') ||
      line.startsWith('<p class=') ||
      line.startsWith('</p>') ||
      line.startsWith('<table') ||
      line.startsWith('</table>') ||
      line.startsWith('<details') ||
      line.startsWith('</details') ||
      line.startsWith('<summary')
    ) {
      flushPara();
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*+]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      flushPara();
      const cleaned = stripMarkdown(bulletMatch[1]);
      if (cleaned.length >= 6 && cleaned.length <= 80 && !cleaned.startsWith('http')) {
        bullets.push(cleaned);
      }
      continue;
    }

    currentPara.push(line);
  }
  flushPara();

  let summary = '';
  for (const p of paragraphs) {
    if (!summary) {
      summary = p;
    } else if (summary.length + p.length + 1 <= 200) {
      summary = `${summary} ${p}`;
    } else {
      break;
    }
    if (summary.length >= 130) break;
  }

  if (summary.length < 40 && subheadings.length > 0) {
    const subText = subheadings.slice(0, 4).join('、');
    summary = summary
      ? `${summary}（主な内容：${subText}）`
      : `「${heading}」について、${subText}などを解説します。`;
  } else if (summary.length < 40 && bullets.length > 0) {
    const bulletText = bullets.slice(0, 3).join('、');
    summary = summary
      ? `${summary}（${bulletText}）`
      : `「${heading}」として、${bulletText}などを解説します。`;
  } else if (!summary) {
    summary = `「${heading}」について解説しています。`;
  }

  if (summary.length > 220) {
    const cut = summary.slice(0, 217);
    const lastPeriod = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('、'));
    summary = lastPeriod > 120 ? `${cut.slice(0, lastPeriod + 1)}…` : `${cut}…`;
  }

  return summary;
}

function buildKeywords({ chapterTitle, heading, subheadings, linesNoCode, rawText, glossaryCandidates }) {
  const seen = new Set();
  const keywords = [];

  const add = (kw) => {
    if (!kw) return;
    const cleaned = kw.trim();
    if (cleaned.length < 2 || cleaned.length > 36) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    keywords.push(cleaned);
  };

  // 1. Section heading and cleaned subheadings
  add(heading);
  for (const sub of subheadings.slice(0, 8)) {
    add(sub);
  }

  // 2. Glossary terms appearing in this section (prioritize chapter-specific terms)
  const plainTextLower = stripMarkdown(linesNoCode.join('\n')).toLowerCase();
  const headingLower = heading.toLowerCase();
  for (const term of glossaryCandidates) {
    const tLower = term.cleanTerm.toLowerCase();
    if (tLower.length < 2) continue;
    if (headingLower.includes(tLower) || plainTextLower.includes(tLower)) {
      add(term.cleanTerm);
    }
  }

  // 3. Inline code tokens from prose
  const inlineCodeKws = extractInlineCodeKeywords(linesNoCode.join('\n'));
  for (const kw of inlineCodeKws.slice(0, 12)) {
    add(kw);
  }

  // 4. Fallback: inline code from raw text (including code blocks) if still sparse
  if (keywords.length < 8) {
    for (const kw of extractInlineCodeKeywords(rawText).slice(0, 8)) {
      add(kw);
    }
  }

  // 5. Chapter title if very few keywords
  if (keywords.length < 5) {
    add(chapterTitle);
  }

  return keywords.slice(0, 24);
}

const SKIP_HEADINGS = new Set([
  '本章の学習目標',
  'この章を始める前に',
]);

function shouldSkipSection(heading) {
  return SKIP_HEADINGS.has(heading.trim());
}

function main() {
  const { sourceDir, outputPath } = parseArgs(process.argv.slice(2));
  const manuscriptsDir = path.join(sourceDir, 'manuscripts');

  if (!fs.existsSync(manuscriptsDir)) {
    console.error(`Error: manuscripts directory not found at ${manuscriptsDir}`);
    console.error('Pass --source /path/to/techbook-java-primer or set TEXTBOOK_DIR.');
    process.exit(1);
  }

  const glossary = parseGlossary(path.join(manuscriptsDir, 'glossary.md'));
  const files = fs.readdirSync(manuscriptsDir);

  const chapterFiles = files
    .filter((f) => /^chapter\d{2}-.*\.md$/.test(f))
    .sort((a, b) => a.localeCompare(b));

  const appendixOrder = parseAppendixOrder(sourceDir);
  const appendixFiles =
    appendixOrder.length > 0
      ? appendixOrder.filter((item) => fs.existsSync(path.join(manuscriptsDir, item.file)))
      : files
          .filter((f) => /^appendix-.*\.md$/.test(f) && f !== 'appendix-index.md')
          .sort()
          .map((file) => ({ letter: '', file }));

  const items = [];

  // Process main chapters
  for (const file of chapterFiles) {
    const numMatch = file.match(/^chapter(\d{2})-/);
    const chNum = numMatch ? Number(numMatch[1]) : 0;
    const content = fs.readFileSync(path.join(manuscriptsDir, file), 'utf8');
    const { h1Line, sections } = splitMarkdownSections(content);
    const h1 = parseH1(h1Line, file);
    const chapterName = `第${chNum}章 ${h1.title}`;
    const glossaryCandidates = glossary.byChapter.get(chNum) || [];

    let sectionIndex = 0;
    for (const sec of sections) {
      if (shouldSkipSection(sec.heading)) continue;
      sectionIndex += 1;

      const linesNoCode = stripCodeBlocks(sec.lines);
      const subheadings = extractSubheadings(linesNoCode);
      const summary = buildSummary(linesNoCode, sec.heading, subheadings);
      const keywords = buildKeywords({
        chapterTitle: h1.title,
        heading: sec.heading,
        subheadings,
        linesNoCode,
        rawText: sec.lines.join('\n'),
        glossaryCandidates,
      });

      const id = `ch${String(chNum).padStart(2, '0')}-${String(sectionIndex).padStart(2, '0')}`;
      const sectionLabel = `${chNum}.${sectionIndex} ${sec.heading}`;
      const location = `第${chNum}章 ${chNum}.${sectionIndex}節（${file}）`;

      items.push({
        id,
        type: 'chapter',
        chapter: chapterName,
        section: sectionLabel,
        location,
        keywords,
        summary,
        subheadings: subheadings.slice(0, 8),
        sourceFile: file,
      });
    }
  }

  // Process appendices
  for (const app of appendixFiles) {
    const content = fs.readFileSync(path.join(manuscriptsDir, app.file), 'utf8');
    const { h1Line, sections } = splitMarkdownSections(content);
    const h1 = parseH1(h1Line, app.file);
    const label = h1.rawLabel || (app.letter ? `付録${app.letter}` : '付録');
    const letterMatch = label.match(/付録([A-Z])/);
    const letter = letterMatch ? letterMatch[1] : app.letter || 'X';
    const chapterName = `${label} ${h1.title}`;
    const glossaryCandidates = glossary.byAppendix.get(letter) || [];

    let sectionIndex = 0;
    for (const sec of sections) {
      if (shouldSkipSection(sec.heading)) continue;
      sectionIndex += 1;

      const linesNoCode = stripCodeBlocks(sec.lines);
      const subheadings = extractSubheadings(linesNoCode);
      const summary = buildSummary(linesNoCode, sec.heading, subheadings);
      const keywords = buildKeywords({
        chapterTitle: h1.title,
        heading: sec.heading,
        subheadings,
        linesNoCode,
        rawText: sec.lines.join('\n'),
        glossaryCandidates,
      });

      const id = `app-${letter.toLowerCase()}-${String(sectionIndex).padStart(2, '0')}`;
      const sectionLabel = `${letter}.${sectionIndex} ${sec.heading}`;
      const location = `${label}「${h1.title}」 ${sec.heading}（${app.file}）`;

      items.push({
        id,
        type: 'appendix',
        chapter: chapterName,
        section: sectionLabel,
        location,
        keywords,
        summary,
        subheadings: subheadings.slice(0, 8),
        sourceFile: app.file,
      });
    }
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(items, null, 2)}\n`, 'utf8');

  const chCount = items.filter((i) => i.type === 'chapter').length;
  const appCount = items.filter((i) => i.type === 'appendix').length;
  const bytes = fs.statSync(outputPath).size;
  console.log(`Generated ${outputPath}`);
  console.log(`Total entries: ${items.length} (chapters: ${chCount}, appendices: ${appCount})`);
  console.log(`File size: ${(bytes / 1024).toFixed(1)} KB`);
}

main();

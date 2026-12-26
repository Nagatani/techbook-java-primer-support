/**
 * AIモードの動きを、手元のChrome（WebGPU）で実際のモデルを動かして確かめる。
 * 説明は検索で決まるので採点でき（npm run test:guide と同じ）、AIが作る質問文は表示を読んで確かめる。
 *
 *   npm run test:llm                       既定のモデルで全問
 *   npm run test:llm -- --set dev          調整用の質問だけ
 *   npm run test:llm -- --model Qwen3.5-0.8B-q4f16_1-MLC
 *   npm run test:llm -- --label baseline   結果を eval/results/baseline.json に残す
 *
 * 初回はモデル（約1〜1.3GB）をダウンロードし、.cache/eval-chrome に残して使い回す。
 * Chromeの場所は環境変数 CHROME_PATH で変えられる。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { grade } from '../eval/grade.mjs';
import { QUESTIONS } from '../eval/questions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const model = arg('model', 'Qwen3.5-2B-q4f16_1-MLC');
const set = arg('set', 'all');
const label = arg('label', 'latest');
const DEFAULT_CHROME = {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  linux: '/usr/bin/google-chrome',
};

const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || DEFAULT_CHROME[process.platform],
  headless: true,
  userDataDir: path.join(ROOT, '.cache/eval-chrome'),
  args: ['--enable-unsafe-webgpu'],
  protocolTimeout: 30 * 60 * 1000,
});

try {
  const page = await browser.newPage();
  let shown = -10;
  page.on('console', (m) => {
    const pct = m.text().match(/^\[model\] (\d+)%/);
    if (pct && Number(pct[1]) >= shown + 10) {
      shown = Number(pct[1]);
      console.error(m.text().slice(0, 120));
    }
  });
  await page.goto(new URL('eval/index.html', base).href);
  await page.waitForFunction(() => 'evalApi' in window);
  await page.evaluate((m) => window.evalApi.init(m), model);

  const rows = [];
  for (const item of QUESTIONS.filter((x) => set === 'all' || x.set === set)) {
    let row;
    try {
      const res = await page.evaluate((q) => window.evalApi.ask(q), item.q);
      row = { q: item.q, set: item.set, outOfScope: !!item.outOfScope, ...grade(item, res.guide), ...res };
    } catch (err) {
      row = { q: item.q, set: item.set, outOfScope: !!item.outOfScope, ok: false, section: item.outOfScope ? null : false, missing: [], wrong: [], error: String(err), ms: 0 };
    }
    rows.push(row);
    const notes = [
      row.section === false && `節 ${row.guide?.matchedId}`,
      row.missing.length && `不足 ${row.missing.join('・')}`,
      row.wrong.length && `誤り ${row.wrong.join('・')}`,
      row.code && 'コード',
      row.error,
    ].filter(Boolean);
    console.log(`${row.ok ? 'OK' : 'NG'} [${row.set}] ${row.q}${notes.length ? `  <- ${notes.join(' / ')}` : ''}\n     ${row.question ?? ''}`);
  }

  console.log(`\nモデル: ${model}`);
  for (const s of ['dev', 'test', 'holdout', 'holdout2', 'holdout3']) {
    const r = rows.filter((x) => x.set === s);
    if (!r.length) continue;
    const inScope = r.filter((x) => !x.outOfScope);
    const pct = (n, d) => `${n}/${d} (${Math.round((n / d) * 100)}%)`;
    const times = r.map((x) => x.ms).sort((a, b) => a - b);
    console.log(
      `${s}: 要点 ${pct(inScope.filter((x) => x.ok).length, inScope.length)}  節の選択 ${pct(inScope.filter((x) => x.section).length, inScope.length)}  範囲外の質問 ${r.filter((x) => x.outOfScope && x.ok).length}/${r.length - inScope.length}  時間の中央値 ${(times[times.length >> 1] / 1000).toFixed(1)}秒`
    );
  }
  const out = path.join(ROOT, 'eval/results', `${label}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify({ model, rows }, null, 2)}\n`);
  console.log(`回答の全文: ${path.relative(ROOT, out)}`);
} finally {
  await browser.close();
  await server.close();
}

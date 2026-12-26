# 教科書ガイド＆TA質問サポート

『大学2年生のための実践的プログラミング入門 オブジェクト指向言語 Java』の履修者向けに、
「教科書のどこを読めばよいか」と「TA・講師にどう質問すればよいか」だけを案内する完全静的Webアプリです。

## 特徴

- **完全静的（バックエンド不要）**: GitHub Pages 等でそのままホスティング可能（Vite + React + TypeScript）
- **Tailwind CSS 不使用**: 標準の CSS Variables と CSS Modules で構成
- **完成コードを出さない学習サポート**: 課題の解答や完成コードは生成せず、教科書の該当箇所（上位3件）とTA・講師への質問文を案内。手がかりになる説明は、付録P「Javaのよくあるエラーと対処法」と各節の冒頭から、原文のまま表示
- **軽量モードをデフォルト化**: 初回アクセス時に約1GBのモデルダウンロードは発生せず、即座に全文検索＋質問テンプレートが利用可能
- **WebLLM（WebGPU）によるローカルAIモード**: `Qwen3.5-2B-q4f16_1-MLC`（推奨）または `Qwen3.5-0.8B-q4f16_1-MLC`（低スペックPC向け）を選択して読み込み、TAへの質問文をブラウザ内で生成。説明は小さいモデルに書かせると誤りが混ざるため、検索で選んだ原文を使う（WebGPU非対応ブラウザでは自動的に軽量モードで動作）

## セットアップ・開発

```bash
npm install
npm run dev
```

## 教科書データ（`public/data/textbook.json`）の再生成

隣接ディレクトリ `../techbook-java-primer` の原稿ファイルを解析し、`public/data/textbook.json` を再生成します。

```bash
npm run build:data
```

原稿リポジトリが別の場所にある場合：

```bash
node scripts/build-textbook-data.mjs --source /path/to/techbook-java-primer
```

付録P（`appendix/common-errors/chapters/`）からは、対処メモ `public/data/error-notes.json` も作ります。

## よくある質問の説明

`content/faq.md` に、よくある質問への説明を書いています。質問がどれかにはっきり当たれば、検索で選んだ資料より優先して、そのまま表示します。
章ごとの一覧（`src/components/FaqList.tsx`）にも、このファイルの順に並びます。
当たりに自信がないときは、近い質問を並べて学生に選んでもらいます（判断の基準は `src/lib/faq.ts` の `MIN_SCORE` と `MIN_SUGGEST_SCORE`）。
文章を直すだけで反映され、データの作り直しは要りません（書き方はファイルの先頭にあります）。`npm run test:guide` が、案内する節があるかも確かめます。

## 精度の確認

```bash
npm run test:search                      # 節の検索（数秒）
npm run test:guide                       # 手がかりの説明（数秒）
npm run test:llm -- --set dev            # AIが作る質問文（手元のChromeとWebGPUで実際のモデルを動かす）
```

質問は `eval/questions.mjs` にあります。`dev`・`test`・`holdout`〜`holdout3` は調整に使ってよい質問、`holdout4` は調整に使わず、最後に確かめる質問です。
`test:llm` は初回にモデル（約1〜1.3GB）をダウンロードし、`.cache/` に残します。

## 本番ビルド・GitHub Pages公開

```bash
npm run build
```

`main` ブランチへ push すると [deploy.yml](.github/workflows/deploy.yml) により GitHub Pages へ自動デプロイされます（リポジトリ設定の Pages → Source を **GitHub Actions** にしてください）。

- 公開URL（予定）: `https://nagatani.github.io/techbook-java-primer-support/`
- 書籍サポートサイト: https://nagatani.github.io/techbook-java-primer/

`vite.config.ts` で `base: './'` を設定しているため、サブパス配置でもそのまま動作します。

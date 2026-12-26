# 教科書ガイド＆TA質問サポート

『大学2年生のための実践的プログラミング入門 オブジェクト指向言語 Java』の履修者向けに、
「教科書のどこを読めばよいか」と「TA・講師にどう質問すればよいか」だけを案内する完全静的Webアプリです。

## 特徴

- **完全静的（バックエンド不要）**: GitHub Pages 等でそのままホスティング可能（Vite + React + TypeScript）
- **Tailwind CSS 不使用**: 標準の CSS Variables と CSS Modules で構成
- **完成コードを出さない学習サポート**: 課題の解答や完成コードは生成せず、教科書の該当箇所（上位3件）とTA・講師への質問文を案内。AIモードでは、基礎的な概念や考え方のヒント（2〜3文）もあわせて提示
- **軽量モードをデフォルト化**: 初回アクセス時に約1GBのモデルダウンロードは発生せず、即座に全文検索＋質問テンプレートが利用可能
- **WebLLM（WebGPU）によるローカルAIモード**: `Qwen3.5-2B-q4f16_1-MLC`（推奨）または `Qwen3.5-0.8B-q4f16_1-MLC`（低スペックPC向け）を選択して読み込み、基礎的な要点とTAへの質問文をブラウザ内で生成（WebGPU非対応ブラウザでは自動的に軽量モードで動作）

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

## 本番ビルド・GitHub Pages公開

```bash
npm run build
```

`main` ブランチへ push すると [deploy.yml](.github/workflows/deploy.yml) により GitHub Pages へ自動デプロイされます（リポジトリ設定の Pages → Source を **GitHub Actions** にしてください）。

- 公開URL（予定）: `https://nagatani.github.io/techbook-java-primer-support/`
- 書籍サポートサイト: https://nagatani.github.io/techbook-java-primer/

`vite.config.ts` で `base: './'` を設定しているため、サブパス配置でもそのまま動作します。

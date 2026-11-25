# BadWin 🏸

バドミントンの試合結果・フォームスコア・勝率ランキング・練習セッションを記録する Next.js アプリケーションです。

## ローカル開発

`.env.local` を作成して環境変数を設定します：

```env
GOOGLE_SPREADSHEET_ID=your_spreadsheet_id
GOOGLE_SERVICE_ACCOUNT_KEY={"type":"service_account",...}
NEXT_PUBLIC_LIFF_ID=your_liff_id
```

開発サーバーを起動します：

```bash
npm ci
npm run dev
```

## Google Cloud Run へのデプロイ

本リポジトリは `output: "standalone"` とマルチステージ `Dockerfile` に対応しています。

### 必要な環境変数（Cloud Run の「変数とシークレット」）
- `GOOGLE_SPREADSHEET_ID`: 記録先 Google スプレッドシートの ID
- `GOOGLE_SERVICE_ACCOUNT_KEY`: サービスアカウントキーの JSON 文字列（※ Cloud Run の実行サービスアカウントに直接スプレッドシート編集権限を付与する場合は省略可能）
- `NEXT_PUBLIC_LIFF_ID`（または `LIFF_ID`）: LINE LIFF ID（実行時の環境変数として設定するだけで動作します）

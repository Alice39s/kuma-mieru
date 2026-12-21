<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Uptime Kuma 用ダッシュボード Kuma Mieru" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <strong><img src="docs/readme/languages/ja-active.svg" alt="日本語"></strong>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  Uptime Kuma の公開ステータスページにある監視項目ごとに、稼働率と応答時間を確認できます。<br>
  <a href="#クイックスタート">クイックスタート</a>　<a href="https://alice39s.github.io/kuma-mieru/ja/guides/faq/">よくある質問</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/ja/">ドキュメント&nbsp;↗</a></strong>
</p>

## 目的別ガイド（英語）

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/ja/configuration/uptime-kuma/"><img src="docs/readme/ja/connect.svg" width="268" alt="Uptime Kuma との連携。公開ステータスページの URL を取得します。"></a> 
  <a href="https://alice39s.github.io/kuma-mieru/ja/deploy/"><img src="docs/readme/ja/deploy.svg" width="268" alt="Docker またはホスティングサービスを使って Kuma Mieru をデプロイします。"></a> 
  <a href="https://alice39s.github.io/kuma-mieru/ja/configuration/environment/"><img src="docs/readme/ja/configure.svg" width="268" alt="環境変数でページのタイトルとアイコンを設定します。"></a>
</p>

## クイックスタート

グラフの時刻を実際のチェック時刻に合わせるため、Uptime Kuma の **Display Timezone** を **UTC+0** に設定します。`UPTIME_KUMA_URLS` に公開ステータスページの完全な URL を指定し、Docker をインストールしたマシンで次のコマンドを実行します。

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

[localhost:3883](http://localhost:3883) を開くと、各監視項目の状態を確認できます。複数のページを追加するには、`UPTIME_KUMA_URLS` に各 URL を `|` で区切って指定します。ページ ID は重複しないようにしてください。

[Docker Compose](https://alice39s.github.io/kuma-mieru/ja/deploy/docker/) · [イメージタグ](https://alice39s.github.io/kuma-mieru/ja/guides/versioning/) · [開発への参加](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![ドキュメントを読む](docs/readme/ja/docs.svg)](https://alice39s.github.io/kuma-mieru/ja/)

[![Crowdin 翻訳進捗](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-ja.svg)](https://crowdin.com/project/kuma-mieru)

<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Kuma Mieru，適用於 Uptime Kuma 的監控儀表板" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <strong><img src="docs/readme/languages/zh-HK-active.svg" alt="繁體中文"></strong>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  在 Uptime Kuma 的多個公開狀態頁面之間切換，查看各監控項目的可用率和延遲。<br>
  <a href="#快速入門">快速入門</a>　<a href="https://alice39s.github.io/kuma-mieru/zh-HK/guides/faq/">常見問題</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/zh-HK/">繁體中文文件&nbsp;↗</a></strong>
</p>

## 下一步

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/zh-HK/configuration/uptime-kuma/"><img src="docs/readme/zh-HK/connect.svg" width="268" alt="連接 Uptime Kuma，取得公開狀態頁面的網址。"></a> 
  <a href="https://alice39s.github.io/kuma-mieru/zh-HK/deploy/"><img src="docs/readme/zh-HK/deploy.svg" width="268" alt="部署 Kuma Mieru，選擇 Docker 或託管平台。"></a> 
  <a href="https://alice39s.github.io/kuma-mieru/zh-HK/configuration/environment/"><img src="docs/readme/zh-HK/configure.svg" width="268" alt="設定頁面標題和圖示，查看對應的環境變數。"></a>
</p>

## 快速入門

在 Uptime Kuma 將 **Display Timezone** 設為 **UTC+0**，以免圖表顯示的時間與實際檢查時間有偏差。將 `UPTIME_KUMA_URLS` 的值改為公開狀態頁面的完整網址，然後在已安裝 Docker 的電腦上執行以下指令。

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

開啟 [localhost:3883](http://localhost:3883) 查看監控項目。如要連接多個狀態頁面，請在 `UPTIME_KUMA_URLS` 中用 `|` 分隔各頁面的完整網址。每個狀態頁面的 ID 必須唯一。

[Docker Compose](https://alice39s.github.io/kuma-mieru/zh-HK/deploy/docker/) · [映像檔標籤](https://alice39s.github.io/kuma-mieru/zh-HK/guides/versioning/) · [參與開發](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![閱讀完整文件](docs/readme/zh-HK/docs.svg)](https://alice39s.github.io/kuma-mieru/zh-HK/)

[![Crowdin 翻譯即時進度](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-zh-HK.svg)](https://crowdin.com/project/kuma-mieru)

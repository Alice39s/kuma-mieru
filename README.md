<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Kuma Mieru, a dashboard for Uptime Kuma" width="1200">
</h1>

<p align="center">
  <strong><img src="docs/readme/languages/en-active.svg" alt="English"></strong>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  View uptime and latency for each monitor on your public Uptime Kuma status pages.<br>
  <a href="#quick-start">Quick start</a>　<a href="https://alice39s.github.io/kuma-mieru/en/guides/faq/">FAQ</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/en/">Documentation&nbsp;↗</a></strong>
</p>

## Where to go next

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/en/configuration/uptime-kuma/"><img src="docs/readme/en/connect.svg" width="268" alt="Connect Uptime Kuma. Get the URL of a public status page."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/en/deploy/"><img src="docs/readme/en/deploy.svg" width="268" alt="Deploy Kuma Mieru with Docker or a hosting provider."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/en/configuration/environment/"><img src="docs/readme/en/configure.svg" width="268" alt="Configure page titles and icons with environment variables."></a>
</p>

## Quick start

In Uptime Kuma, set **Display Timezone** to **UTC+0** so chart times match your checks. Replace the example URL in `UPTIME_KUMA_URLS` with the full URL of your public status page, then run the command on a machine with Docker installed.

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

Open [localhost:3883](http://localhost:3883) to view your dashboard. To add more pages, separate their URLs with `|` in `UPTIME_KUMA_URLS`. Each page needs a unique ID.

[Docker Compose](https://alice39s.github.io/kuma-mieru/en/deploy/docker/) · [Image tags](https://alice39s.github.io/kuma-mieru/en/guides/versioning/) · [Contributing](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![Read the documentation](docs/readme/en/docs.svg)](https://alice39s.github.io/kuma-mieru/en/)

[![Crowdin translation progress](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-en.svg)](https://crowdin.com/project/kuma-mieru)

[This project is tested with BrowserStack](https://www.browserstack.com/)

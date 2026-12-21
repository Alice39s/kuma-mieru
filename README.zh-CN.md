<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Kuma Mieru，适用于 Uptime Kuma 的监控仪表盘" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <strong><img src="docs/readme/languages/zh-CN-active.svg" alt="简体中文"></strong>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  在 Uptime Kuma 的多个公开状态页之间切换，查看各监控项的可用率和延迟。<br>
  <a href="#快速开始">快速开始</a>　<a href="https://alice39s.github.io/kuma-mieru/zh/guides/faq/">常见问题</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/zh/">中文文档&nbsp;↗</a></strong>
</p>

## 下一步

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/zh/configuration/uptime-kuma/"><img src="docs/readme/zh-CN/connect.svg" width="268" alt="接入 Uptime Kuma，获取公开状态页的网址。"></a> 
  <a href="https://alice39s.github.io/kuma-mieru/zh/deploy/"><img src="docs/readme/zh-CN/deploy.svg" width="268" alt="部署 Kuma Mieru，选择 Docker 或托管平台。"></a> 
  <a href="https://alice39s.github.io/kuma-mieru/zh/configuration/environment/"><img src="docs/readme/zh-CN/configure.svg" width="268" alt="配置页面标题和图标，查看对应的环境变量。"></a>
</p>

## 快速开始

在 Uptime Kuma 中将 **Display Timezone** 设为 **UTC+0**，以免图表显示的时间与实际检查时间有偏差。将 `UPTIME_KUMA_URLS` 的值替换为公开状态页的完整网址，然后在装有 Docker 的电脑上运行以下命令。

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

打开 [localhost:3883](http://localhost:3883) 查看监控项。要接入多个状态页，可以在 `UPTIME_KUMA_URLS` 中用 `|` 分隔各页的完整网址。每个状态页的 ID 必须唯一。

[Docker Compose](https://alice39s.github.io/kuma-mieru/zh/deploy/docker/) · [镜像标签](https://alice39s.github.io/kuma-mieru/zh/guides/versioning/) · [参与开发](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![阅读完整文档](docs/readme/zh-CN/docs.svg)](https://alice39s.github.io/kuma-mieru/zh/)

[![Crowdin 翻译实时进度](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-zh-CN.svg)](https://crowdin.com/project/kuma-mieru)

<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Kuma Mieru, панель мониторинга для Uptime Kuma" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <strong><img src="docs/readme/languages/ru-active.svg" alt="Русский"></strong>
</p>

<p align="center">
  Проверяйте доступность и задержку для каждого монитора на публичных страницах статуса Uptime Kuma.<br>
  <a href="#быстрый-старт">Быстрый старт</a>　<a href="https://alice39s.github.io/kuma-mieru/en/guides/faq/">Частые вопросы</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/en/">Документация на английском&nbsp;↗</a></strong>
</p>

## Что дальше

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/en/configuration/uptime-kuma/"><img src="docs/readme/ru/connect.svg" width="268" alt="Подключение к Uptime Kuma. Скопируйте адрес публичной страницы статуса."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/en/deploy/"><img src="docs/readme/ru/deploy.svg" width="268" alt="Развёртывание Kuma Mieru с помощью Docker или на хостинге."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/en/configuration/environment/"><img src="docs/readme/ru/configure.svg" width="268" alt="Настройка заголовков и значков страниц с помощью переменных окружения."></a>
</p>

## Быстрый старт

В настройках Uptime Kuma выберите **UTC+0** в поле **Display Timezone**, чтобы время на графиках совпадало со временем проверок. Скопируйте полный адрес публичной страницы статуса и вставьте его вместо адреса в примере ниже. Выполните команду на компьютере с установленным Docker.

```sh
PAGE='https://example.org/status/a'
docker run -d -p 3883:3000 \
  -e UPTIME_KUMA_URLS="$PAGE" \
  ghcr.io/alice39s/kuma-mieru:1
```

Откройте [localhost:3883](http://localhost:3883) и проверьте состояние мониторов. Чтобы добавить несколько страниц, перечислите их адреса в `UPTIME_KUMA_URLS` через `|`. У каждой страницы должен быть уникальный идентификатор.

[Docker Compose](https://alice39s.github.io/kuma-mieru/en/deploy/docker/) · [Теги образов Docker](https://alice39s.github.io/kuma-mieru/en/guides/versioning/) · [Участие в разработке](https://alice39s.github.io/kuma-mieru/en/development/) · [MPL-2.0](LICENSE)

[![Читать документацию на английском](docs/readme/ru/docs.svg)](https://alice39s.github.io/kuma-mieru/en/)

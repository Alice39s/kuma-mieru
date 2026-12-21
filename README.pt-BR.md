<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Kuma Mieru, um painel para o Uptime Kuma" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <strong><img src="docs/readme/languages/pt-BR-active.svg" alt="Português"></strong>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  Veja a disponibilidade e a latência de cada monitor nas suas páginas públicas de status do Uptime Kuma.<br>
  <a href="#início-rápido">Início rápido</a>　<a href="https://alice39s.github.io/kuma-mieru/pt-BR/guides/faq/">Perguntas frequentes</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/pt-BR/">Documentação em inglês&nbsp;↗</a></strong>
</p>

## Próximos passos

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/pt-BR/configuration/uptime-kuma/"><img src="docs/readme/pt-BR/connect.svg" width="268" alt="Conectar o Uptime Kuma. Copie a URL de uma página pública de status."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/pt-BR/deploy/"><img src="docs/readme/pt-BR/deploy.svg" width="268" alt="Implantar o Kuma Mieru com Docker ou em um serviço de hospedagem."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/pt-BR/configuration/environment/"><img src="docs/readme/pt-BR/configure.svg" width="268" alt="Configurar os títulos e ícones das páginas com variáveis de ambiente."></a>
</p>

## Início rápido

No Uptime Kuma, defina **Display Timezone** como **UTC+0** para que os horários nos gráficos coincidam com os das verificações. Substitua a URL de exemplo em `UPTIME_KUMA_URLS` pela URL completa da sua página pública de status e execute o comando em uma máquina com o Docker instalado.

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

Acesse [localhost:3883](http://localhost:3883) para verificar o status dos seus monitores. Para adicionar mais páginas, separe as URLs com `|` em `UPTIME_KUMA_URLS`. Cada página precisa de um ID exclusivo.

[Docker Compose](https://alice39s.github.io/kuma-mieru/pt-BR/deploy/docker/) · [Tags das imagens Docker](https://alice39s.github.io/kuma-mieru/pt-BR/guides/versioning/) · [Como contribuir](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![Ler a documentação em inglês](docs/readme/pt-BR/docs.svg)](https://alice39s.github.io/kuma-mieru/pt-BR/)

[![Progresso de tradução no Crowdin](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-pt-BR.svg)](https://crowdin.com/project/kuma-mieru)

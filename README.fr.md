<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Kuma Mieru, un tableau de bord pour Uptime Kuma" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <a href="README.ko.md"><img src="docs/readme/languages/ko.svg" alt="한국어"></a>
  <strong><img src="docs/readme/languages/fr-active.svg" alt="Français"></strong>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  Consultez le taux de disponibilité et la latence de chaque moniteur sur vos pages de statut publiques Uptime Kuma.<br>
  <a href="#démarrage-rapide">Démarrage rapide</a>　<a href="https://alice39s.github.io/kuma-mieru/fr/guides/faq/">FAQ</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/fr/">Documentation en anglais&nbsp;↗</a></strong>
</p>

## Pour aller plus loin

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/fr/configuration/uptime-kuma/"><img src="docs/readme/fr/connect.svg" width="268" alt="Connecter Uptime Kuma. Récupérez l’URL d’une page de statut publique."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/fr/deploy/"><img src="docs/readme/fr/deploy.svg" width="268" alt="Déployer Kuma Mieru avec Docker ou chez un hébergeur."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/fr/configuration/environment/"><img src="docs/readme/fr/configure.svg" width="268" alt="Configurer les titres et les icônes des pages à l’aide de variables d’environnement."></a>
</p>

## Démarrage rapide

Dans Uptime Kuma, réglez **Display Timezone** sur **UTC+0** pour que les heures affichées sur les graphiques correspondent à celles des vérifications. Remplacez l’URL d’exemple dans `UPTIME_KUMA_URLS` par l’URL complète de votre page de statut publique, puis exécutez la commande sur une machine équipée de Docker.

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

Ouvrez [localhost:3883](http://localhost:3883) pour vérifier l’état de vos moniteurs. Pour ajouter plusieurs pages, séparez leurs URL par `|` dans `UPTIME_KUMA_URLS`. Chaque page doit avoir un identifiant unique.

[Docker Compose](https://alice39s.github.io/kuma-mieru/fr/deploy/docker/) · [Tags des images Docker](https://alice39s.github.io/kuma-mieru/fr/guides/versioning/) · [Contribuer](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![Consulter la documentation en anglais](docs/readme/fr/docs.svg)](https://alice39s.github.io/kuma-mieru/fr/)

[![Progression des traductions sur Crowdin](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-fr.svg)](https://crowdin.com/project/kuma-mieru)

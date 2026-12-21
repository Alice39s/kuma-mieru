<h1 align="center">
  <img src="docs/readme/aurora.svg" alt="Uptime Kuma용 대시보드 Kuma Mieru" width="1200">
</h1>

<p align="center">
  <a href="README.md"><img src="docs/readme/languages/en.svg" alt="English"></a>
  <a href="README.zh-CN.md"><img src="docs/readme/languages/zh-CN.svg" alt="简体中文"></a>
  <a href="README.zh-HK.md"><img src="docs/readme/languages/zh-HK.svg" alt="繁體中文"></a>
  <a href="README.ja.md"><img src="docs/readme/languages/ja.svg" alt="日本語"></a>
  <strong><img src="docs/readme/languages/ko-active.svg" alt="한국어"></strong>
  <a href="README.fr.md"><img src="docs/readme/languages/fr.svg" alt="Français"></a>
  <a href="README.pt-BR.md"><img src="docs/readme/languages/pt-BR.svg" alt="Português"></a>
  <a href="README.ru.md"><img src="docs/readme/languages/ru.svg" alt="Русский"></a>
</p>

<p align="center">
  Uptime Kuma의 공개 상태 페이지에 표시되는 모니터별 가동률과 응답 시간을 확인할 수 있습니다.<br>
  <a href="#빠른-시작">빠른 시작</a>　<a href="https://alice39s.github.io/kuma-mieru/ko/guides/faq/">자주 묻는 질문</a>　<strong><a href="https://alice39s.github.io/kuma-mieru/ko/">문서&nbsp;↗</a></strong>
</p>

## 주제별 가이드(영어)

<p align="center">
  <a href="https://alice39s.github.io/kuma-mieru/ko/configuration/uptime-kuma/"><img src="docs/readme/ko/connect.svg" width="268" alt="Uptime Kuma 연결에 필요한 공개 상태 페이지 URL을 확인합니다."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/ko/deploy/"><img src="docs/readme/ko/deploy.svg" width="268" alt="Docker 또는 호스팅 서비스로 Kuma Mieru를 배포합니다."></a> 
  <a href="https://alice39s.github.io/kuma-mieru/ko/configuration/environment/"><img src="docs/readme/ko/configure.svg" width="268" alt="환경 변수로 페이지 제목과 아이콘을 설정합니다."></a>
</p>

## 빠른 시작

그래프에 표시되는 시각이 실제 점검 시각과 일치하도록 Uptime Kuma에서 **Display Timezone**을 **UTC+0**으로 설정합니다. `UPTIME_KUMA_URLS` 값을 공개 상태 페이지의 전체 URL로 바꾼 다음 Docker가 설치된 컴퓨터에서 아래 명령을 실행합니다.

```sh
docker run -d \
  -p 3883:3000 \
  -e UPTIME_KUMA_URLS="https://status.example.com/status/main" \
  ghcr.io/alice39s/kuma-mieru:1
```

[localhost:3883](http://localhost:3883)을 열면 각 모니터의 상태를 확인할 수 있습니다. 여러 페이지를 추가하려면 `UPTIME_KUMA_URLS`에 각 URL을 `|`로 구분해 입력합니다. 페이지마다 서로 다른 ID를 사용해야 합니다.

[Docker Compose](https://alice39s.github.io/kuma-mieru/ko/deploy/docker/) · [이미지 태그](https://alice39s.github.io/kuma-mieru/ko/guides/versioning/) · [개발에 참여하기](https://github.com/Alice39s/kuma-mieru/blob/main/CONTRIBUTING.md) · [MPL-2.0](LICENSE)

[![문서 읽기](docs/readme/ko/docs.svg)](https://alice39s.github.io/kuma-mieru/ko/)

[![Crowdin 번역 진행률](https://raw.githubusercontent.com/Alice39s/kuma-mieru/badges/crowdin-ko.svg)](https://crowdin.com/project/kuma-mieru)

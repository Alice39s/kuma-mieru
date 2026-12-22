import { ar } from '@fumadocs/language/ar';
import { de } from '@fumadocs/language/de';
import { es } from '@fumadocs/language/es';
import { fr } from '@fumadocs/language/fr';
import { hi } from '@fumadocs/language/hi';
import { ja } from '@fumadocs/language/ja';
import { ko } from '@fumadocs/language/ko';
import { pt } from '@fumadocs/language/pt';
import { ru } from '@fumadocs/language/ru';
import { zhCN } from '@fumadocs/language/zh-cn';
import { zhTW } from '@fumadocs/language/zh-tw';
import { uiTranslations } from 'fumadocs-ui/i18n';
import { i18n, localeNames, type Locale } from './i18n';

export const translations = i18n
  .translations()
  .extend(uiTranslations())
  .preset('zh', zhCN())
  .preset('zh-HK', zhTW())
  .preset('ja', ja())
  .preset('ko', ko())
  .preset('fr', fr())
  .preset('pt-BR', pt())
  .preset('ru', ru())
  .preset('es', es())
  .preset('hi', hi())
  .preset('ar', ar())
  .preset('de', de())
  .add({
    zh: { displayName: localeNames.zh },
    en: { displayName: localeNames.en },
    'zh-HK': { displayName: localeNames['zh-HK'] },
    ja: { displayName: localeNames.ja },
    ko: { displayName: localeNames.ko },
    fr: { displayName: localeNames.fr },
    'pt-BR': { displayName: localeNames['pt-BR'] },
    ru: { displayName: localeNames.ru },
    es: { displayName: localeNames.es },
    hi: { displayName: localeNames.hi },
    ar: { displayName: localeNames.ar },
    de: { displayName: localeNames.de },
  });

/** Words the site chrome needs beyond Fumadocs' own translations. */
export const siteText = {
  zh: {
    byline: '文档',
    repository: 'GitHub 仓库：Alice39s/kuma-mieru',
    star: '在 GitHub 上 Star',
    switchLanguage: '切换语言',
    theme: '主题',
    themeCurrent: '切换主题，当前：{theme}',
    themeLight: '浅色',
    themeDark: '深色',
    themeSystem: '跟随系统',
    pages: '目录',
    notFoundTitle: '页面不存在',
    notFoundBody: '链接可能已经失效，或者这一页换了位置。',
    backToDocs: '返回文档首页',
    chooseLanguage: '选择文档语言',
  },
  en: {
    byline: 'Docs',
    repository: 'GitHub repository: Alice39s/kuma-mieru',
    star: 'Star on GitHub',
    switchLanguage: 'Switch language',
    theme: 'Theme',
    themeCurrent: 'Change theme, current: {theme}',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    pages: 'Pages',
    notFoundTitle: 'Page not found',
    notFoundBody: 'The link may be outdated, or the page has moved.',
    backToDocs: 'Back to the docs',
    chooseLanguage: 'Choose a language',
  },
  'zh-HK': {
    byline: '文件',
    repository: 'GitHub 儲存庫：Alice39s/kuma-mieru',
    star: '在 GitHub 上 Star',
    switchLanguage: '切換語言',
    theme: '主題',
    themeCurrent: '切換主題，目前：{theme}',
    themeLight: '淺色',
    themeDark: '深色',
    themeSystem: '跟隨系統',
    pages: '目錄',
    notFoundTitle: '找不到頁面',
    notFoundBody: '連結可能已失效，或此頁面已移動。',
    backToDocs: '返回文件首頁',
    chooseLanguage: '選擇文件語言',
  },
  ja: {
    byline: 'ドキュメント',
    repository: 'GitHub リポジトリ: Alice39s/kuma-mieru',
    star: 'GitHub で Star',
    switchLanguage: '言語を切り替え',
    theme: 'テーマ',
    themeCurrent: 'テーマを切り替え（現在: {theme}）',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    themeSystem: 'システム',
    pages: '目次',
    notFoundTitle: 'ページが見つかりません',
    notFoundBody: 'リンクが無効になったか、ページが移動した可能性があります。',
    backToDocs: 'ドキュメントトップへ戻る',
    chooseLanguage: '言語を選択',
  },
  ko: {
    byline: '문서',
    repository: 'GitHub 저장소: Alice39s/kuma-mieru',
    star: 'GitHub에서 Star',
    switchLanguage: '언어 전환',
    theme: '테마',
    themeCurrent: '테마 전환, 현재: {theme}',
    themeLight: '라이트',
    themeDark: '다크',
    themeSystem: '시스템',
    pages: '목차',
    notFoundTitle: '페이지를 찾을 수 없습니다',
    notFoundBody: '링크가 만료되었거나 페이지 위치가 변경되었을 수 있습니다.',
    backToDocs: '문서 홈으로 돌아가기',
    chooseLanguage: '문서 언어 선택',
  },
  fr: {
    byline: 'Docs',
    repository: 'Dépôt GitHub : Alice39s/kuma-mieru',
    star: 'Mettre une étoile sur GitHub',
    switchLanguage: 'Changer de langue',
    theme: 'Thème',
    themeCurrent: 'Changer de thème, actuel : {theme}',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    themeSystem: 'Système',
    pages: 'Pages',
    notFoundTitle: 'Page introuvable',
    notFoundBody: 'Le lien est peut-être obsolète ou la page a été déplacée.',
    backToDocs: 'Retour à la documentation',
    chooseLanguage: 'Choisir une langue',
  },
  'pt-BR': {
    byline: 'Docs',
    repository: 'Repositório GitHub: Alice39s/kuma-mieru',
    star: 'Dar estrela no GitHub',
    switchLanguage: 'Alterar idioma',
    theme: 'Tema',
    themeCurrent: 'Alterar tema, atual: {theme}',
    themeLight: 'Claro',
    themeDark: 'Escuro',
    themeSystem: 'Sistema',
    pages: 'Páginas',
    notFoundTitle: 'Página não encontrada',
    notFoundBody: 'O link pode estar desatualizado ou a página foi movida.',
    backToDocs: 'Voltar para a documentação',
    chooseLanguage: 'Escolha um idioma',
  },
  ru: {
    byline: 'Документация',
    repository: 'Репозиторий GitHub: Alice39s/kuma-mieru',
    star: 'Поставить звезду на GitHub',
    switchLanguage: 'Сменить язык',
    theme: 'Тема',
    themeCurrent: 'Сменить тему, текущая: {theme}',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    themeSystem: 'Системная',
    pages: 'Разделы',
    notFoundTitle: 'Страница не найдена',
    notFoundBody: 'Ссылка устарела или страница была перемещена.',
    backToDocs: 'Вернуться к документации',
    chooseLanguage: 'Выберите язык',
  },
  es: {
    byline: 'Docs',
    repository: 'Repositorio de GitHub: Alice39s/kuma-mieru',
    star: 'Dar estrella en GitHub',
    switchLanguage: 'Cambiar idioma',
    theme: 'Tema',
    themeCurrent: 'Cambiar tema, actual: {theme}',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    themeSystem: 'Sistema',
    pages: 'Páginas',
    notFoundTitle: 'Página no encontrada',
    notFoundBody: 'El enlace puede estar desactualizado o la página se movió.',
    backToDocs: 'Volver a la documentación',
    chooseLanguage: 'Elegir idioma',
  },
  hi: {
    byline: 'Docs',
    repository: 'GitHub रिपॉज़िटरी: Alice39s/kuma-mieru',
    star: 'GitHub पर स्टार दें',
    switchLanguage: 'भाषा बदलें',
    theme: 'थीम',
    themeCurrent: 'थीम बदलें, वर्तमान: {theme}',
    themeLight: 'लाइट',
    themeDark: 'डार्क',
    themeSystem: 'सिस्टम',
    pages: 'पृष्ठ',
    notFoundTitle: 'पृष्ठ नहीं मिला',
    notFoundBody: 'लिंक पुराना हो सकता है या पृष्ठ स्थानांतरित हो गया है।',
    backToDocs: 'दस्तावेज़ पर वापस जाएँ',
    chooseLanguage: 'भाषा चुनें',
  },
  ar: {
    byline: 'Docs',
    repository: 'مستودع GitHub: Alice39s/kuma-mieru',
    star: 'إضافة نجمة على GitHub',
    switchLanguage: 'تغيير اللغة',
    theme: 'المظهر',
    themeCurrent: 'تغيير المظهر، الحالي: {theme}',
    themeLight: 'فاتح',
    themeDark: 'داكن',
    themeSystem: 'النظام',
    pages: 'الصفحات',
    notFoundTitle: 'الصفحة غير موجودة',
    notFoundBody: 'قد يكون الرابط قديمًا أو تم نقل الصفحة.',
    backToDocs: 'العودة إلى التوثيق',
    chooseLanguage: 'اختر اللغة',
  },
  de: {
    byline: 'Doku',
    repository: 'GitHub-Repository: Alice39s/kuma-mieru',
    star: 'Auf GitHub mit Stern markieren',
    switchLanguage: 'Sprache wechseln',
    theme: 'Theme',
    themeCurrent: 'Theme wechseln, aktuell: {theme}',
    themeLight: 'Hell',
    themeDark: 'Dunkel',
    themeSystem: 'System',
    pages: 'Seiten',
    notFoundTitle: 'Seite nicht gefunden',
    notFoundBody: 'Der Link ist möglicherweise veraltet oder die Seite wurde verschoben.',
    backToDocs: 'Zurück zur Dokumentation',
    chooseLanguage: 'Sprache wählen',
  },
} satisfies Record<Locale, Record<string, string>>;

interface UntranslatedNotice {
  title: string;
  bodyBefore: string;
  linkText: string;
  bodyAfter: string;
}

export const untranslatedNotice: Partial<Record<Locale, UntranslatedNotice>> = {
  fr: {
    title: 'Traduction en français non disponible',
    bodyBefore:
      'Cette page est actuellement affichée en anglais. Pour contribuer à la traduction française, consultez ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '.',
  },
  'pt-BR': {
    title: 'Tradução para português (Brasil) indisponível',
    bodyBefore:
      'Esta página está sendo exibida em inglês no momento. Para contribuir com a tradução em português, consulte ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '.',
  },
  ru: {
    title: 'Перевод на русский язык недоступен',
    bodyBefore:
      'Эта страница сейчас отображается на английском языке. Чтобы помочь с переводом на русский, откройте ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '.',
  },
  es: {
    title: 'Traducción al español aún no disponible',
    bodyBefore:
      'Esta página se muestra actualmente en inglés. Para ayudar a traducirla en Crowdin, consulta ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '.',
  },
  hi: {
    title: 'हिन्दी अनुवाद अभी उपलब्ध नहीं है',
    bodyBefore: 'यह पृष्ठ वर्तमान में अंग्रेज़ी में दिखाया जा रहा है। Crowdin पर अनुवाद में योगदान देने के लिए देखें ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '।',
  },
  ar: {
    title: 'الترجمة العربية غير متوفرة بعد',
    bodyBefore: 'تُعرض هذه الصفحة حاليًا باللغة الإنجليزية. للمساهمة في الترجمة عبر Crowdin، راجع ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '.',
  },
  de: {
    title: 'Deutsche Übersetzung noch nicht verfügbar',
    bodyBefore:
      'Diese Seite wird derzeit auf Englisch angezeigt. Hinweise zur Übersetzung über Crowdin findest du in ',
    linkText: 'CONTRIBUTING.md',
    bodyAfter: '.',
  },
};

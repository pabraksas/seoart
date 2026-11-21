/**
 * Тексты интерфейса. Единственное место, где живут строки: страницы берут их
 * отсюда и не пишут ничего прямо в JSX. Следующий шаг превратит этот файл в
 * словари en/ru с тем же набором полей.
 *
 * Названия тарифов и лимиты — стартовая гипотеза из docs/design/mvp-design.md
 * (раздел 9 «Кредиты, тарифы, оплата»), меняются без релиза.
 */

/** Одна карточка тарифа на странице /pricing. */
export type PlanCopy = {
  /** Название тарифа: Free, Starter, Growth. */
  readonly name: string;
  /** Цена как строка, чтобы форматирование валюты не зависело от локали. */
  readonly price: string;
  /** Период оплаты рядом с ценой. */
  readonly period: string;
  /** Лимит статей за период, уже со склонением. */
  readonly articles: string;
  /** Лимит проектов, уже со склонением. */
  readonly projects: string;
  /** Подпись кнопки-ссылки в карточке. */
  readonly cta: string;
  /** Рекомендуемый тариф: его подсвечиваем рамкой. */
  readonly highlighted: boolean;
};

/** Один шаг блока «как это работает» на лендинге. */
export type StepCopy = {
  readonly title: string;
  readonly text: string;
};

/** Юридическая страница: заголовок, подзаголовок и абзацы-заглушки. */
export type LegalPageCopy = {
  readonly heading: string;
  readonly lead: string;
  readonly paragraphs: readonly string[];
};

export const copy = {
  meta: {
    title: 'SEObot — the AI agent that runs your SEO blog',
    description:
      'Point the agent at your site: it crawls the pages, builds a content plan and writes SEO articles you publish through the API.',
  },

  product: {
    name: 'SEObot',
  },

  nav: {
    home: 'Home',
    pricing: 'Pricing',
  },

  home: {
    heading: 'Your SEO blog runs itself',
    subheading:
      'Give the agent one URL. It studies your site, decides which topics deserve an article and writes them — you take the finished text through the API.',
    cta: 'See pricing',
    howItWorksHeading: 'How it works',
    steps: [
      {
        title: '1. Crawl the site',
        text: 'The agent walks through your pages, learns what you offer, which words you use and where the gaps are.',
      },
      {
        title: '2. Content plan',
        text: 'Ideas and keywords become an ordered plan: which article answers which question, and in what order to publish it.',
      },
      {
        title: '3. Articles through the API',
        text: 'Finished articles come back with a slug, headings, tables and internal links. Pull them over REST and publish where you like.',
      },
    ] satisfies readonly StepCopy[],
  },

  pricing: {
    heading: 'Pricing',
    subheading:
      'Every plan starts with a free trial — one article, no card. A generation spends one credit; a failed run gives it back.',
    note: 'Prices and limits are a starting hypothesis and may change without a release.',
    articlesLabel: 'Articles',
    projectsLabel: 'Projects',
    plans: [
      {
        name: 'Free',
        price: '$0',
        period: '/ month',
        articles: '1 article',
        projects: '1 project',
        cta: 'Start free',
        highlighted: false,
      },
      {
        name: 'Starter',
        price: '$49',
        period: '/ month',
        articles: '30 articles',
        projects: '1 project',
        cta: 'Choose Starter',
        highlighted: true,
      },
      {
        name: 'Growth',
        price: '$99',
        period: '/ month',
        articles: '100 articles',
        projects: '3 projects',
        cta: 'Choose Growth',
        highlighted: false,
      },
    ] satisfies readonly PlanCopy[],
  },

  terms: {
    heading: 'Terms of service',
    lead: 'Plain-language draft. This page is a placeholder: the legal text is written before the first paying customer.',
    paragraphs: [
      'You sign up for an account, pick a plan and get a monthly credit balance. Starting an article generation spends one credit; a generation that fails returns it. Credits do not roll over between periods.',
      'You keep ownership of the content you publish and are responsible for what your site publishes. Automated generations are filtered, but the final call to publish is yours.',
      'We may change prices and limits with notice, and may suspend an account that abuses the service — mass sign-ups, scraping beyond the agreed limits, or content that breaks the law.',
    ],
  },

  privacy: {
    heading: 'Privacy policy',
    lead: 'Plain-language draft. This page is a placeholder: the legal text is written before the first paying customer.',
    paragraphs: [
      'We store what the service needs to run: your email, the sites you add, the content plans and articles they generate, and billing records from our payment provider.',
      'Crawled pages and generated drafts are processed by third-party language models on our behalf. We do not sell your data and do not use it to train other customers’ content.',
      'You can export or delete a project at any time; deleting an account removes its content apart from records we must keep by law, such as invoices.',
    ],
  },

  footer: {
    rights: '© 2026 SEObot. All rights reserved.',
    terms: 'Terms',
    privacy: 'Privacy',
  },
};

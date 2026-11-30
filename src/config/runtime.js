// Признаки окружения для GitHub Pages и локального HTTPS-стенда.
export const IS_GITHUB_PAGES = /\.github\.io$/i.test(window.location.hostname)

// На GitHub Pages нет бэкенда: приложение обязано работать только на mock.
// VITE_MOCK_ONLY=true задаётся в GitHub Actions, но подстраховываемся и по хосту.
export const MOCK_ONLY =
  import.meta.env.VITE_MOCK_ONLY === 'true' || IS_GITHUB_PAGES

export const IS_PRODUCTION = import.meta.env.PROD

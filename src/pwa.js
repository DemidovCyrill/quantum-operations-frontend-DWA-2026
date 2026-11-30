import { IS_PRODUCTION } from './config/runtime'

// Регистрируем service worker только в production-сборке:
// GitHub Pages и HTTPS-стенд работают по HTTPS, где PWA разрешён.
export function registerServiceWorker() {
  if (!IS_PRODUCTION || !('serviceWorker' in navigator)) return

  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL || '/'
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .catch((error) => console.warn('Service worker не зарегистрирован:', error))
  })
}

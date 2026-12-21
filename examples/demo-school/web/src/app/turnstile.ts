import type { Captcha } from './captcha.tsx';

/** The part of the script of Turnstile that the pages use. */
interface TurnstileApi {
  render(container: HTMLElement, options: Readonly<Record<string, unknown>>): string | undefined;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Cloudflare allows no copy of this script, and "explicit" lets the page choose when a widget shows.
const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

// The least width of a flexible widget; a narrower place, as on a small phone, gets the compact one.
const flexibleWidthPx = 300;

/** The captcha of Cloudflare Turnstile. Its script loads with the first widget, not with the pages. */
export function createTurnstile(siteKey: string): Captcha {
  let loading: Promise<TurnstileApi> | undefined;
  return {
    show: (container, { onToken, onUnavailable }) => {
      let remove = () => {};
      let isRemoved = false;
      loading ??= loadTurnstile();
      loading
        .then((turnstile) => {
          if (isRemoved) {
            return;
          }
          const widgetId = turnstile.render(container, {
            sitekey: siteKey,
            size: container.clientWidth < flexibleWidthPx ? 'compact' : 'flexible',
            theme: 'light',
            language: 'vi',
            'response-field': false,
            callback: onToken,
            // Turnstile then gets a new token by itself.
            'expired-callback': () => onToken(undefined),
          });
          if (widgetId !== undefined) {
            remove = () => turnstile.remove(widgetId);
          }
        })
        .catch(onUnavailable);
      return () => {
        isRemoved = true;
        remove();
      };
    },
  };
}

function loadTurnstile(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('The script of Turnstile did not load'));
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.addEventListener('load', () => (window.turnstile === undefined ? fail() : resolve(window.turnstile)));
    script.addEventListener('error', fail);
    document.head.append(script);
  });
}

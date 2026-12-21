import type { Captcha, CaptchaEvents } from '../app/captcha.tsx';

/** A captcha written by hand for page tests: each widget it shows gives the next token, unless it is unavailable. */
export class FakeCaptcha implements Captcha {
  isUnavailable = false;
  #widgetsShown = 0;

  show(container: HTMLElement, { onToken, onUnavailable }: CaptchaEvents): () => void {
    if (this.isUnavailable) {
      onUnavailable();
      return () => {};
    }
    this.#widgetsShown += 1;
    container.textContent = `Ô xác minh ${this.#widgetsShown}`;
    onToken(`token-${this.#widgetsShown}`);
    return () => {
      container.textContent = '';
    };
  }
}

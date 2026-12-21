import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

/** What a captcha tells the form that shows it. */
export interface CaptchaEvents {
  /** The visitor passed and got a token, or the token expired and there is none until the next call. */
  readonly onToken: (token: string | undefined) => void;
  /** The captcha cannot show, so no token will come. */
  readonly onUnavailable: () => void;
}

/** A captcha that a form can show; `turnstile.ts` holds the real one. */
export interface Captcha {
  /** Shows a widget in `container`, and returns the function that removes it. */
  show(container: HTMLElement, events: CaptchaEvents): () => void;
}

const CaptchaContext = createContext<Captcha | undefined>(undefined);

/** Gives the sign-in form its captcha, or none, which turns the captcha off. */
export function CaptchaProvider({
  captcha,
  children,
}: {
  readonly captcha: Captcha | undefined;
  readonly children: ReactNode;
}) {
  return <CaptchaContext value={captcha}>{children}</CaptchaContext>;
}

/** The widget of the captcha, or nothing while the captcha is off. A new `key` replaces it with a fresh one. */
export function CaptchaField({ onToken }: { readonly onToken: CaptchaEvents['onToken'] }) {
  const captcha = useContext(CaptchaContext);
  const container = useRef<HTMLDivElement>(null);
  const [isUnavailable, setIsUnavailable] = useState(false);
  useEffect(() => {
    if (captcha === undefined || container.current === null) {
      return;
    }
    return captcha.show(container.current, { onToken, onUnavailable: () => setIsUnavailable(true) });
  }, [captcha, onToken]);
  if (captcha === undefined) {
    return null;
  }
  return (
    <>
      <div ref={container} className="captcha" />
      {isUnavailable && (
        <p role="alert">Không tải được ô xác minh của Cloudflare. Tắt phần chặn quảng cáo rồi tải lại trang.</p>
      )}
    </>
  );
}

import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

/**
 * A button with the name of the student that shows and hides what they can do with their account. Its items are plain
 * links and buttons, reached with Tab, so it does not claim the role of a menu, which promises the arrow keys.
 */
export function AccountMenu({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const account = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const items = useRef<HTMLDivElement>(null);
  const itemsId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !account.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeFromInside = () => {
      setOpen(false);
      // The item that had the focus is hidden now, and the focus would start again at the top of the page.
      toggle.current?.focus();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeFromInside();
      }
    };
    // An item may open another page, which keeps the header and this menu in place.
    const closeOnChoice = (event: MouseEvent) => {
      if (event.target instanceof Node && items.current?.contains(event.target)) {
        closeFromInside();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    // Tab past the last item moves the focus on to the page.
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('click', closeOnChoice);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('click', closeOnChoice);
    };
  }, [open]);

  return (
    <div ref={account} className="account">
      <button
        ref={toggle}
        type="button"
        className="account-toggle"
        aria-expanded={open}
        aria-controls={itemsId}
        onClick={() => setOpen(!open)}
      >
        {name}
      </button>
      <div ref={items} id={itemsId} className="account-items" hidden={!open}>
        {children}
      </div>
    </div>
  );
}

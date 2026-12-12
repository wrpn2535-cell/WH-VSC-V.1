import type { FormVariant } from '../types.ts';

export type PrintVariant = FormVariant | 'sticker' | 'manual';

export function triggerFmPrint(variant: PrintVariant): void {
  const styleId = 'fm-wh-002-page-orientation';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  const pageSize =
    variant === 'sticker'
      ? '6.5cm 5.7cm'
      : variant === 'short'
      ? 'A5 landscape'
      : 'A4 portrait';
  const pageMargin = variant === 'manual' ? '10mm' : '0';
  styleEl.textContent = `
    @page {
      size: ${pageSize};
      margin: ${pageMargin};
    }
  `;
  setTimeout(() => {
    window.print();
  }, 60);
}

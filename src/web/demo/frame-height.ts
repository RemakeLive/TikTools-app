import { demoLimits } from './contract.ts';

/** Return only the bounded logical height. The parent cannot inspect the sandbox DOM. */
export function measureFrameHeight(): number | undefined {
  const content = document.querySelector('.app-layout__content');
  if (!content) return undefined;
  const top = content.getBoundingClientRect().top;
  const list = document.querySelector('.live-stage__cards, .live-feed [role="list"]');
  let natural = list ? list.getBoundingClientRect().bottom - top + 24 : 0;
  if (!natural) {
    let bottom = 0;
    for (const element of content.querySelectorAll('*')) {
      if (element.children.length) continue;
      const rect = element.getBoundingClientRect();
      if (rect.height > 0 && rect.height < 160) bottom = Math.max(bottom, rect.bottom);
    }
    natural = bottom - top + 48;
  }
  const chrome = (document.querySelector('.app-menu-bar')?.getBoundingClientRect().height ?? 0)
    + (document.querySelector('.app-status-bar')?.getBoundingClientRect().height ?? 0);
  const height = Math.ceil(natural + chrome);
  return Math.max(demoLimits.minFrameHeight, Math.min(demoLimits.maxFrameHeight, height));
}

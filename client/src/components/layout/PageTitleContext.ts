import { createContext } from 'react';

/** The header slot a page's h1 is portalled into; `null` (no shell) = h1 stays in the page. */
export const PageTitleContext = createContext<HTMLElement | null>(null);

import { createContext } from 'react';

/** The header slot a page's h1 is portalled into on desktop; `null` (phone) = h1 stays in the page. */
export const PageTitleContext = createContext<HTMLElement | null>(null);

import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest runs without globals, so Testing Library can't unmount between tests by itself.
afterEach(cleanup);

// Full runs on a loaded machine make findBy*/waitFor miss the 1000 ms default.
configure({ asyncUtilTimeout: 10_000 });

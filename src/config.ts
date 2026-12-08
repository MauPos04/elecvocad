/**
 * Product identity in one place (approved name). APP_ID prefixes local storage keys,
 * the project file format and the test hook; package.json and README carry the name too.
 */
export const APP_NAME = 'Elecvocad';
export const APP_ID = 'elecvocad';
export const APP_VERSION = '1.10.0';
/**
 * Test/QA hooks (`window.__elecvocad`, `window.__elecvocadCircuits`): only in the dev server (used by the
 * e2e suite) or in a build made with VITE_TEST_HOOKS=1. Production builds do not expose app internals.
 */
export const TEST_HOOKS = import.meta.env.DEV || import.meta.env.VITE_TEST_HOOKS === '1';

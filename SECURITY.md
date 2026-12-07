# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | ✅ |
| < 1.0 | ❌ |

Security fixes are released as 1.0.x patch versions from the `master` branch.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Use GitHub private vulnerability reporting: open the repository on GitHub, go to **Security → Report a vulnerability**, and describe the issue, the affected version or commit, and the steps to reproduce it. Only the maintainers can see the report. We aim to acknowledge reports within 7 days and to agree on a disclosure date with you once a fix is ready.

If private reporting is unavailable, open a minimal public issue that says you have a security report (without details) and ask a maintainer to contact you privately.

## Scope

Elecvocad is a static web app with no backend: projects stay in the browser (localStorage / IndexedDB) and the app makes no network requests with user data. Relevant reports include, for example:

- script injection through project files (`.elecvocad.json`), imported STL/OBJ/SVG, `.hex` firmware, sketches or block programs;
- ways around the production Content-Security-Policy (`script-src 'self' 'wasm-unsafe-eval'`);
- secrets or personal data committed to the repository or its history;
- vulnerable dependencies that are reachable from the shipped bundle.

Out of scope: issues that need a compromised browser or device, self-XSS that requires pasting code into the developer console, and findings in development-only tooling that is not part of the published site.

Thank you for helping keep Elecvocad and its users safe.

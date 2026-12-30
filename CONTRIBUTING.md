# Contributing

1. Read [ARCHITECTURE.md](ARCHITECTURE.md), and set up Blood as in [DEVELOPMENT.md](DEVELOPMENT.md). For anything larger than a correction, open an issue first.
2. Write application code in Blood. Another language in the running application needs the project owner's approval first. The dashboard's JavaScript only shows what the server answers; whatever has to be computed belongs in Blood.
3. Search before writing a helper: `blood pkg search <word>` and `blood map --sig 'std.*<word>*'`. Don't guess an API.
4. Mark new items `pub` or `priv`. Put tests in a sibling `*_tests.blood` file, or inline for a small module.
5. After changing `web/`, pack it and run the browser test. Put text into a page with `h()` from `dom.js`, never as HTML.
6. Run the finish checks in [DEVELOPMENT.md](DEVELOPMENT.md#daily-commands). Report a result only if you ran it. GitHub Actions runs them again.
7. If a change is meant to make something faster, measure before and after, and name both numbers.
8. Update the changelog and any document your change affects.

Never commit credentials, personal data or real logs. Test logs must be invented. Report security problems as [SECURITY.md](SECURITY.md) says, not in an issue.

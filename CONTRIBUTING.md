# Contributing

1. Read [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/PROGRESS.md](docs/PROGRESS.md). Work stays inside the current phase.
2. Write application code in Blood. Another language in the running application needs the project owner's approval first. The dashboard's JavaScript only shows what the server answers; whatever has to be computed belongs in Blood.
3. Search before writing a helper: `blood pkg search <word>` and `blood map --sig 'std.*<word>*'`. Don't guess an API.
4. Mark new items `pub` or `priv`. Put tests in a sibling `*_tests.blood` file, or inline for a small module.
5. After changing `web/`, pack it and run the browser test. Put text into a page with `h()` from `dom.js`, never as HTML.
6. Run the finish checks in [DEVELOPMENT.md](DEVELOPMENT.md#daily-commands). Report a result only if you ran it.
7. Update the changelog, the progress record and any document your change affects.

Never commit credentials, personal data or real logs. Test logs must be invented.

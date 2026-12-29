# The dashboard

`logforge serve` has a dashboard at `http://127.0.0.1:8471/`. It shows what is in the [database](DATABASE.md) and stores more. Everything it needs is a part of the program.

```sh
logforge import old.log
logforge serve --watch app.log
```

![Overview of one day of an invented shop](images/overview.png)

## Pages

| Page | What it is for |
|---|---|
| **Overview** | Counts, share of errors, entries over time, most frequent errors, severities, services, unusual periods and what was stored last |
| **Explorer** | Search and filters, all entries in pages, one entry in full, export |
| **Errors** | Errors over time, bursts, and groups of similar errors with their trend. A group opens to show when it occurred and to lead to its entries |
| **Live** | Counters and entries since you opened the page, the state of watched files, and the latest errors. **Pause** stops the list while the counters go on |
| **Datasets** | Upload logs, import them from the server's folder, see what is stored, delete it, and choose two datasets to compare |
| **Reports** | Save an analysis under a name, read it again later, export it, and compare two datasets |

The bar at the top chooses a dataset and a period for Overview, Explorer, Errors and new reports.

- **Drag across a chart** to look at a part of the time. "Show everything" and "Show all" lead back.
- **The address holds the view**, with every filter. Bookmark it, or use the browser's Back button.
- **Times are UTC**, as in every other part of LogForge.
- **Under each chart** there is the same as a table.
- **Unusual periods** have a white line above them in a chart. Overview marks bursts of errors and sudden silence, but not every rise of traffic in the morning.

![Explorer with one entry open](images/explorer.png)

## Keys

| Key | Action |
|---|---|
| `/` | Go to the search |
| Up, Down | Move between entries in the explorer |
| Enter | Open the entry |
| Esc | Close the entry or a menu |

## How it works

The pages are HTML, CSS and JavaScript without a framework or a build step. They only ask the [HTTP API](API.md) and show what it answers. Every number is counted by the engine in Blood, also those in the charts. The JavaScript only turns counts into shares and lengths, and on Live subtracts the totals from when you opened the page.

| File in `web/` | Contents |
|---|---|
| `index.html` | The frame: navigation, state of the connection |
| `assets/css/app.css` | The whole look, with all colours at the top |
| `assets/js/main.js`, `route.js`, `scope.js` | Which page is shown, addresses, the bar at the top |
| `assets/js/api.js`, `load.js`, `live.js` | Requests, loading and error states, the event stream |
| `assets/js/charts.js`, `parts.js`, `dom.js`, `format.js` | Charts and pieces that several pages use |
| `assets/js/pages/` | One file for each page |
| `assets/vendor/` | Chart.js 4.6.3, unchanged from npm |
| `packed.blood` | All of these in one Blood file, made by a command |

**Changing it.** Edit the files, run `./build/logforge-bench pack`, and build `logforge` again. A test fails when the packed file is older than the others. The [browser test](../DEVELOPMENT.md#test-the-dashboard) takes the files from the folder with `--disk`, so trying a change needs no build.

**Requests.** Typing waits 0.3 seconds before it searches, and a new request ends the one it replaces. New entries refresh a page at most every 5 seconds, and less often when an analysis takes long. A page in the background gives up its event stream after 30 seconds, except Live.

**Large databases.** The explorer reads pages of 50 to 200 entries. Above 300,000 stored entries it counts the matches only when you ask, because that reads them all. With a million entries, Overview took 1.4 seconds the first time and 0.06 seconds after that. The live list keeps 300 entries, and says how many it left out.

**Safety.** Text from logs is only ever inserted as text. The browser also enforces this: the pages allow no scripts but their own files, no HTML from strings, and no address but the server's. They load nothing from the internet. [Security](API.md#security) describes the rest.

## Limits

- An export has at most a million entries, and the page says so when there are more. `logforge export --stored` has no such limit.
- A search that takes longer than two seconds goes on by itself up to four times. Then the page asks.
- Times cannot be shown in another zone.
- There is only a dark design.

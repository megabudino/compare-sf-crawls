# compare-sf-crawls

Compare two [Screaming Frog](https://www.screamingfrog.co.uk/seo-spider/) crawl CSV exports and generate a Markdown report highlighting status code differences between environments (e.g. live vs staging).

## Features

- Zero dependencies — uses only Node.js built-ins
- Parses Screaming Frog CSV exports (supports both Italian and English column headers)
- Matches pages by URL path across different domains
- Generates a detailed Markdown report with:
  - Summary statistics
  - Page-by-page status code comparison
  - Pages unique to each crawl
  - Status code discrepancies

## Usage

```bash
node compare-sf-crawls.js <live.csv> <staging.csv> [output.md]
```

### Arguments

| Argument     | Required | Description                                      |
| ------------ | -------- | ------------------------------------------------ |
| `live.csv`   | Yes      | CSV export from the first crawl (e.g. live site)  |
| `staging.csv`| Yes      | CSV export from the second crawl (e.g. staging)   |
| `output.md`  | No       | Output file path (default: `report-confronto.md`) |

### Example

```bash
node compare-sf-crawls.js live.csv staging.csv report.md
```

## License

[MIT](LICENSE)

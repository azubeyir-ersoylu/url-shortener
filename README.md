# URL Shortener

[![CI](https://github.com/azubeyir-ersoylu/url-shortener/actions/workflows/ci.yml/badge.svg)](https://github.com/azubeyir-ersoylu/url-shortener/actions/workflows/ci.yml)

A small, production-minded URL shortener: a REST API built with **Express 5** and **SQLite**, plus a dark-themed single-page web UI. Create short links (random or custom aliases), redirect visitors, and track how often each link is clicked.

![Screenshot of the web UI](docs/screenshot.png)

## Features

- **Short links** with random 7-character base62 codes (`crypto.randomInt`) or custom aliases
- **Click tracking**: click count and last-click time, updated with a single atomic SQL `UPDATE`
- **302 redirects** so browsers don't cache the redirect and every click is counted
- **Validation**: only `http`/`https` URLs, max 2048 characters, no links back to the service itself, reserved aliases blocked
- **Security**: `helmet` headers (incl. Content-Security-Policy), rate limiting on link creation, prepared SQL statements only, XSS-safe UI (no `innerHTML`)
- **Consistent errors**: every error is returned as `{ "error": { "code", "message" } }`; no stack traces leak to clients
- **Pagination** for the link list
- **Tests**: 60 tests with Node's built-in test runner and `supertest`, each using an in-memory database
- **CI** with GitHub Actions

## Tech stack

| Part      | Choice                                                          |
| --------- | --------------------------------------------------------------- |
| Runtime   | Node.js ≥ 22 (ES modules)                                       |
| Framework | Express 5                                                       |
| Database  | SQLite via [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) |
| Security  | helmet, express-rate-limit                                      |
| Tests     | `node:test` + supertest                                         |

## Getting started

```bash
git clone https://github.com/azubeyir-ersoylu/url-shortener.git
cd url-shortener
npm install
npm start          # or: npm run dev  (restarts on file changes)
```

Open <http://localhost:3000>. The SQLite database is created automatically at `./data/links.db`.

Run the tests:

```bash
npm test
```

## Configuration

All settings come from environment variables. A `.env` file is **optional**: copy `.env.example` to `.env` to use one; without it the defaults below apply.

| Variable         | Default                 | Description                                           |
| ---------------- | ----------------------- | ----------------------------------------------------- |
| `PORT`           | `3000`                  | Port the HTTP server listens on                       |
| `BASE_URL`       | `http://localhost:3000` | Public base URL used to build `shortUrl`              |
| `DB_PATH`        | `./data/links.db`       | SQLite database file (folder is created if missing)   |
| `RATE_LIMIT_MAX` | `50`                    | Max links one IP can create per 15 minutes            |

## API

| Method   | Path                              | Description                          | Success             |
| -------- | --------------------------------- | ------------------------------------ | ------------------- |
| `POST`   | `/api/links`                      | Create a short link                  | `201` link          |
| `GET`    | `/api/links?page=1&limit=20`      | List links, newest first             | `200` page          |
| `GET`    | `/api/links/:code`                | Get stats for one link               | `200` link          |
| `DELETE` | `/api/links/:code`                | Delete a link                        | `204` no content    |
| `GET`    | `/:code`                          | Redirect to the target URL (+1 click) | `302` redirect     |
| `GET`    | `/health`                         | Health check                         | `200 {"status":"ok"}` |

**Create request body**

```json
{ "url": "https://example.com/some/long/path", "alias": "my-link" }
```

`alias` is optional: 3–30 characters, letters, digits, `-` and `_`, case-sensitive. Reserved words (`api`, `health`, `index`, `static`, `public`, `admin`) are not allowed. Submitting the same URL twice creates two different codes.

**Link object**

```json
{
  "code": "my-link",
  "shortUrl": "http://localhost:3000/my-link",
  "url": "https://example.com/some/long/path",
  "clicks": 3,
  "createdAt": "2026-12-02T13:58:38.646Z",
  "lastClickedAt": "2026-12-02T13:58:46.782Z"
}
```

`lastClickedAt` is only included when reading links (not in the `201` response). The list endpoint returns `{ "items": [...], "page": 1, "limit": 20, "total": 42 }`; `page` must be ≥ 1 and `limit` between 1 and 100.

**Errors**

```json
{ "error": { "code": "INVALID_URL", "message": "Only http and https URLs are allowed" } }
```

| Status | Code                                                     | When                                       |
| ------ | -------------------------------------------------------- | ------------------------------------------ |
| 400    | `INVALID_URL`, `INVALID_ALIAS`, `ALIAS_RESERVED`         | Invalid or missing fields                  |
| 400    | `INVALID_JSON`, `INVALID_BODY`                           | Malformed JSON / body is not an object     |
| 400    | `INVALID_PAGINATION`                                     | Bad `page` or `limit`                      |
| 404    | `NOT_FOUND`                                              | Unknown code or route (HTML page for `/:code`) |
| 409    | `ALIAS_TAKEN`                                            | Alias already in use                       |
| 413    | `PAYLOAD_TOO_LARGE`                                      | Body over 10 kB                            |
| 429    | `RATE_LIMITED`                                           | Too many links created                     |
| 500    | `INTERNAL_ERROR`                                         | Unexpected server error                    |

## Example requests

### Linux / macOS (curl)

```bash
# Create a short link
curl -X POST http://localhost:3000/api/links \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/very/long/path", "alias": "demo"}'

# Follow the redirect (shows the 302 and Location header)
curl -i http://localhost:3000/demo

# Stats for one link
curl http://localhost:3000/api/links/demo

# List links
curl "http://localhost:3000/api/links?page=1&limit=10"

# Delete a link
curl -X DELETE http://localhost:3000/api/links/demo
```

### Windows (PowerShell)

```powershell
# Create a short link
$body = @{ url = 'https://example.com/very/long/path'; alias = 'demo' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/links `
  -ContentType 'application/json' -Body $body

# Stats for one link
Invoke-RestMethod http://localhost:3000/api/links/demo

# List links
Invoke-RestMethod 'http://localhost:3000/api/links?page=1&limit=10'

# Delete a link
Invoke-RestMethod -Method Delete http://localhost:3000/api/links/demo
```

To read the error body of a failed request in Windows PowerShell 5.1:

```powershell
try {
  Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/links `
    -ContentType 'application/json' -Body '{"url":"ftp://example.com"}'
} catch { $_.ErrorDetails.Message }
```

## Project structure

```
url-shortener/
├── .github/workflows/ci.yml   # GitHub Actions: npm ci + npm test
├── docs/screenshot.png
├── public/                    # Static web UI (no inline scripts/styles, CSP-friendly)
│   ├── index.html
│   ├── app.js
│   ├── style.css
│   └── favicon.svg
├── src/
│   ├── app.js                 # createApp(options): builds the Express app, no listen()
│   ├── server.js              # Reads config, starts HTTP server, graceful shutdown
│   ├── config.js              # Environment variables + optional .env
│   ├── db.js                  # SQLite schema and prepared statements
│   ├── middleware/
│   │   ├── errorHandler.js    # 404 + central error handler
│   │   └── rateLimit.js       # Rate limiter for POST /api/links
│   ├── routes/
│   │   ├── api.js             # /api router (+ JSON 404)
│   │   ├── links.js           # /api/links CRUD
│   │   └── redirect.js        # GET /:code
│   └── utils/
│       ├── code.js            # Code generation, alias rules
│       ├── errors.js          # AppError class
│       └── url.js             # Target URL validation
├── test/                      # node:test + supertest (in-memory DB)
├── .env.example
├── LICENSE
└── package.json
```

## Design notes

- **Why 302 and not 301?** Browsers cache `301 Moved Permanently` indefinitely, so repeat visits would never reach the server and wouldn't be counted. Redirect responses also send `Cache-Control: no-store`.
- **Code collisions**: codes are random, and the `UNIQUE` constraint on `links.code` is the source of truth. If an insert hits an existing code, a new code is generated and the insert is retried (up to 5 times).
- **Testability**: `createApp()` takes its settings as arguments and doesn't start a server, so each test builds its own app with `dbPath: ':memory:'`. Tests never touch the real database file.
- **HEAD requests** to `/:code` get the redirect but are not counted, so link checkers and previews don't inflate click numbers.

## License

[MIT](LICENSE) © 2026 Zübeyir Ersoylu

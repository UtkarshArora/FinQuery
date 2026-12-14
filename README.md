# FinQuery

Ask a market dashboard questions in plain English, like "show price trend for NVDA" or "top gainers", and get a live chart back.

<!-- Add a screenshot here -->

## How it works

- **Backend** (`backend/server.js`): an Express API plus a WebSocket server. It simulates a live market for a set of tickers and pushes price updates to every connected client.
- **Query parser:** `POST /api/query` turns a plain-English question into an intent (price trend, volume, top gainers or market overview) and a ticker, then returns the matching data.
- **Frontend** (`frontend/`): a React and Vite dashboard that charts the results with Recharts and D3 and updates as new prices stream in.

## Example queries

- `show price trend for NVDA`
- `volume for AAPL`
- `top gainers`
- `market overview`

## Run it

```bash
cd backend && npm install && npm run dev     # http://localhost:4000
cd frontend && npm install && npm run dev    # http://localhost:5173
```

## Limits

- Market data is simulated, not live.
- The query parser is keyword-based, not an LLM. Replacing it with an LLM that extracts the intent and ticker is the natural next step, and the rest of the app would not need to change.

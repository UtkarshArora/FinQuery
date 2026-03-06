# AI-Driven Financial Analytics Platform

A full-stack starter that demonstrates:
- Natural-language financial data queries
- Interactive visualizations with **Recharts** and **D3.js**
- Real-time market updates over **WebSocket**

## Architecture
- `backend/`: Express API + WebSocket stream + NL query parser
- `frontend/`: React + Vite dashboard with live charts

## Run locally

### 1) Start backend
```bash
cd backend
npm install
npm run dev
```
Backend runs on `http://localhost:4000`.

### 2) Start frontend (new terminal)
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

## Example natural-language queries
- `show price trend for NVDA`
- `volume for AAPL`
- `top gainers`
- `market overview`

## Notes
This starter uses a rule-based NL interpreter (`parseNaturalLanguageQuery`) and mock streaming market data.
You can replace that parser with an LLM-based intent extraction layer for production use.

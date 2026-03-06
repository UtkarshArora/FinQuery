import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import http from "http";

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 4000;

const marketState = {
  AAPL: { symbol: "AAPL", price: 192.31, volume: 1_210_000 },
  MSFT: { symbol: "MSFT", price: 418.22, volume: 970_000 },
  NVDA: { symbol: "NVDA", price: 901.15, volume: 2_420_000 },
  TSLA: { symbol: "TSLA", price: 177.43, volume: 1_680_000 },
  AMZN: { symbol: "AMZN", price: 176.88, volume: 1_130_000 }
};

const history = Object.fromEntries(
  Object.keys(marketState).map((symbol) => [
    symbol,
    Array.from({ length: 30 }).map((_, i) => ({
      t: Date.now() - (29 - i) * 1000,
      price: marketState[symbol].price + (Math.random() - 0.5) * 4
    }))
  ])
);

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseNaturalLanguageQuery(query = "") {
  const q = query.toLowerCase().trim();

  const knownSymbols = Object.keys(marketState);
  const symbolMatch = knownSymbols.find((s) => q.includes(s.toLowerCase())) || "AAPL";

  if (q.includes("top") && (q.includes("gainer") || q.includes("perform"))) {
    return { intent: "TOP_GAINERS" };
  }

  if (q.includes("volume")) {
    return { intent: "VOLUME", symbol: symbolMatch };
  }

  if (q.includes("price") || q.includes("trend") || q.includes("chart") || q.includes("show")) {
    return { intent: "PRICE_TREND", symbol: symbolMatch };
  }

  return { intent: "MARKET_OVERVIEW" };
}

function getTopGainers() {
  return Object.values(marketState)
    .map((row) => {
      const prices = history[row.symbol];
      const first = prices[0]?.price ?? row.price;
      const last = prices[prices.length - 1]?.price ?? row.price;
      const changePct = ((last - first) / first) * 100;
      return { symbol: row.symbol, changePct: Number(changePct.toFixed(2)), price: Number(last.toFixed(2)) };
    })
    .sort((a, b) => b.changePct - a.changePct)
    .slice(0, 3);
}

function runQuery(parsed) {
  if (parsed.intent === "TOP_GAINERS") {
    return {
      type: "table",
      title: "Top Gainers",
      columns: ["symbol", "price", "changePct"],
      rows: getTopGainers()
    };
  }

  if (parsed.intent === "VOLUME") {
    return {
      type: "metric",
      title: `Volume for ${parsed.symbol}`,
      value: marketState[parsed.symbol].volume
    };
  }

  if (parsed.intent === "PRICE_TREND") {
    return {
      type: "timeseries",
      title: `Price Trend: ${parsed.symbol}`,
      symbol: parsed.symbol,
      points: history[parsed.symbol].map((p) => ({
        time: new Date(p.t).toLocaleTimeString(),
        price: Number(p.price.toFixed(2))
      }))
    };
  }

  return {
    type: "overview",
    title: "Market Overview",
    rows: Object.values(marketState).map((m) => ({
      symbol: m.symbol,
      price: Number(m.price.toFixed(2)),
      volume: m.volume
    }))
  };
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

app.get("/api/market/snapshot", (_req, res) => {
  res.json({
    symbols: Object.values(marketState),
    history
  });
});

app.post("/api/query", (req, res) => {
  const query = String(req.body?.query || "");
  const parsed = parseNaturalLanguageQuery(query);
  const result = runQuery(parsed);

  res.json({
    query,
    parsed,
    result,
    generatedAt: new Date().toISOString()
  });
});

wss.on("connection", (socket) => {
  socket.send(
    JSON.stringify({
      type: "WELCOME",
      payload: {
        message: "Connected to live market stream"
      }
    })
  );
});

setInterval(() => {
  const timestamp = Date.now();
  const updates = Object.keys(marketState).map((symbol) => {
    const priceJump = (Math.random() - 0.5) * 2.4;
    const volumeJump = Math.floor((Math.random() - 0.4) * 20_000);

    marketState[symbol].price = Math.max(1, marketState[symbol].price + priceJump);
    marketState[symbol].volume = Math.max(0, marketState[symbol].volume + volumeJump);

    history[symbol].push({ t: timestamp, price: marketState[symbol].price });
    if (history[symbol].length > 60) history[symbol].shift();

    return {
      symbol,
      price: Number(marketState[symbol].price.toFixed(2)),
      volume: toNumber(marketState[symbol].volume)
    };
  });

  const packet = JSON.stringify({
    type: "TICK",
    payload: {
      timestamp,
      updates
    }
  });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(packet);
  });
}, 1000);

server.listen(PORT, () => {
  console.log(`API + WebSocket server listening on http://localhost:${PORT}`);
});

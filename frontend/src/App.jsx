import { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  BarChart,
  Bar
} from "recharts";

const API_BASE = "http://localhost:4000";
const WS_URL = "ws://localhost:4000";

const seedQuery = "show price trend for NVDA";

function LiveHeatmap({ symbolHistoryMap }) {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const symbols = Object.keys(symbolHistoryMap);
    const data = symbols.flatMap((symbol, row) =>
      (symbolHistoryMap[symbol] || []).slice(-24).map((point, col) => ({
        symbol,
        row,
        col,
        value: point.price
      }))
    );

    const width = root.clientWidth || 500;
    const height = 290;
    const rows = symbols.length;
    const cols = 24;

    d3.select(root).selectAll("*").remove();

    const svg = d3
      .select(root)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`);

    if (!data.length) return;

    const x = d3.scaleBand().domain(d3.range(cols)).range([90, width - 10]).padding(0.08);
    const y = d3.scaleBand().domain(symbols).range([20, height - 24]).padding(0.14);

    const valueExtent = d3.extent(data, (d) => d.value);
    const color = d3
      .scaleSequential()
      .domain([valueExtent[0] || 0, valueExtent[1] || 1])
      .interpolator(d3.interpolateYlGnBu);

    svg
      .append("g")
      .selectAll("rect")
      .data(data)
      .enter()
      .append("rect")
      .attr("x", (d) => x(d.col))
      .attr("y", (d) => y(d.symbol))
      .attr("rx", 3)
      .attr("ry", 3)
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("fill", (d) => color(d.value));

    svg
      .append("g")
      .attr("transform", "translate(84,0)")
      .call(d3.axisLeft(y).tickSize(0))
      .call((g) => g.select(".domain").remove());

    svg
      .append("text")
      .attr("x", 90)
      .attr("y", 12)
      .attr("font-size", 11)
      .attr("fill", "#556987")
      .text("Last 24 updates (newest on right)");
  }, [symbolHistoryMap]);

  return <div className="heatmap-root" ref={rootRef} />;
}

export default function App() {
  const [query, setQuery] = useState(seedQuery);
  const [queryResult, setQueryResult] = useState(null);
  const [status, setStatus] = useState("Connecting...");

  const [marketRows, setMarketRows] = useState([]);
  const [symbolHistoryMap, setSymbolHistoryMap] = useState({});

  useEffect(() => {
    fetch(`${API_BASE}/api/market/snapshot`)
      .then((res) => res.json())
      .then((data) => {
        setMarketRows(data.symbols || []);

        const mapped = {};
        Object.entries(data.history || {}).forEach(([symbol, arr]) => {
          mapped[symbol] = arr.map((p) => ({
            time: new Date(p.t).toLocaleTimeString(),
            price: Number(p.price.toFixed(2))
          }));
        });
        setSymbolHistoryMap(mapped);
      })
      .catch(() => setStatus("Failed to load snapshot"));
  }, []);

  useEffect(() => {
    const socket = new WebSocket(WS_URL);

    socket.onopen = () => setStatus("Live stream connected");
    socket.onclose = () => setStatus("WebSocket disconnected");
    socket.onerror = () => setStatus("WebSocket error");

    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type !== "TICK") return;

      const updates = message.payload.updates;

      setMarketRows((prev) => {
        const map = new Map(prev.map((p) => [p.symbol, p]));
        updates.forEach((u) => map.set(u.symbol, { ...map.get(u.symbol), ...u }));
        return [...map.values()];
      });

      setSymbolHistoryMap((prev) => {
        const next = { ...prev };
        updates.forEach((u) => {
          const arr = [...(next[u.symbol] || [])];
          arr.push({
            time: new Date(message.payload.timestamp).toLocaleTimeString(),
            price: u.price
          });
          next[u.symbol] = arr.slice(-60);
        });
        return next;
      });
    };

    return () => socket.close();
  }, []);

  const topVolumes = useMemo(
    () => [...marketRows].sort((a, b) => b.volume - a.volume).slice(0, 5),
    [marketRows]
  );

  const askQuery = async () => {
    const res = await fetch(`${API_BASE}/api/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query })
    });

    const data = await res.json();
    setQueryResult(data);
  };

  const trendData = (queryResult?.result?.type === "timeseries" && queryResult.result.points) || [];

  return (
    <div className="container">
      <header className="header">
        <h1>AI Financial Analytics Platform</h1>
        <p>Natural-language querying + live market dashboards (WebSocket + D3 + Recharts)</p>
      </header>

      <section className="grid">
        <div className="card query-card">
          <h2>Natural-Language Query</h2>
          <div className="query-row">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try: top gainers, show price trend for TSLA, volume for AAPL"
            />
            <button onClick={askQuery}>Run Query</button>
          </div>
          <p className="muted">Stream status: <span className="badge">{status}</span></p>
        </div>

        <div className="card market-card">
          <h2>Live Price Chart (Recharts)</h2>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={marketRows}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="symbol" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="price" stroke="#0f6cbd" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card result-card">
          <h2>Query Output</h2>
          {!queryResult && <p className="muted">Run a query to view AI-interpreted results.</p>}

          {queryResult?.result?.type === "metric" && (
            <>
              <p>{queryResult.result.title}</p>
              <div className="metric">{queryResult.result.value.toLocaleString()}</div>
            </>
          )}

          {queryResult?.result?.type === "table" && (
            <table className="table">
              <thead>
                <tr>
                  {queryResult.result.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queryResult.result.rows.map((row) => (
                  <tr key={row.symbol}>
                    <td>{row.symbol}</td>
                    <td>{row.price}</td>
                    <td>{row.changePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {queryResult?.result?.type === "overview" && (
            <table className="table">
              <thead>
                <tr>
                  <th>symbol</th>
                  <th>price</th>
                  <th>volume</th>
                </tr>
              </thead>
              <tbody>
                {queryResult.result.rows.map((row) => (
                  <tr key={row.symbol}>
                    <td>{row.symbol}</td>
                    <td>{row.price}</td>
                    <td>{row.volume.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {trendData.length > 0 && (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" hide />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="price" stroke="#ef476f" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card heatmap-card">
          <h2>Cross-Symbol Heatmap (D3)</h2>
          <LiveHeatmap symbolHistoryMap={symbolHistoryMap} />
        </div>

        <div className="card market-card">
          <h2>Top Volumes (Recharts)</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={topVolumes}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="symbol" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="volume" fill="#118ab2" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

const indexSymbols = [
    { symbol: "^GSPC", name: "S&P 500", short: "SPX" },
    { symbol: "^DJI", name: "Dow Jones", short: "DJI" },
    { symbol: "^IXIC", name: "Nasdaq", short: "IXIC" },
    { symbol: "^FTSE", name: "FTSE 100", short: "FTSE" }
];

const stocks = [
    { symbol: "AAPL", name: "Apple" },
    { symbol: "NVDA", name: "NVIDIA" },
    { symbol: "MSFT", name: "Microsoft" },
    { symbol: "TSLA", name: "Tesla" }
];

const fallbackIndex = [
    { symbol: "^GSPC", name: "S&P 500", price: 6013.13, change: 0.42 },
    { symbol: "^DJI", name: "Dow Jones", price: 43840.91, change: -0.16 },
    { symbol: "^IXIC", name: "Nasdaq", price: 19646.61, change: 0.71 },
    { symbol: "^FTSE", name: "FTSE 100", price: 8282.31, change: 0.25 }
];

const fallbackStocks = [
    { symbol: "AAPL", name: "Apple", price: 247.77, change: 1.24 },
    { symbol: "NVDA", name: "NVIDIA", price: 138.85, change: 2.81 },
    { symbol: "MSFT", name: "Microsoft", price: 436.60, change: -0.38 },
    { symbol: "TSLA", name: "Tesla", price: 352.56, change: -1.07 }
];

const fallbackNews = [
    { title: "Global equities climb as investors assess central bank outlook", source: "Market Brief", pubDate: new Date().toISOString(), link: "#" },
    { title: "Technology shares lead US markets higher", source: "Market Brief", pubDate: new Date().toISOString(), link: "#" },
    { title: "Oil prices move as traders weigh supply and demand signals", source: "Market Brief", pubDate: new Date().toISOString(), link: "#" }
];

let marketData = [];
let chartRange = "1d";

function formatNumber(value, digits = 2) {
    return Number(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function formatCompact(value) {
    return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

function changeClass(change) {
    return change >= 0 ? "positive" : "negative";
}

function changeText(change) {
    return `${change >= 0 ? "+" : ""}${formatNumber(change)}%`;
}

async function fetchYahooSymbol(symbol, range = "1d", interval = "5m") {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Market data unavailable");
    const json = await response.json();
    const result = json.chart?.result?.[0];
    if (!result) throw new Error("No market data");
    const meta = result.meta;
    const timestamps = result.timestamp || [];
    const closes = result.indicators?.quote?.[0]?.close || [];
    const points = timestamps.map((time, index) => ({
        time: time * 1000,
        value: closes[index]
    })).filter(point => Number.isFinite(point.value));
    return {
        symbol,
        name: meta.shortName || symbol,
        price: meta.regularMarketPrice,
        change: meta.regularMarketPrice && meta.chartPreviousClose
            ? ((meta.regularMarketPrice - meta.chartPreviousClose) / meta.chartPreviousClose) * 100
            : 0,
        points
    };
}

async function loadMarketData() {
    const results = await Promise.allSettled([
        ...indexSymbols.map(item => fetchYahooSymbol(item.symbol)),
        ...stocks.map(item => fetchYahooSymbol(item.symbol))
    ]);

    const indices = results.slice(0, indexSymbols.length).map((result, index) => {
        if (result.status === "fulfilled") return { ...result.value, name: indexSymbols[index].name, short: indexSymbols[index].short };
        return { ...fallbackIndex[index], short: indexSymbols[index].short, points: [] };
    });

    const quoteResults = results.slice(indexSymbols.length).map((result, index) => {
        if (result.status === "fulfilled") return { ...result.value, name: stocks[index].name };
        return fallbackStocks[index];
    });

    marketData = indices;
    renderIndexes(indices);
    renderTicker(indices);
    renderStocks(quoteResults);

    const liveCount = results.filter(result => result.status === "fulfilled").length;
    document.getElementById("marketStatus").textContent = liveCount ? "Live market data" : "Demo market data";
}

function renderIndexes(indices) {
    document.getElementById("indexGrid").innerHTML = indices.map((item, index) => `
        <article class="index-card" data-index="${index}">
            <div class="index-card-top">
                <h3>${escapeHtml(item.name)}</h3>
                <span class="change ${changeClass(item.change)}">${changeText(item.change)}</span>
            </div>
            <strong class="value">${formatNumber(item.price)}</strong>
            <canvas class="mini-chart" data-symbol="${item.symbol}" width="124" height="60"></canvas>
        </article>
    `).join("");

    document.querySelectorAll(".mini-chart").forEach((canvas, index) => {
        drawMiniChart(canvas, marketData[index]?.points || []);
    });

    document.querySelectorAll(".index-card").forEach(card => {
        card.addEventListener("click", () => {
            const index = Number(card.dataset.index);
            updateMainChart(index);
        });
    });
}

function renderTicker(indices) {
    document.getElementById("tickerTrack").innerHTML = indices.map(item => `
        <div class="ticker-item">
            <strong>${escapeHtml(item.short || item.symbol)}</strong>
            ${formatNumber(item.price)}
            <span class="${changeClass(item.change)}">${changeText(item.change)}</span>
        </div>
    `).join("");
}

function renderStocks(stockData) {
    document.getElementById("stockList").innerHTML = stockData.map(item => `
        <div class="stock-row">
            <div class="stock-logo">${escapeHtml(item.symbol.slice(0, 2))}</div>
            <div class="stock-name">
                <strong>${escapeHtml(item.name)}</strong>
                <span>${escapeHtml(item.symbol)}</span>
            </div>
            <div class="stock-price">
                <strong>$${formatNumber(item.price)}</strong>
                <span class="${changeClass(item.change)}">${changeText(item.change)}</span>
            </div>
        </div>
    `).join("");
}

function drawMiniChart(canvas, points) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!points.length) return;

    const values = points.map(point => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const positive = values.at(-1) >= values[0];

    ctx.beginPath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = positive ? "#13a67d" : "#dc5a67";
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    values.forEach((value, index) => {
        const x = (index / Math.max(values.length - 1, 1)) * canvas.width;
        const y = canvas.height - ((value - min) / range) * (canvas.height - 10) - 5;
        index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
}

async function updateMainChart(index = 0) {
    if (!marketData[index]) return;
    const item = marketData[index];
    document.getElementById("chartTitle").textContent = item.name;
    document.getElementById("chartPrice").textContent = formatNumber(item.price);
    const chartChange = document.getElementById("chartChange");
    chartChange.textContent = changeText(item.change);
    chartChange.className = changeClass(item.change);

    try {
        const interval = chartRange === "1d" ? "5m" : chartRange === "5d" ? "30m" : "1d";
        const live = await fetchYahooSymbol(item.symbol, chartRange, interval);
        drawMainChart(live.points);
    } catch {
        drawMainChart(item.points);
    }
}

function drawMainChart(points) {
    const canvas = document.getElementById("marketChart");
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = rect.width * ratio;
    canvas.height = rect.height * ratio;
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const width = rect.width;
    const height = rect.height;
    const values = points.map(point => point.value).filter(Number.isFinite);

    ctx.strokeStyle = "#eef1f4";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = 12 + i * ((height - 24) / 4);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }

    if (!values.length) {
        ctx.fillStyle = "#98a2b3";
        ctx.font = "12px DM Sans";
        ctx.textAlign = "center";
        ctx.fillText("Market chart data is temporarily unavailable", width / 2, height / 2);
        return;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const positive = values.at(-1) >= values[0];

    const coordinates = values.map((value, index) => ({
        x: (index / Math.max(values.length - 1, 1)) * width,
        y: height - 12 - ((value - min) / range) * (height - 24)
    }));

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, positive ? "rgba(19,166,125,.18)" : "rgba(220,90,103,.16)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.moveTo(coordinates[0].x, height);
    coordinates.forEach(point => ctx.lineTo(point.x, point.y));
    ctx.lineTo(coordinates.at(-1).x, height);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    ctx.strokeStyle = positive ? "#13a67d" : "#dc5a67";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    coordinates.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.stroke();
}

async function loadNews() {
    const rssUrl = "https://news.google.com/rss/search?q=stock+market+OR+global+markets+OR+business&hl=en-US&gl=US&ceid=US:en";
    try {
        const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}&count=9`);
        if (!response.ok) throw new Error("News unavailable");
        const data = await response.json();
        if (!data.items?.length) throw new Error("No news");
        window.newsItems = data.items;
        renderNews(data.items);
    } catch {
        window.newsItems = fallbackNews;
        renderNews(fallbackNews);
    }
}

function renderNews(items) {
    document.getElementById("newsGrid").innerHTML = items.map(item => {
        const date = item.pubDate ? new Date(item.pubDate) : new Date();
        const time = Number.isNaN(date.getTime())
            ? "Recently"
            : date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
        return `
            <a class="news-card" href="${escapeHtml(item.link || "#")}" target="_blank" rel="noopener noreferrer">
                <div>
                    <span class="source">${escapeHtml(item.author || item.source || "Market news")}</span>
                    <h3>${escapeHtml(item.title)}</h3>
                </div>
                <time>${escapeHtml(time)}</time>
            </a>
        `;
    }).join("");
}

function updateClock() {
    const now = new Date();
    document.getElementById("marketDate").textContent = now.toLocaleDateString("en-US", {
        weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC"
    });
    document.getElementById("marketClock").textContent =
        `${now.toLocaleTimeString("en-US", { hour12: false, timeZone: "UTC" })} UTC`;
}

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    window.setTimeout(() => toast.classList.remove("visible"), 2200);
}

document.querySelectorAll(".range-buttons button").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".range-buttons button").forEach(item => item.classList.remove("active"));
        button.classList.add("active");
        chartRange = button.dataset.range;
        updateMainChart(0);
    });
});

document.getElementById("refreshQuotes").addEventListener("click", async () => {
    showToast("Refreshing market data...");
    await loadMarketData();
    updateMainChart(0);
    showToast("Market data refreshed");
});

document.getElementById("searchToggle").addEventListener("click", () => {
    document.getElementById("searchBox").scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("newsSearch").focus();
});

document.getElementById("newsSearch").addEventListener("input", event => {
    const query = event.target.value.trim().toLowerCase();
    const filtered = (window.newsItems || []).filter(item =>
        `${item.title} ${item.author || item.source || ""}`.toLowerCase().includes(query)
    );
    renderNews(filtered);
});

window.addEventListener("resize", () => {
    updateMainChart(0);
});

updateClock();
window.setInterval(updateClock, 1000);
loadMarketData().then(() => updateMainChart(0));
loadNews();
window.setInterval(loadMarketData, 60000);

import { createChart, CandlestickSeries } from "lightweight-charts";

/* =========================
   DOM
========================= */
const chartEl       = document.getElementById("chart");
if (!chartEl) throw new Error('Chart container "#chart" not found.');

const cashEl        = document.getElementById("cash");
const sharesEl      = document.getElementById("shares");
const equityEl      = document.getElementById("equity");
const plEl          = document.getElementById("pl");
const lastPriceEl   = document.getElementById("lastPrice");
const changeBadgeEl = document.getElementById("changeBadge");
const longBtn       = document.getElementById("longBtn");
const shortBtn      = document.getElementById("shortBtn");
const closeBtn      = document.getElementById("closeBtn");

/* =========================
   FORMATTERS
========================= */
const fmtEUR = n =>
    new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);
const fmtPct = n => (n >= 0 ? "+" : "") + n.toFixed(2) + "%";

/* =========================
   KURS-KONSTANTEN
========================= */
const OPEN_PRICE = 1683.00;
const LOW_PRICE  = 1680.00;
const HIGH_PRICE = 1752.00;
const PREV_MID   = 1683.00;

const LEVERAGE   = 50;

/* =========================
   ZEITPUNKTE  (UTC, MEZ = UTC+1)
========================= */
const PREV_DAY_START = Date.UTC(2026, 0, 4,  8,  0, 0) / 1000;
const PREV_DAY_END   = Date.UTC(2026, 0, 4, 16, 30, 0) / 1000;
const CUR_DAY_START  = Date.UTC(2026, 0, 5,  8,  0, 0) / 1000;
const CONS2_START    = Date.UTC(2026, 0, 5, 11, 30, 0) / 1000;  // 12:30 MEZ

const CANDLE_SEC     = 120;   // 2-Minuten-Kerzen
const TICK_MS        = 1000;  // 1 Sekunde pro Tick

// Konsolidierung: 15 Minuten = 900 Sekunden
const PHASE_A_END    = 15 * 60;      // 900 s
// Aufwärtstrend: 7 Kerzen × 2 Min = 14 Minuten = 840 Sekunden
const TREND_DURATION = 7 * CANDLE_SEC;   // 840 s
const PHASE_B_END    = PHASE_A_END + TREND_DURATION;  // 1740 s
// Freeze nach weiteren 5 Minuten
const FREEZE_START   = PHASE_B_END + 5 * 60;          // 2040 s
const TOTAL_SIM_SEC  = FREEZE_START;

/* =========================
   NATÜRLICHE KERZEN-PROFILE
========================= */
const CANDLE_PROFILES = [
    { net: +14.5, noise: 1.2 },
    { net: +12.0, noise: 1.0 },
    { net:  -3.5, noise: 0.8 },
    { net: +16.0, noise: 1.4 },
    { net: +11.0, noise: 0.9 },
    { net:  -2.5, noise: 0.7 },
    { net: +21.5, noise: 1.6 },
];

/* =========================
   DETERMINISTISCHER RNG
========================= */
function seededRNG(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}
const rng = seededRNG(20260105);

/* =========================
   HISTORY GENERIEREN (vor Chart-Init)
========================= */
let price = PREV_MID;

function makeCandle(time, open, close) {
    const w = rng() * 0.35;
    return {
        time,
        open,
        close,
        high: Math.max(open, close) + w,
        low:  Math.min(open, close) - w
    };
}

const history = [];

for (let t = PREV_DAY_START; t < PREV_DAY_END; t += CANDLE_SEC) {
    const open  = price;
    const pull  = -(price - PREV_MID) * 0.008;
    const noise = (rng() - 0.5) * 1.1;
    const close = open + pull + noise;
    history.push(makeCandle(t, open, close));
    price = close;
}

price = OPEN_PRICE + (rng() - 0.5) * 0.8;
for (let t = CUR_DAY_START; t < CONS2_START; t += CANDLE_SEC) {
    const open  = price;
    const pull  = -(price - OPEN_PRICE) * 0.010;
    const noise = (rng() - 0.5) * 0.80;
    const close = Math.max(LOW_PRICE, Math.min(OPEN_PRICE + 3.0, open + pull + noise));
    history.push(makeCandle(t, open, close));
    price = close;
}
price = OPEN_PRICE;

/* =========================
   CHART INITIALISIERUNG
========================= */
requestAnimationFrame(() => {
    const W = chartEl.clientWidth  || 900;
    const H = chartEl.clientHeight || 500;

    const chart = createChart(chartEl, {
        width:  W,
        height: H,
        layout: {
            background: { color: "#0c0e12" },
            textColor:  "#e5e7eb",
            fontSize:   12
        },
        grid: {
            vertLines: { color: "rgba(255,255,255,0.04)" },
            horzLines: { color: "rgba(255,255,255,0.06)" }
        },
        rightPriceScale: {
            borderColor:  "rgba(255,255,255,0.10)",
            scaleMargins: { top: 0.12, bottom: 0.12 },
            autoScale:    true,
            mode:         0
        },
        timeScale: {
            borderColor:    "rgba(255,255,255,0.10)",
            timeVisible:    true,
            secondsVisible: false,
            fixLeftEdge:    false,
            fixRightEdge:   false,
            lockVisibleTimeRangeOnResize: true
        },
        localization: {
            timeFormatter: ts => {
                const d  = new Date(ts * 1000);
                const dd = String(d.getUTCDate()).padStart(2, "0");
                const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
                const hh = String(d.getUTCHours() + 1).padStart(2, "0");
                const mm = String(d.getUTCMinutes()).padStart(2, "0");
                return `${dd}.${mo} ${hh}:${mm}`;
            }
        },
        crosshair: {
            mode: 1,
            vertLine: { color: "rgba(255,255,255,0.15)", labelBackgroundColor: "#1e2230" },
            horzLine: { color: "rgba(255,255,255,0.15)", labelBackgroundColor: "#1e2230" }
        }
    });

    window.addEventListener("resize", () => {
        const w = chartEl.clientWidth, h = chartEl.clientHeight;
        if (w > 0 && h > 0) chart.applyOptions({ width: w, height: h });
    });

    /* =========================
       CANDLE SERIES
    ========================= */
    const series = chart.addSeries(CandlestickSeries, {
        upColor:         "#2ecc71",
        downColor:       "#e74c3c",
        wickUpColor:     "#2ecc71",
        wickDownColor:   "#e74c3c",
        borderUpColor:   "#27ae60",
        borderDownColor: "#c0392b",
        priceFormat: { type: "price", precision: 2, minMove: 0.01 }
    });

    /* =========================
       TRADE-SYSTEM
    ========================= */
    let positions    = [];
    let tradeMarkers = [];
    let entryLines   = [];
    let firstTradeDone = false;
    let firstTradeLine = null;

    const initialCash = 10000;
    let cash = initialCash;
    let lastClosePrice = OPEN_PRICE;

    /* =========================
       SERVER STATE (pro Nutzer)
    ========================= */
    const SERVER = `http://${location.hostname}:3001`;

    function getUserId() {
        let id = localStorage.getItem("rhm_user_id");
        if (!id) {
            id = "user_" + Math.random().toString(36).slice(2, 10);
            localStorage.setItem("rhm_user_id", id);
        }
        return id;
    }
    const USER_ID = getUserId();

    async function saveState() {
        const state = {
            cash,
            simSec,
            savedAt: Date.now(),
            positions: positions.map(p => ({ type: p.type, entryPrice: p.entryPrice, time: p.time })),
            tradeMarkers
        };
        try {
            await fetch(`${SERVER}/state/${USER_ID}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(state)
            });
        } catch(_) {}
    }

    async function loadState() {
        try {
            const res = await fetch(`${SERVER}/state/${USER_ID}`);
            const data = await res.json();
            if (!data.exists) return null;
            return data;
        } catch(_) { return null; }
    }

    async function clearState() {
        try {
            await fetch(`${SERVER}/state/${USER_ID}`, { method: "DELETE" });
        } catch(_) {}
    }

    function unrealizedPnL(p) {
        return positions.reduce((sum, pos) => {
            const v = pos.type === "long" ? p - pos.entryPrice : pos.entryPrice - p;
            return sum + v * LEVERAGE;
        }, 0);
    }

    function updatePortfolioUI(p) {
        const u  = unrealizedPnL(p);
        const eq = cash + u;
        const pl = eq - initialCash;
        cashEl.textContent   = cash.toFixed(2);
        sharesEl.textContent = positions.length;
        equityEl.textContent = eq.toFixed(2);
        plEl.textContent     = (pl >= 0 ? "+" : "") + pl.toFixed(2) + " \u20AC";
    }

    function updateHeaderUI(p) {
        lastPriceEl.textContent = fmtEUR(p);
        const rawPct = ((p - OPEN_PRICE) / OPEN_PRICE) * 100;
        const scale  = 9.36 / (((HIGH_PRICE - OPEN_PRICE) / OPEN_PRICE) * 100);
        const pct    = rawPct * scale;
        changeBadgeEl.textContent   = fmtPct(pct);
        changeBadgeEl.style.color       = pct >= 0 ? "#2ecc71" : "#e74c3c";
        changeBadgeEl.style.borderColor = pct >= 0
            ? "rgba(46,204,113,.35)" : "rgba(231,76,60,.35)";
    }

    function openPosition(type, time, p) {
        const pos = { type, entryPrice: p, time };
        positions.push(pos);

        tradeMarkers.push({
            time,
            position: type === "long" ? "belowBar" : "aboveBar",
            shape:    type === "long" ? "arrowUp"  : "arrowDown",
            color:    type === "long" ? "#2ecc71"  : "#e74c3c",
            text:     `${type.toUpperCase()} @ ${p.toFixed(2)}`
        });
        series.setMarkers(tradeMarkers);

        if (!firstTradeDone) {
            firstTradeDone = true;
            firstTradeLine = series.createPriceLine({
                price:            p,
                color:            "#3498db",
                lineWidth:        2,
                lineStyle:        0,
                axisLabelVisible: true,
                title:            `EINSTIEG ${p.toFixed(2)}`
            });
        }

        const line = series.createPriceLine({
            price:            p,
            color:            type === "long" ? "#2ecc71" : "#e74c3c",
            lineWidth:        2,
            lineStyle:        0,
            axisLabelVisible: true,
            title:            type === "long" ? `▲ KAUF ${p.toFixed(2)}` : `▼ VERKAUF ${p.toFixed(2)}`
        });

        entryLines.push({ pos, line });
        updatePortfolioUI(p);
        saveState();
    }

    function closePosition(time, p) {
        if (positions.length === 0) return;
        const pos = positions.pop();

        const pnl = pos.type === "long"
            ? (p - pos.entryPrice) * LEVERAGE
            : (pos.entryPrice - p) * LEVERAGE;
        cash += pnl;

        tradeMarkers.push({
            time,
            position: pos.type === "long" ? "aboveBar" : "belowBar",
            shape:    pos.type === "long" ? "arrowDown" : "arrowUp",
            color:    "#3498db",
            text:     `CLOSE @ ${p.toFixed(2)}`
        });
        series.setMarkers(tradeMarkers);

        updatePortfolioUI(p);
        saveState();
    }

    /* =========================
       BUTTONS
    ========================= */
    let currentCandle = { time: CONS2_START, open: OPEN_PRICE, high: OPEN_PRICE, low: OPEN_PRICE, close: OPEN_PRICE };

    longBtn.onclick  = () => openPosition("long",  currentCandle.time, lastClosePrice);
    shortBtn.onclick = () => openPosition("short", currentCandle.time, lastClosePrice);
    closeBtn.onclick = () => closePosition(currentCandle.time, lastClosePrice);

    /* =========================
       HISTORY LADEN
    ========================= */
    series.setData(history);
    series.update(currentCandle);
    chart.timeScale().fitContent();

    /* =========================
       STATE VOM SERVER LADEN
    ========================= */
    (async () => {
        const saved = await loadState();
        if (saved) {
            cash = saved.cash;
            simSec = saved.simSec || 0;
            tradeMarkers = saved.tradeMarkers || [];

            // Preis bis zum gespeicherten simSec vorspulen
            price = OPEN_PRICE;
            trendCandleIdx = 0;
            trendCandleSecElapsed = 0;
            trendCandleBasePrice = OPEN_PRICE;
            secondInCandle = 0;
            currentCandleStart = CONS2_START;
            currentCandle = { time: CONS2_START, open: OPEN_PRICE, high: OPEN_PRICE, low: OPEN_PRICE, close: OPEN_PRICE };

            for (let s = 1; s <= simSec; s++) {
                const p = stepPrice(s);
                currentCandle.close = p;
                currentCandle.high  = Math.max(currentCandle.high, p);
                currentCandle.low   = Math.min(currentCandle.low,  p);
                secondInCandle++;
                if (secondInCandle >= CANDLE_SEC) {
                    series.update(currentCandle);
                    currentCandleStart += CANDLE_SEC;
                    currentCandle = { time: currentCandleStart, open: p, high: p, low: p, close: p };
                    secondInCandle = 0;
                }
            }
            series.update(currentCandle);
            lastClosePrice = price;

            if (saved.positions && saved.positions.length > 0) {
                saved.positions.forEach(pos => {
                    positions.push(pos);
                    const line = series.createPriceLine({
                        price:            pos.entryPrice,
                        color:            pos.type === "long" ? "#2ecc71" : "#e74c3c",
                        lineWidth:        2,
                        lineStyle:        0,
                        axisLabelVisible: true,
                        title:            pos.type === "long"
                            ? `▲ KAUF ${pos.entryPrice.toFixed(2)}`
                            : `▼ VERKAUF ${pos.entryPrice.toFixed(2)}`
                    });
                    entryLines.push({ pos, line });
                });
            }

            series.setMarkers(tradeMarkers);
            chart.timeScale().fitContent();
            updateHeaderUI(price);
            updatePortfolioUI(price);
            if (simSec >= FREEZE_START) frozen = true;
        }
    })();

    /* =========================
       SIM STATE
    ========================= */
    let simSec         = 0;
    let secondInCandle = 0;
    let currentCandleStart = CONS2_START;
    const consMid = OPEN_PRICE - 1.0;

    let trendCandleIdx = 0;
    let trendCandleSecElapsed = 0;
    let trendCandleBasePrice = OPEN_PRICE;
    let frozen = false;

    function stepPrice(sec) {
        if (sec < PHASE_A_END) {
            // ── Phase A: Konsolidierung 15 Minuten – choppy Seitwärtsbewegung wie im Bild ──
            // Mehrere schnelle Wellen (4 Zyklen) mit engem Range + starkem Rauschen
            // Leicht nach unten geneigt am Anfang, bleibt dann im Band
            const progress = sec / PHASE_A_END;  // 0..1

            // 4 schnelle Oszillations-Wellen überlagert mit leichtem Downbias am Anfang
            const wave1 = Math.sin(progress * Math.PI * 4.0) * 1.8;   // Hauptwelle
            const wave2 = Math.sin(progress * Math.PI * 7.5) * 0.9;   // Schnelle Überlagerung
            const wave3 = Math.sin(progress * Math.PI * 2.3) * 1.2;   // Langsame Basis
            const downBias = -1.2 * (1 - progress);                    // Anfangs leicht runter, dann neutral

            const sineTarget = consMid + wave1 + wave2 + wave3 + downBias;
            const drift = sineTarget - price;

            // Stärkeres Rauschen für chaotische Kerzen wie im Bild
            price += drift * 0.055 + (rng() - 0.5) * 0.55;
            price = Math.max(LOW_PRICE, Math.min(OPEN_PRICE + 2.5, price));

        } else if (sec < PHASE_B_END) {
            // ── Phase B: Aufwärtstrend mit natürlichen Kerzen-Profilen ──
            const trendSec = sec - PHASE_A_END;

            const newCandleIdx = Math.min(
                Math.floor(trendSec / CANDLE_SEC),
                CANDLE_PROFILES.length - 1
            );

            if (newCandleIdx !== trendCandleIdx) {
                trendCandleIdx = newCandleIdx;
                trendCandleBasePrice = price;
                trendCandleSecElapsed = 0;
            }

            trendCandleSecElapsed++;
            const profile = CANDLE_PROFILES[trendCandleIdx];
            const progress = trendCandleSecElapsed / CANDLE_SEC;

            const sCurve = progress < 0.5
                ? 2 * progress * progress
                : 1 - Math.pow(-2 * progress + 2, 2) / 2;

            const targetNow = trendCandleBasePrice + profile.net * sCurve;
            const drift = targetNow - price;
            const noise = (rng() - 0.5) * profile.noise;

            price += drift * 0.25 + noise;

            if (trendCandleIdx === CANDLE_PROFILES.length - 1) {
                price = Math.min(HIGH_PRICE, price);
            }

            if (sec >= PHASE_B_END - 5) {
                price = HIGH_PRICE;
            }

        } else {
            // ── Phase C: 5 Minuten nach Anstieg – Preis bleibt am High ──
            price = HIGH_PRICE;
        }
        return price;
    }

    function updateCandle(p) {
        currentCandle.close = p;
        currentCandle.high  = Math.max(currentCandle.high, p);
        currentCandle.low   = Math.min(currentCandle.low,  p);
        series.update(currentCandle);
        lastClosePrice = p;
        updateHeaderUI(p);
        updatePortfolioUI(p);
    }

    function startNewCandle() {
        currentCandleStart += CANDLE_SEC;
        currentCandle = {
            time:  currentCandleStart,
            open:  price,
            high:  price,
            low:   price,
            close: price
        };
        series.update(currentCandle);
        secondInCandle = 0;
    }

    /* =========================
       RESET
    ========================= */
    function resetSimulation() {
        simSec = 0; secondInCandle = 0;
        price = OPEN_PRICE; lastClosePrice = OPEN_PRICE;
        currentCandleStart = CONS2_START;
        currentCandle = { time: CONS2_START, open: OPEN_PRICE, high: OPEN_PRICE, low: OPEN_PRICE, close: OPEN_PRICE };

        trendCandleIdx = 0;
        trendCandleSecElapsed = 0;
        trendCandleBasePrice = OPEN_PRICE;
        frozen = false;

        series.setData([...history]);
        series.update(currentCandle);
        chart.timeScale().fitContent();

        tradeMarkers = []; positions = []; cash = initialCash;
        series.setMarkers([]);
        entryLines.forEach(e => { try { series.removePriceLine(e.line); } catch (_) {} });
        entryLines = [];

        if (firstTradeLine) {
            try { series.removePriceLine(firstTradeLine); } catch (_) {}
            firstTradeLine = null;
        }
        firstTradeDone = false;
        updatePortfolioUI(OPEN_PRICE);
        updateHeaderUI(OPEN_PRICE);
        clearState();
    }

    /* =========================
       MAIN LOOP
    ========================= */
    let lastTickTime = performance.now();

    updateHeaderUI(OPEN_PRICE);
    updatePortfolioUI(OPEN_PRICE);

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
            lastTickTime = performance.now() - (performance.now() - lastTickTime);
        }
    });

    setInterval(() => {
        if (frozen) return;

        const now   = performance.now();
        const elapsed = now - lastTickTime;
        const steps = Math.floor(elapsed / TICK_MS);
        if (steps <= 0) return;
        lastTickTime += steps * TICK_MS;

        for (let i = 0; i < Math.min(steps, 30); i++) {
            simSec++;

            if (simSec > FREEZE_START) {
                frozen = true;
                price = HIGH_PRICE;
                updateCandle(price);
                saveState();
                return;
            }

            const p = stepPrice(simSec);
            updateCandle(p);

            secondInCandle++;
            if (secondInCandle >= CANDLE_SEC) startNewCandle();
        }
        saveState();
    }, TICK_MS);

}); // Ende requestAnimationFrame
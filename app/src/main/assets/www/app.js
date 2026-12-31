/* =========================================================
   BOLITA AI MOBILE 2.0
   Lógica local basada en BOLITA AI 1.5
   ========================================================= */

"use strict";

const KEY_HISTORY = "bolita_ai_history_v2";
const KEY_CHARADA = "bolita_ai_charada_v2";

const STATES = ["Florida", "Georgia", "New York"];

const URLS = {
    "Georgia": "https://lotterylogs.com/states/georgia/results/",
    "Florida": "https://lotterylogs.com/states/florida/results/",
    "New York": "https://lotterylogs.com/states/new-york/results/"
};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let history = load(KEY_HISTORY, []);
let charada = load(KEY_CHARADA, {});
let toastTimer;
let lastOnlineState = null;

/* =========================================================
   ALMACENAMIENTO
   ========================================================= */

function load(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch {
        return fallback;
    }
}

function save() {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(history));
    localStorage.setItem(KEY_CHARADA, JSON.stringify(charada));
    refreshAll();
}

function notify(message) {
    const toast = $("#toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}

/* =========================================================
   CONEXIÓN A INTERNET
   ========================================================= */

function showConnectionDialog(online) {
    const modal = $("#connectionModal");
    if (!modal) return;

    const card = modal.querySelector(".connection-modal");

    if (card) {
        card.classList.toggle("offline", !online);
    }

    $("#connectionModalTitle").textContent =
        online ? "Con conexión" : "Sin conexión";

    $("#connectionModalText").textContent = online
        ? "BOLITA MOVILE detecta conexión a Internet. La consulta de cada fuente de sorteos se verifica por separado."
        : "No se detecta conexión a Internet. Puedes seguir usando el historial guardado; la importación web no estará disponible.";

    modal.hidden = false;
}

async function updateConnectionState(showDialog = false) {
    let online = false;

    if (navigator.onLine) {
        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 5000);

        try {
            await fetch(
                "https://connectivitycheck.gstatic.com/generate_204",
                {
                    method: "GET",
                    mode: "no-cors",
                    cache: "no-store",
                    signal: controller.signal
                }
            );

            online = true;
        } catch {
            online = false;
        } finally {
            clearTimeout(timeout);
        }
    }

    const status = $("#connectionStatus");
    const text = $("#connectionText");
    const banner = $("#connectionBanner");

    if (status) status.classList.toggle("offline", !online);
    if (text) text.textContent = online ? "ONLINE" : "SIN CONEXIÓN";
    if (banner) banner.hidden = online;

    if (
        showDialog ||
        lastOnlineState === null ||
        online !== lastOnlineState
    ) {
        showConnectionDialog(online);
    }

    lastOnlineState = online;
}

$("#connectionModalClose")?.addEventListener("click", () => {
    $("#connectionModal").hidden = true;
});

$("#connectionModal")?.addEventListener("click", e => {
    if (e.target.id === "connectionModal") {
        e.currentTarget.hidden = true;
    }
});

/* =========================================================
   EVENTOS DE CONEXIÓN
   ========================================================= */

window.addEventListener("online", () => {
    updateConnectionState(true);
});

window.addEventListener("offline", () => {
    updateConnectionState(true);
});

setInterval(() => {
    updateConnectionState();
}, 15000);

/* =========================================================
   UTILIDADES
   ========================================================= */

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[c]);
}

function pad(number) {
    return String(number).padStart(2, "0");
}

function parseDate(value) {
    value = String(value || "").trim();

    let match = value.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})$/
    );

    if (match) {
        return `${match[1]}-${pad(match[2])}-${pad(match[3])}`;
    }

    match = value.match(
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
    );

    if (match) {
        return `${match[3]}-${pad(match[1] === "0" ? 1 : match[2])}-${pad(match[1])}`;
    }

    throw Error("Fecha no válida. Usa AAAA-MM-DD o DD/MM/AAAA.");
}

function normalizeRow(row) {
    const date = parseDate(row.fecha);
    const number = Number(String(row.numero).trim());

    if (!Number.isInteger(number) || number < 0 || number > 99) {
        throw Error("El número debe estar entre 00 y 99.");
    }

    const id = row.id || (
        globalThis.crypto?.randomUUID
            ? globalThis.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`
    );

    return {
        id,
        fecha: date,
        numero: pad(number),
        origen: String(row.origen || "").trim(),
        resultado_original: String(row.resultado_original || "").trim()
    };
}

function keyOf(row) {
    return `${row.fecha}|${row.numero}|${row.origen}`;
}

function addRows(rows) {
    const seen = new Set(history.map(keyOf));
    let added = 0;

    for (const raw of rows) {
        const row = normalizeRow(raw);
        const key = keyOf(row);

        if (!seen.has(key)) {
            seen.add(key);
            history.push(row);
            added++;
        }
    }

    history.sort((a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.origen.localeCompare(b.origen)
    );

    save();

    return added;
}

/* =========================================================
   CSV
   ========================================================= */

function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        const next = text[i + 1];

        if (quoted) {
            if (c === '"' && next === '"') {
                field += '"';
                i++;
            } else if (c === '"') {
                quoted = false;
            } else {
                field += c;
            }
        } else if (c === '"') {
            quoted = true;
        } else if (c === "," || c === ";") {
            row.push(field);
            field = "";
        } else if (c === "\n" || c === "\r") {
            if (c === "\r" && next === "\n") i++;

            row.push(field);

            if (row.some(x => x.trim())) {
                rows.push(row);
            }

            row = [];
            field = "";
        } else {
            field += c;
        }
    }

    row.push(field);

    if (row.some(x => x.trim())) {
        rows.push(row);
    }

    if (!rows.length) return [];

    const headers = rows.shift().map(x =>
        x.trim().toLowerCase().replace(/^\ufeff/, "")
    );

    return rows.map(cols =>
        Object.fromEntries(
            headers.map((header, index) => [
                header,
                (cols[index] || "").trim()
            ])
        )
    );
}

async function readBundledCSV(name) {
    if (window.BolitaAssets && typeof window.BolitaAssets.readCsv === "function") {
        const content = window.BolitaAssets.readCsv(name);
        if (content) return content;
    }
    const response = await fetch("./data/" + name);
    if (!response.ok) throw Error("No se pudo cargar " + name);
    return await response.text();
}

async function initializeLocalData() {
    try {
        if (localStorage.getItem(KEY_HISTORY) === null) {
            history = parseCSV(await readBundledCSV("resultados.csv")).map(normalizeRow);
            localStorage.setItem(KEY_HISTORY, JSON.stringify(history));
        } else {
            history = load(KEY_HISTORY, []);
        }
        const rows = parseCSV(await readBundledCSV("charada.csv"));
        const initialCharada = {};
        for (const row of rows) {
            const number = Number(row.numero);
            const meaning = String(row.significado || "").trim();
            if (Number.isInteger(number) && number >= 0 && number <= 99 && meaning) initialCharada[pad(number)] = meaning;
        }
        const savedCharada = load(KEY_CHARADA, {});
        charada = { ...initialCharada, ...savedCharada };
        localStorage.setItem(KEY_CHARADA, JSON.stringify(charada));
    } catch (error) {
        console.error("No se pudieron cargar los CSV iniciales:", error);
        history = load(KEY_HISTORY, []);
        charada = load(KEY_CHARADA, {});
    }
    refreshAll();
    renderLocalAnalysis();
}

function download(name, content, type = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(value) {
    value = String(value ?? "");

    return /[",\n;]/.test(value)
        ? `"${value.replace(/"/g, '""')}"`
        : value;
}

function toCSV(rows, headers) {
    return "\ufeff" + [
        headers.join(","),
        ...rows.map(row =>
            headers.map(header => csvEscape(row[header])).join(",")
        )
    ].join("\r\n");
}

function sortedRows(rows = history) {
    return [...rows].sort((a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.origen.localeCompare(b.origen)
    );
}

/* =========================================================
   ANÁLISIS ESTADÍSTICO
   ========================================================= */

function counters(rows) {
    const frequency = Object.fromEntries(
        Array.from({ length: 100 }, (_, i) => [pad(i), 0])
    );

    rows.forEach(row => {
        frequency[row.numero] = (frequency[row.numero] || 0) + 1;
    });

    return frequency;
}

function analysis(rows = history) {
    if (!rows.length) return null;

    const list = sortedRows(rows);
    const freq = counters(list);
    const last = {};

    list.forEach((row, index) => {
        last[row.numero] = index;
    });

    const delay = {};

    for (let i = 0; i < 100; i++) {
        const number = pad(i);

        delay[number] = last[number] === undefined
            ? null
            : list.length - 1 - last[number];
    }

    const flows = {};

    list.forEach(row => {
        (flows[row.origen || "Sin origen"] ??= []).push(row.numero);
    });

    const transitions = {};
    const lastByOrigin = {};

    for (const [origin, sequence] of Object.entries(flows)) {
        for (let i = 0; i < sequence.length - 1; i++) {
            transitions[sequence[i]] ??= {};

            transitions[sequence[i]][sequence[i + 1]] =
                (transitions[sequence[i]][sequence[i + 1]] || 0) + 1;
        }

        if (sequence.length) {
            lastByOrigin[origin] = sequence.at(-1);
        }
    }

    return {
        list,
        total: list.length,
        freq,
        delay,
        transitions,
        lastByOrigin,
        numbers: list.map(row => row.numero)
    };
}

function topEntries(object, comparator, limit = 10) {
    return Object.entries(object)
        .sort(comparator)
        .slice(0, limit);
}

function renderRankingList(target, items, subFn, valFn) {
    const element = $(target);
    if (!element) return;

    if (!items.length) {
        element.innerHTML = '<div class="empty">No hay datos disponibles.</div>';
        return;
    }

    element.innerHTML = items.map(([number, value], index) => `
        <div class="result-item">
            <span class="rank">${index + 1}.</span>
            <span class="ball">${esc(number)}</span>
            <div class="result-meta">
                <b>${esc(subFn(number, value))}</b>
                <small>${esc(valFn(number, value))}</small>
            </div>
            <span class="result-value">${esc(value)}</span>
        </div>
    `).join("");
}

/* =========================================================
   ESTADÍSTICAS
   ========================================================= */

function stat(label, value) {
    return `
        <div class="stat-card">
            <small>${esc(label)}</small>
            <b>${esc(value)}</b>
        </div>
    `;
}

function renderStats(data) {
    if (!data) {
        $("#statsSummary").innerHTML =
            stat("RESULTADOS", "0") +
            stat("NÚMEROS ÚNICOS", "0") +
            stat("PRIMERA FECHA", "—") +
            stat("ÚLTIMA FECHA", "—");

        ["#topFrequent", "#topRare", "#topDelayed"].forEach(selector => {
            $(selector).innerHTML =
                '<div class="empty">Agrega resultados para ver estadísticas.</div>';
        });

        $("#neverNumbers").innerHTML = "";
        return;
    }

    const unique = Object.values(data.freq).filter(v => v > 0).length;

    $("#statsSummary").innerHTML =
        stat("RESULTADOS", data.total.toLocaleString("es")) +
        stat("NÚMEROS ÚNICOS", unique) +
        stat("PRIMERA FECHA", data.list[0].fecha) +
        stat("ÚLTIMA FECHA", data.list.at(-1).fecha);

    const frequent = topEntries(
        data.freq,
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );

    renderRankingList(
        "#topFrequent",
        frequent,
        n => charada[n] || "Sin significado",
        (n, v) => `${(v / data.total * 100).toFixed(2)}% del historial`
    );

    const rare = topEntries(
        data.freq,
        (a, b) => a[1] - b[1] || a[0].localeCompare(b[0])
    );

    renderRankingList(
        "#topRare",
        rare,
        n => charada[n] || "Sin significado",
        () => "Apariciones históricas"
    );

    const delayed = Object.entries(data.delay)
        .sort((a, b) =>
            (b[1] === null ? Infinity : b[1]) -
            (a[1] === null ? Infinity : a[1])
        )
        .slice(0, 10);

    renderRankingList(
        "#topDelayed",
        delayed,
        n => charada[n] || "Sin significado",
        (_, v) => v === null
            ? "Nunca registrado"
            : `${v} resultados desde su última aparición`
    );

    $("#neverNumbers").innerHTML =
        Object.entries(data.freq)
            .filter(([, value]) => value === 0)
            .map(([number]) => `<span>${number}</span>`)
            .join("") ||
        "<span>Todos tienen apariciones</span>";
}

/* =========================================================
   ANÁLISIS LOCAL
   ========================================================= */

function renderLocalAnalysis() {
    const data = analysis();

    if (!data) {
        $("#localAnalysis").innerHTML =
            '<div class="empty"><b>Historial vacío</b>Importa resultados para activar el análisis.</div>';
        return;
    }

    const last = data.numbers.at(-1);
    const next = data.transitions[last] || {};

    const nextTotal = Object.values(next)
        .reduce((sum, value) => sum + value, 0);

    const nextTop = Object.entries(next)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    const recent = data.numbers.slice(-20);

    const recentFreq = Object.entries(
        recent.reduce((obj, number) => {
            obj[number] = (obj[number] || 0) + 1;
            return obj;
        }, {})
    )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    $("#localAnalysis").innerHTML = `
        <div class="stats-grid">
            ${stat("ÚLTIMO NÚMERO", last)}
            ${stat("RESULTADOS", data.total.toLocaleString("es"))}
        </div>

        <div class="panel">
            <div class="panel-head">
                <h3>Últimos 10 resultados</h3>
            </div>

            <div class="number-cloud">
                ${data.numbers.slice(-10).reverse().map(number =>
                    `<span>${number} ${esc(charada[number] || "")}</span>`
                ).join("")}
            </div>
        </div>

        <div class="panel">
            <div class="panel-head">
                <h3>Números que históricamente salieron después del ${last}</h3>
            </div>

            ${nextTotal
                ? nextTop.map(([number, count], index) => `
                    <div class="result-item">
                        <span class="rank">${index + 1}.</span>
                        <span class="ball">${number}</span>
                        <div class="result-meta">
                            <b>${esc(charada[number] || "Sin significado")}</b>
                            <small>${count} de ${nextTotal} transiciones observadas</small>
                            <div class="bar">
                                <span style="width:${count / nextTotal * 100}%"></span>
                            </div>
                        </div>
                        <span class="result-value">
                            ${(count / nextTotal * 100).toFixed(2)}%
                        </span>
                    </div>
                `).join("")
                : '<div class="empty">No hay transiciones históricas para ese número.</div>'
            }
        </div>

        <div class="panel">
            <div class="panel-head">
                <h3>Más frecuentes en los últimos 20 resultados</h3>
            </div>

            ${recentFreq.map(([number, count]) => `
                <div class="result-item">
                    <span class="ball">${number}</span>
                    <div class="result-meta">
                        <b>${esc(charada[number] || "Sin significado")}</b>
                        <small>${count} apariciones</small>
                    </div>
                </div>
            `).join("")}
        </div>

        <p class="disclaimer">
            Este análisis describe el historial; no predice el próximo sorteo.
            Los resultados anteriores no cambian las probabilidades de un sorteo independiente.
        </p>
    `;
}

/* =========================================================
   HISTORIAL
   ========================================================= */

function renderHistory() {
    const query = ($("#historySearch")?.value || "").toLowerCase();
    const state = $("#historyState")?.value || "";

    const rows = sortedRows(history)
        .filter(row =>
            (!state || row.origen.toLowerCase().includes(state.toLowerCase())) &&
            [
                row.fecha,
                row.numero,
                row.origen,
                row.resultado_original
            ].join(" ").toLowerCase().includes(query)
        )
        .reverse();

    $("#historyTable").innerHTML = rows.length
        ? `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>FECHA</th>
                        <th>NÚMERO</th>
                        <th>ORIGEN</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.slice(0, 250).map(row => `
                        <tr>
                            <td>${row.fecha}</td>
                            <td><b>${row.numero}</b></td>
                            <td>${esc(row.origen || "—")}</td>
                            <td>
                                <button class="action-link" data-delete="${esc(row.id)}">
                                    Eliminar
                                </button>
                            </td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>

            ${rows.length > 250
                ? `<p class="help">Mostrando 250 de ${rows.length} registros. Usa la búsqueda para filtrar.</p>`
                : ""
            }
        `
        : '<div class="empty">No hay registros que coincidan.</div>';
}

/* =========================================================
   RANKING
   ========================================================= */

function renderRanking() {
    const data = analysis();

    if (!data) {
        $("#rankingResults").innerHTML =
            '<div class="empty">No hay historial para calcular el ranking.</div>';
        return;
    }

    const recent = {};

    data.numbers.slice(-40).forEach(number => {
        recent[number] = (recent[number] || 0) + 1;
    });

    const next = {};

    Object.values(data.lastByOrigin).forEach(number => {
        Object.entries(data.transitions[number] || {}).forEach(([key, value]) => {
            next[key] = (next[key] || 0) + value;
        });
    });

    const maxHistory = Math.max(...Object.values(data.freq), 1);
    const maxRecent = Math.max(...Object.values(recent), 1);
    const maxTransitions = Math.max(...Object.values(next), 0);

    const rows = [];

    for (let i = 0; i < 100; i++) {
        const number = pad(i);

        const h = data.freq[number] / maxHistory;
        const r = (recent[number] || 0) / maxRecent;
        const t = maxTransitions
            ? (next[number] || 0) / maxTransitions
            : 0;

        const score = maxTransitions
            ? h * 0.4 + r * 0.4 + t * 0.2
            : h * 0.5 + r * 0.5;

        rows.push({
            n: number,
            score,
            h: data.freq[number],
            r: recent[number] || 0,
            t: next[number] || 0
        });
    }

    rows.sort((a, b) =>
        b.score - a.score ||
        b.r - a.r ||
        b.h - a.h ||
        a.n.localeCompare(b.n)
    );

    const lastDate = data.list.at(-1).fecha;
    const date = new Date(`${lastDate}T12:00:00`);

    date.setDate(date.getDate() + 1);

    const target = [
        date.getFullYear(),
        pad(date.getMonth() + 1),
        pad(date.getDate())
    ].join("-");

    const limit = Number($("#rankingLimit").value || 10);

    $("#rankingResults").innerHTML = `
        <div class="notice">
            <div>
                <b>Fecha de referencia: ${target}</b>
                <p>
                    Último día registrado: ${lastDate} · ${data.total} resultados.
                    Método: 40% historial + 40% últimos 40 + 20% transiciones
                    ${maxTransitions ? "" : " (sin transiciones: 50% + 50%)"}.
                </p>
            </div>
        </div>

        ${rows.slice(0, limit).map((row, index) => `
            <div class="result-item">
                <span class="rank">${index + 1}.</span>
                <span class="ball">${row.n}</span>
                <div class="result-meta">
                    <b>${esc(charada[row.n] || "Sin significado disponible")}</b>
                    <small>
                        Historial ${row.h} · Recientes ${row.r} · Transiciones ${row.t}
                    </small>
                    <div class="bar">
                        <span style="width:${row.score * 100}%"></span>
                    </div>
                </div>
                <span class="result-value">${(row.score * 100).toFixed(1)}</span>
            </div>
        `).join("")}

        <p class="disclaimer">
            El índice es una puntuación comparativa del historial,
            no una probabilidad real de que salga el número.
        </p>
    `;
}

/* =========================================================
   DECENAS MÁS FUERTES
   ========================================================= */

function tensForState(state) {
    const groups = {};

    history
        .filter(row =>
            row.origen.toLowerCase().startsWith(state.toLowerCase() + " ")
        )
        .forEach(row => {
            (groups[row.origen] ??= []).push(row);
        });

    const lastDraws = [];
    const counts = {};
    let total = 0;

    for (const [origin, rows] of Object.entries(groups)) {
        rows.sort((a, b) => a.fecha.localeCompare(b.fecha));

        const last = rows.at(-1);

        lastDraws.push({ origin, last });

        for (let i = 0; i < rows.length - 1; i++) {
            if (rows[i].numero === last.numero) {
                const decade = Math.floor(Number(rows[i + 1].numero) / 10) * 10;

                const label = `${pad(decade)}-${pad(decade + 9)}`;

                counts[label] = (counts[label] || 0) + 1;
                total++;
            }
        }
    }

    return {
        lastDraws,
        counts,
        total,
        groups
    };
}

function renderTens() {
    if (!history.length) {
        $("#tensResults").innerHTML =
            '<div class="empty">Carga resultados para calcular decenas.</div>';
        return;
    }

    $("#tensResults").innerHTML = STATES.map(state => {
        const result = tensForState(state);

        const entries = Object.entries(result.counts)
            .sort((a, b) =>
                b[1] - a[1] ||
                a[0].localeCompare(b[0])
            );

        let body = result.lastDraws.length
            ? `
                <p class="help">Últimos tiros por origen:</p>

                ${result.lastDraws.map(item => `
                    <div class="result-item">
                        <div class="result-meta">
                            <b>${esc(item.origin)}</b>
                            <small>${item.last.fecha}</small>
                        </div>
                        <span class="ball">${item.last.numero}</span>
                    </div>
                `).join("")}
            `
            : '<div class="empty">No hay datos de este estado.</div>';

        if (result.total) {
            body += `
                <h4>Decenas después de repeticiones históricas de esos últimos números</h4>

                ${entries.map(([decade, count], index) => `
                    <div class="result-item">
                        <span class="rank">${index + 1}.</span>
                        <div class="result-meta">
                            <b>Decena ${decade}</b>
                            <small>${count} de ${result.total} casos</small>
                            <div class="bar">
                                <span style="width:${count / result.total * 100}%"></span>
                            </div>
                        </div>
                        <span class="result-value">
                            ${(count / result.total * 100).toFixed(2)}%
                        </span>
                    </div>
                `).join("")}
            `;
        } else {
            const fallback = {};
            let count = 0;

            Object.values(result.groups).flat().forEach(row => {
                const decade = Math.floor(Number(row.numero) / 10) * 10;
                const label = `${pad(decade)}-${pad(decade + 9)}`;

                fallback[label] = (fallback[label] || 0) + 1;
                count++;
            });

            const values = Object.entries(fallback)
                .sort((a, b) => b[1] - a[1]);

            body += `
                <p class="help">
                    No hay transiciones específicas suficientes.
                    Distribución histórica general (${count} resultados):
                </p>

                ${values.map(([decade, amount], index) => `
                    <div class="result-item">
                        <span class="rank">${index + 1}.</span>
                        <div class="result-meta">
                            <b>Decena ${decade}</b>
                            <small>${amount} resultados</small>
                        </div>
                        <span class="result-value">
                            ${count ? (amount / count * 100).toFixed(2) : "0.00"}%
                        </span>
                    </div>
                `).join("")}
            `;
        }

        return `
            <div class="panel">
                <div class="panel-head">
                    <h3>${state.toUpperCase()}</h3>
                    <span class="pill">${result.total} TRANSICIONES</span>
                </div>
                ${body}
            </div>
        `;
    }).join("") + `
        <p class="disclaimer">
            Porcentajes empíricos del historial, no probabilidades reales ni garantías.
            Se separan juegos y horarios porque cada origen mantiene su propia secuencia.
        </p>
    `;
}

/* =========================================================
   CHARADA Y ASOCIACIONES
   ========================================================= */

function words(text) {
    const normalized = String(text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    const ignore = new Set([
        "de", "del", "la", "las", "el", "los",
        "un", "una", "unos", "unas", "y", "o",
        "a", "en", "con", "por", "para", "que"
    ]);

    return new Set(
        (normalized.match(/[a-z0-9]+/g) || [])
            .filter(word => !ignore.has(word))
    );
}

function associations(number) {
    const base = words(charada[number] || "");

    if (!base.size) return [];

    const data = analysis();
    const candidates = [];

    for (let i = 0; i < 100; i++) {
        const key = pad(i);

        if (key === number) continue;

        const shared = [...base].filter(word =>
            words(charada[key] || "").has(word)
        );

        if (!shared.length) continue;

        const transitions = data?.transitions[number]?.[key] || 0;

        candidates.push({
            n: key,
            meaning: charada[key],
            shared,
            transitions,
            score: shared.length * 10 + transitions
        });
    }

    return candidates
        .sort((a, b) =>
            b.score - a.score ||
            b.transitions - a.transitions ||
            a.n.localeCompare(b.n)
        )
        .slice(0, 8);
}

function renderDateResults(date) {
    const rows = sortedRows(
        history.filter(row => row.fecha === date)
    );

    $("#dateResults").innerHTML = rows.length
        ? rows.map(row => {
            const related = associations(row.numero);

            return `
                <div class="panel">
                    <div class="panel-head">
                        <h3>${esc(row.origen || "Resultado")}</h3>
                        <span class="ball">${row.numero}</span>
                    </div>

                    <p class="help">
                        Original: ${esc(row.resultado_original || "No indicado")}
                        · ${row.fecha}<br>
                        Charada:
                        <b>${esc(charada[row.numero] || "Sin significado cargado")}</b>
                    </p>

                    <h4>Asociaciones de charada</h4>

                    ${related.length
                        ? related.map(item => `
                            <div class="result-item">
                                <span class="ball">${item.n}</span>
                                <div class="result-meta">
                                    <b>${esc(item.meaning)}</b>
                                    <small>
                                        Coincidencias: ${esc(item.shared.join(", "))}
                                        · transiciones: ${item.transitions}
                                    </small>
                                </div>
                            </div>
                        `).join("")
                        : '<p class="help">No se encontraron significados con palabras compartidas.</p>'
                    }
                </div>
            `;
        }).join("")
        : '<div class="empty">No hay resultados guardados para esta fecha. Importa un CSV o agrega los resultados manualmente.</div>';
}

function renderCharada() {
    const query = ($("#charadaSearch")?.value || "").toLowerCase();

    const entries = Object.entries(charada)
        .filter(([number, meaning]) =>
            `${number} ${meaning}`.toLowerCase().includes(query)
        )
        .sort((a, b) => a[0].localeCompare(b[0]));

    $("#charadaCount").textContent =
        `${Object.keys(charada).length} significados`;

    $("#charadaResults").innerHTML = entries.length
        ? entries.slice(0, 100).map(([number, meaning]) => `
            <div class="result-item">
                <span class="ball">${number}</span>
                <div class="result-meta">
                    <b>${esc(meaning)}</b>
                </div>
                <button class="action-link" data-edit-charada="${number}">
                    Editar
                </button>
            </div>
        `).join("")
        : '<div class="empty">No hay coincidencias. Importa tu archivo charada.csv.</div>';
}

/* =========================================================
   IMPORTACIÓN WEB DE RESULTADOS
   ========================================================= */

function parseDrawings(state, text) {
    const games = state === "Georgia"
        ? ["Cash 3", "Cash 4"]
        : state === "Florida"
            ? ["Pick 3", "Pick 4"]
            : ["Numbers", "Win 4"];

    const found = [];
    const months = {
        jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
        apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
        aug: 8, august: 8, sep: 9, sept: 9, september: 9,
        oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
    };

    const lines = String(text || "")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, "\n")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .split(/\r?\n/);

    let currentGame = "";
    let currentMonth = null;
    let currentYear = new Date().getFullYear();

    function extractDate(value) {
        const match = String(value).match(
            /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?/i
        ) || String(value).match(
            /^([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i
        );

        if (!match) return null;
        const month = months[match[1].toLowerCase()];
        const day = Number(match[2]);
        const year = match[3] ? Number(match[3]) : currentYear;
        if (!month || day < 1 || day > 31) return null;

        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
        return `${year}-${pad(month)}-${pad(day)}`;
    }

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const cleanLine = line.replace(/[#*_\`\[\]]/g, "");
        for (const game of games) {
            const pattern = new RegExp(`\\b${game.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
            if (pattern.test(cleanLine)) {
                currentGame = game;
                break;
            }
        }

        const monthHeader = cleanLine.match(
            /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i
        );
        if (monthHeader) {
            currentMonth = months[monthHeader[1].toLowerCase()];
            currentYear = Number(monthHeader[2]);
        }

        if (!line.includes("|") || !currentGame) continue;
        const cells = line.split("|").map(cell => cell.trim());
        if (!cells.length || cells.every(cell => !cell)) continue;
        if (cells.every(cell => /^:?-+:?$/.test(cell))) continue;
        if (cells.some(cell => /^\s*date\s*$/i.test(cell))) continue;

        const dateIndex = cells.findIndex(cell =>
            /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+)?[A-Za-z]+\s+\d{1,2}(?:,?\s+\d{4})?$/i.test(cell)
        );
        if (dateIndex < 0) continue;

        const date = extractDate(cells[dateIndex]);
        if (!date) continue;

        const periods = ["Midday", "Evening", "Night"];
        for (let i = dateIndex + 1; i < cells.length; i++) {
            const resultMatch = cells[i].match(/\b(\d{3,4})\b/);
            if (!resultMatch) continue;

            const original = resultMatch[1];
            const period = periods[i - dateIndex - 1] || "Evening";
            found.push({
                fecha: date,
                numero: original.slice(-2),
                origen: `${state} ${currentGame} ${period}`,
                resultado_original: original
            });
        }
    }

    return found;
}
async function tryWebImport(states, feedback = "#webMessage") {
    const box = $(feedback);

    if (!box) return;

    box.className = "feedback";

    if (!states.length) {
        box.className = "feedback error";
        box.textContent = "Selecciona al menos un estado.";
        return;
    }

    if (!navigator.onLine) {
        box.className = "feedback error";
        box.textContent =
            "No se detecta conexión a Internet. Comprueba tu conexión e inténtalo nuevamente.";

        updateConnectionState(true);
        return;
    }

    box.textContent = "Consultando fuentes de resultados…";

    let all = [];
    const errors = [];

    for (const state of states) {
        try {
            const controller = new AbortController();

            const timeout = setTimeout(() => {
                controller.abort();
            }, 25000);

            let response;

            try {
                const readerURL = "https://r.jina.ai/" + URLS[state];

                response = await fetch(readerURL, {
                    method: "GET",
                    cache: "no-store",
                    signal: controller.signal,
                    headers: {
                        "Accept": "text/plain",
                        "X-Return-Format": "markdown"
                    }
                });
            } finally {
                clearTimeout(timeout);
            }

            if (!response.ok) {
                throw Error(`Error HTTP ${response.status}`);
            }

            const page = await response.text();
            const rows = parseDrawings(state, page);
            if (!rows.length) {
                console.warn("Formato de Lottery Logs no reconocido para " + state, page.slice(0, 1200));
            }

            if (!rows.length) {
                errors.push(
                    `${state}: no se encontraron resultados reconocibles.`
                );
            } else {
                all.push(...rows);
            }

        } catch (error) {
            if (error.name === "AbortError") {
                errors.push(`${state}: la consulta tardó demasiado.`);
            } else {
                errors.push(
                    `${state}: ${error.message || "No se pudo consultar la fuente."}`
                );
            }
        }
    }

    if (all.length) {
        const added = addRows(all);

        box.className = "feedback success";

        box.textContent =
            `Consulta terminada.\n` +
            `Resultados encontrados: ${all.length}\n` +
            `Resultados nuevos guardados: ${added}` +
            (errors.length
                ? `\n\nAvisos:\n${errors.join("\n")}`
                : "");

    } else {
        box.className = "feedback error";

        box.textContent =
            "No se pudo importar ningún resultado.\n\n" +
            errors.join("\n") +
            "\n\nPuedes importar los resultados mediante un archivo CSV.";
    }
}


/* =========================================================
   ÚLTIMOS TIROS POR ESTADO
   ========================================================= */

let latestSelectedState = "Florida";

function renderLatestDraws() {
    const target = $("#latestResults");
    if (!target) return;
    const rows = sortedRows(history.filter(row => {
        const origin = String(row.origen || "").toLowerCase();
        const state = latestSelectedState.toLowerCase();
        return origin.startsWith(state) ||
            (state === "new york" && origin.startsWith("nueva york"));
    })).reverse();

    if (!rows.length) {
        target.innerHTML = '<div class="panel"><div class="empty"><b>No hay tiros guardados</b>Actualiza desde Internet para consultar los resultados recientes de este estado.</div></div>';
        return;
    }

    const latestDate = rows[0].fecha;
    const latestDayRows = rows.filter(row => row.fecha === latestDate);
    const grouped = {};
    latestDayRows.forEach(row => {
        const origin = row.origen || "Sorteo";
        (grouped[origin] ??= []).push(row);
    });

    const older = rows.filter(row => row.fecha !== latestDate).slice(0, 18);
    target.innerHTML = `
      <div class="latest-date-heading">
        <span>ÚLTIMA FECHA DISPONIBLE</span>
        <b>${esc(latestDate)}</b>
      </div>
      ${Object.entries(grouped).map(([origin, draws]) => `
        <div class="panel latest-draw-card">
          <div class="panel-head"><h3>${esc(origin)}</h3><span class="pill">ÚLTIMO TIRO</span></div>
          <div class="latest-balls">
            ${draws.map(row => `
              <div class="latest-ball-wrap">
                <span class="latest-ball">${esc(row.numero)}</span>
                <small>${esc(row.origen.split(" ").slice(-1)[0] || "Resultado")}</small>
                ${row.resultado_original ? `<small>Original: ${esc(row.resultado_original)}</small>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      `).join("")}
      <div class="panel">
        <div class="panel-head"><h3>Últimas tiradas anteriores</h3><span class="muted tiny">HISTORIAL LOCAL</span></div>
        ${older.length ? older.map(row => `
          <div class="result-item">
            <div class="result-meta"><b>${esc(row.origen)}</b><small>${esc(row.fecha)}</small></div>
            <span class="ball">${esc(row.numero)}</span>
            ${row.resultado_original ? `<span class="result-value">${esc(row.resultado_original)}</span>` : ""}
          </div>
        `).join("") : '<div class="empty">No hay fechas anteriores guardadas.</div>'}
      </div>
    `;
}

$("[data-latest-state]").forEach(button => {
    button.addEventListener("click", () => {
        latestSelectedState = button.dataset.latestState;
        $("[data-latest-state]").forEach(tab =>
            tab.classList.toggle("active", tab === button)
        );
        renderLatestDraws();
    });
});

$("#latestRefresh").onclick = async () => {
    const box = $("#latestMessage");
    const button = $("#latestRefresh");
    button.disabled = true;
    box.className = "feedback";
    box.textContent = "Consultando Lottery Logs…";
    await tryWebImport([latestSelectedState], "#latestMessage");
    renderLatestDraws();
    button.disabled = false;
};


/* =========================================================
   NAVEGACIÓN
   ========================================================= */

function refreshActive() {
    const id = $(".screen.active")?.id;

    if (id === "analisis") renderLocalAnalysis();
    if (id === "fuertes") renderRanking();
    if (id === "decenas") renderTens();
    if (id === "ultimos") renderLatestDraws();
}

function go(id) {
    $$(".screen").forEach(screen => {
        screen.classList.toggle("active", screen.id === id);
    });

    $$("[data-screen]").forEach(button => {
        button.classList.toggle(
            "active",
            button.classList.contains("nav-item") &&
            button.dataset.screen === id
        );
    });

    if (id === "estadisticas") {
        renderStats(analysis());
    }

    refreshActive();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

$$("[data-screen]").forEach(button => {
    button.addEventListener("click", () => {
        go(button.dataset.screen);
    });
});

/* =========================================================
   IMPORTAR CSV
   ========================================================= */

$("#csvFile").addEventListener("change", async event => {
    const file = event.target.files[0];

    if (!file) return;

    try {
        const rows = parseCSV(await file.text());

        if (!rows.length) {
            throw Error("El archivo no contiene filas.");
        }

        const added = addRows(rows);

        $("#csvMessage").className = "feedback success";
        $("#csvMessage").textContent =
            `CSV procesado: ${rows.length} filas leídas; ${added} registros nuevos añadidos.`;

    } catch (error) {
        $("#csvMessage").className = "feedback error";
        $("#csvMessage").textContent = error.message;
    }

    event.target.value = "";
});

$("#downloadTemplate").onclick = () => {
    download(
        "plantilla_resultados.csv",
        "fecha,numero,origen,resultado_original\r\n2026-12-27,07,Florida Pick 3 Midday,407\r\n",
        "text/csv;charset=utf-8"
    );
};

$("#exportCsv").onclick = () => {
    download(
        "resultados.csv",
        toCSV(sortedRows(), [
            "fecha",
            "numero",
            "origen",
            "resultado_original"
        ]),
        "text/csv;charset=utf-8"
    );

    notify("Historial CSV exportado");
};

/* =========================================================
   FECHAS
   ========================================================= */

$("#manualDate").value = new Date().toISOString().slice(0, 10);

$("#queryDate").value = new Date(
    Date.now() - 86400000
).toISOString().slice(0, 10);

/* =========================================================
   RESULTADOS MANUALES
   ========================================================= */

$("#manualForm").onsubmit = event => {
    event.preventDefault();

    try {
        const state = $("#manualState").value;
        const game = $("#manualGame").value.trim();

        const origin = state === "Otro"
            ? game || "Otro"
            : `${state}${game ? " " + game : ""}`;

        const added = addRows([{
            fecha: $("#manualDate").value,
            numero: $("#manualNumber").value,
            origen: origin,
            resultado_original: $("#manualOriginal").value
        }]);

        $("#manualMessage").className = "feedback success";

        $("#manualMessage").textContent = added
            ? "Resultado guardado correctamente."
            : "Ese resultado ya existía y no se duplicó.";

        event.target.reset();

        $("#manualDate").value = new Date()
            .toISOString()
            .slice(0, 10);

    } catch (error) {
        $("#manualMessage").className = "feedback error";
        $("#manualMessage").textContent = error.message;
    }
};

/* =========================================================
   IMPORTACIÓN WEB
   ========================================================= */

$("#webImport").onclick = () => {
    tryWebImport(
        $$(".stateCheck:checked").map(element => element.value)
    );
};

$("#dateForm").onsubmit = event => {
    event.preventDefault();
    renderDateResults($("#queryDate").value);
};

$("#dateWeb").onclick = () => {
    tryWebImport(
        $$(".stateCheck:checked").map(element => element.value),
        "#dateWebMessage"
    );
};

/* =========================================================
   FILTROS DEL HISTORIAL
   ========================================================= */

$("#historySearch").oninput = renderHistory;
$("#historyState").onchange = renderHistory;

$("#historyTable").onclick = event => {
    const button = event.target.closest("[data-delete]");

    if (!button) return;

    const row = history.find(item => item.id === button.dataset.delete);

    if (!row) return;

    if (!confirm(`¿Eliminar el resultado ${row.numero} del ${row.fecha}?`)) {
        return;
    }

    history = history.filter(item => item.id !== row.id);

    save();

    notify("Registro eliminado");
};

/* =========================================================
   CALCULAR RANKING
   ========================================================= */

$("#calculateRanking").onclick = renderRanking;

/* =========================================================
   SIMULACIÓN
   ========================================================= */

$("#runSimulation").onclick = async () => {
    const count = Number($("#simulationCount").value);

    const button = $("#runSimulation");
    const progress = $("#simProgress");
    const bar = progress.querySelector("span");

    if (!Number.isInteger(count) || count < 1 || count > 10000000) {
        notify("Cantidad de simulaciones no válida.");
        return;
    }

    button.disabled = true;
    progress.classList.add("show");
    bar.style.width = "0%";

    $("#simulationResults").innerHTML =
        '<p class="help">Generando números aleatorios…</p>';

    const counts = new Uint32Array(100);
    const chunk = 25000;

    let done = 0;

    while (done < count) {
        const end = Math.min(done + chunk, count);

        for (let i = done; i < end; i++) {
            counts[Math.floor(Math.random() * 100)]++;
        }

        done = end;

        bar.style.width = `${done / count * 100}%`;

        await new Promise(resolve => setTimeout(resolve, 0));
    }

    const top = Array.from(counts, (value, index) => ({
        n: pad(index),
        v: value
    }))
        .sort((a, b) =>
            b.v - a.v ||
            a.n.localeCompare(b.n)
        )
        .slice(0, 10);

    const data = analysis();

    const historical = data
        ? Object.entries(data.freq)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(item => item[0])
        : [];

    const overlap = top
        .map(item => item.n)
        .filter(number => historical.includes(number));

    $("#simulationResults").innerHTML = `
        <div class="panel-head">
            <h3>Top 10 de la simulación</h3>
            <span class="muted tiny">
                ${count.toLocaleString("es")} PRUEBAS
            </span>
        </div>

        ${top.map((item, index) => `
            <div class="result-item">
                <span class="rank">${index + 1}.</span>
                <span class="ball">${item.n}</span>
                <div class="result-meta">
                    <b>${esc(charada[item.n] || "Sin significado")}</b>
                    <small>${item.v.toLocaleString("es")} apariciones</small>
                </div>
                <span class="result-value">
                    ${(item.v / count * 100).toFixed(3)}%
                </span>
            </div>
        `).join("")}

        <p class="help">
            Coincidencias con el top 10 histórico:
            ${overlap.length ? overlap.join(", ") : "ninguna"}
            (${overlap.length}/10).
        </p>

        <p class="disclaimer">
            La simulación es aleatoria y no predice sorteos reales.
        </p>
    `;

    button.disabled = false;

    notify("Simulación terminada");
};

/* =========================================================
   IMPORTAR CHARADA
   ========================================================= */

$("#charadaSearch").oninput = renderCharada;

$("#charadaFile").onchange = async event => {
    const file = event.target.files[0];

    if (!file) return;

    try {
        const rows = parseCSV(await file.text());
        const next = { ...charada };

        for (const row of rows) {
            let number = Number(row.numero);

            if (number === 100) number = 0;

            if (
                Number.isInteger(number) &&
                number >= 0 &&
                number <= 99 &&
                String(row.significado || "").trim()
            ) {
                next[pad(number)] = String(row.significado).trim();
            }
        }

        charada = next;

        save();

        $("#charadaMessage").className = "feedback success";

        $("#charadaMessage").textContent =
            `Tabla importada. ${Object.keys(charada).length} significados disponibles.`;

    } catch (error) {
        $("#charadaMessage").className = "feedback error";
        $("#charadaMessage").textContent = error.message;
    }

    event.target.value = "";
};

/* =========================================================
   EDITAR CHARADA
   ========================================================= */

$("#charadaForm").onsubmit = event => {
    event.preventDefault();

    const number = Number($("#charadaNumber").value);
    const meaning = $("#charadaMeaning").value.trim();

    if (
        !Number.isInteger(number) ||
        number < 0 ||
        number > 99 ||
        !meaning
    ) {
        notify("Número o significado no válido");
        return;
    }

    charada[pad(number)] = meaning;

    save();

    event.target.reset();

    notify("Significado guardado");
};

$("#charadaResults").onclick = event => {
    const button = event.target.closest("[data-edit-charada]");

    if (!button) return;

    const number = button.dataset.editCharada;

    $("#charadaNumber").value = number;
    $("#charadaMeaning").value = charada[number] || "";

    $("#charadaNumber").focus();
};

$("#exportCharada").onclick = () => {
    download(
        "charada.csv",
        toCSV(
            Object.entries(charada).map(([numero, significado]) => ({
                numero,
                significado
            })),
            ["numero", "significado"]
        ),
        "text/csv;charset=utf-8"
    );
};

$("#clearCharada").onclick = () => {
    if (confirm("¿Borrar toda la tabla de charada?")) {
        charada = {};
        save();
        notify("Tabla de charada borrada");
    }
};

/* =========================================================
   INFORME
   ========================================================= */

function makeReport() {
    const data = analysis();

    let output =
        "BOLITA MOVILE - INFORME LOCAL\n" +
        "=".repeat(55) +
        "\n";

    output += `Resultados: ${history.length}\n`;

    if (data) {
        output += `Primer resultado: ${data.list[0].fecha}\n`;
        output += `Último resultado: ${data.list.at(-1).fecha}\n`;

        output += "\nTOP 10 HISTÓRICO\n";

        topEntries(
            data.freq,
            (a, b) => b[1] - a[1]
        ).forEach(([number, count], index) => {
            output +=
                `${index + 1}. ${number} | ${count} | ` +
                `${(count / data.total * 100).toFixed(2)}% | ` +
                `${charada[number] || ""}\n`;
        });

        output += "\nTOP 10 ATRASADOS\n";

        Object.entries(data.delay)
            .sort((a, b) =>
                (b[1] ?? Infinity) - (a[1] ?? Infinity)
            )
            .slice(0, 10)
            .forEach(([number, delay]) => {
                output += `${number} | ${delay === null ? "Nunca" : delay}\n`;
            });
    }

    output +=
        "\nNOTA: los análisis históricos no predicen resultados futuros.\n";

    return output;
}

$("#downloadReport").onclick = () => {
    download("informe_bolita.txt", makeReport());

    $("#reportMessage").textContent = "Informe TXT generado.";
};

/* =========================================================
   RESPALDO Y RESTAURACIÓN
   ========================================================= */

$("#exportAll").onclick = () => {
    download(
        "respaldo_bolita_ai.json",
        JSON.stringify({
            version: 2,
            history,
            charada
        }, null, 2),
        "application/json"
    );
};

$("#restoreJson").onchange = async event => {
    const file = event.target.files[0];

    if (!file) return;

    try {
        const data = JSON.parse(await file.text());

        if (
            !Array.isArray(data.history) ||
            !data.charada ||
            typeof data.charada !== "object" ||
            Array.isArray(data.charada)
        ) {
            throw Error("El respaldo no tiene el formato esperado.");
        }

        const restoredHistory = data.history.map(normalizeRow);
        const restoredCharada = {};

        for (const [key, value] of Object.entries(data.charada)) {
            const number = Number(key);

            if (
                Number.isInteger(number) &&
                number >= 0 &&
                number <= 99 &&
                typeof value === "string"
            ) {
                restoredCharada[pad(number)] = value;
            }
        }

        history = restoredHistory;
        charada = restoredCharada;

        save();

        $("#reportMessage").textContent =
            "Respaldo restaurado correctamente.";

    } catch (error) {
        $("#reportMessage").textContent =
            "No se pudo restaurar: " + error.message;
    }

    event.target.value = "";
};

/* =========================================================
   BORRAR HISTORIAL
   ========================================================= */

$("#clearHistory").onclick = () => {
    if (confirm(
        "¿Seguro que quieres borrar TODO el historial? Esta acción no se puede deshacer. Exporta un respaldo antes."
    )) {
        history = [];

        save();

        notify("Historial borrado");
    }
};

/* =========================================================
   ATAJOS
   ========================================================= */

$("#settingsShortcut")?.addEventListener("click", () => {
    go("configuracion");
});

/* =========================================================
   ACTUALIZAR TODAS LAS PANTALLAS
   ========================================================= */

function refreshAll() {
    const data = analysis();

    $("#homeCount").textContent =
        `${history.length.toLocaleString("es")} RESULTADOS`;

    $("#historyCount").textContent =
        `${history.length} registros`;

    $("#settingsCount").textContent =
        `${history.length} registros`;

    renderStats(data);
    renderHistory();
    renderCharada();

    if ($("#ultimos")?.classList.contains("active")) {
        renderLatestDraws();
    }

    if ($("#decenas")?.classList.contains("active")) {
        renderTens();
    }

    if ($("#analisis")?.classList.contains("active")) {
        renderLocalAnalysis();
    }

    if ($("#fuertes")?.classList.contains("active")) {
        renderRanking();
    }
}

/* =========================================================
   INICIO DE BOLITA AI
   ========================================================= */

initializeLocalData();

updateConnectionState(true);

if (
    "serviceWorker" in navigator &&
    location.protocol.startsWith("http")
) {
    navigator.serviceWorker
        .register("./sw.js")
        .catch(error => {
            console.warn(
                "No se pudo registrar el Service Worker:",
                error
            );
        });
}

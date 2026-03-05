#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

// --- CSV Parser (no dependencies) ---
function parseCSV(text) {
  const rows = [];
  let current = "";
  let inQuotes = false;
  let row = [];

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        row.push(current);
        current = "";
      } else if (char === "\n" || (char === "\r" && next === "\n")) {
        row.push(current);
        current = "";
        if (row.length > 1) rows.push(row);
        row = [];
        if (char === "\r") i++;
      } else {
        current += char;
      }
    }
  }

  if (current || row.length) {
    row.push(current);
    if (row.length > 1) rows.push(row);
  }

  const headers = rows[0];
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => (obj[h.trim()] = (r[i] || "").trim()));
    return obj;
  });
}

// --- Helpers ---
function getHTMLPages(rows) {
  const pages = {};
  for (const row of rows) {
    const type = row["Tipo di contenuto"] || row["Content Type"] || "";
    if (!type.includes("text/html")) continue;
    const url = row["Indirizzo"] || row["Address"] || "";
    if (!url) continue;
    pages[url] = {
      status: row["Codice di stato"] || row["Status Code"] || "",
      stato: row["Stato"] || row["Status"] || "",
      title: row["Titolo 1"] || row["Title 1"] || "",
    };
  }
  return pages;
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function normalizePath(url) {
  try {
    const u = new URL(url);
    return u.pathname.replace(/\/+$/, "") || "/";
  } catch {
    return url;
  }
}

// --- Main ---
function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.log("Uso: node compare-crawls.js <live.csv> <staging.csv> [output.md]");
    console.log("");
    console.log("Esempio:");
    console.log("  node compare-crawls.js live.csv staging.csv report.md");
    process.exit(1);
  }

  const [file1, file2, outputFile] = args;
  const outPath = outputFile || "report-confronto.md";

  // Parse CSVs
  const raw1 = fs.readFileSync(file1, "utf-8").replace(/^\uFEFF/, "");
  const raw2 = fs.readFileSync(file2, "utf-8").replace(/^\uFEFF/, "");
  const rows1 = parseCSV(raw1);
  const rows2 = parseCSV(raw2);

  const pages1 = getHTMLPages(rows1);
  const pages2 = getHTMLPages(rows2);

  // Detect domains
  const domain1 = extractDomain(Object.keys(pages1)[0]);
  const domain2 = extractDomain(Object.keys(pages2)[0]);

  // Normalize by path
  const byPath1 = {};
  for (const [url, data] of Object.entries(pages1)) {
    byPath1[normalizePath(url)] = { url, ...data };
  }

  const byPath2 = {};
  for (const [url, data] of Object.entries(pages2)) {
    byPath2[normalizePath(url)] = { url, ...data };
  }

  // Match
  const allPaths = [...new Set([...Object.keys(byPath1), ...Object.keys(byPath2)])].sort();
  const matched = [];
  const only1 = [];
  const only2 = [];

  for (const p of allPaths) {
    const in1 = byPath1[p];
    const in2 = byPath2[p];

    if (in1 && in2) {
      matched.push({
        path: p,
        status1: in1.status,
        stato1: in1.stato,
        status2: in2.status,
        stato2: in2.stato,
        match: in1.status === in2.status,
      });
    } else if (in1) {
      only1.push({ path: p, status: in1.status, stato: in1.stato });
    } else {
      only2.push({ path: p, status: in2.status, stato: in2.stato });
    }
  }

  const matchCount = matched.filter((m) => m.match).length;
  const mismatches = matched.filter((m) => !m.match);
  const date = new Date().toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  // Build report
  let md = `# Report Confronto Crawl

**Data:** ${date}  
**Sito 1:** ${domain1}  
**Sito 2:** ${domain2}

---

## Riepilogo

| Metrica | Valore |
|---|---|
| Pagine HTML sito 1 | ${Object.keys(byPath1).length} |
| Pagine HTML sito 2 | ${Object.keys(byPath2).length} |
| Pagine corrispondenti | ${matched.length} |
| Pagine solo in sito 1 | ${only1.length} |
| Pagine solo in sito 2 | ${only2.length} |
| **Codici di stato coincidenti** | **${matchCount}/${matched.length}** |

`;

  if (mismatches.length === 0) {
    md += `> ✅ **Tutte le pagine rispondono con lo stesso codice di stato.**\n\n`;
  } else {
    md += `> ⚠️ **${mismatches.length} pagina/e con codice di stato diverso.**\n\n`;
  }

  // Detail table
  md += `---

## Dettaglio pagine

| Pagina | ${domain1} | ${domain2} | Stato |
|---|---|---|---|
`;

  for (const m of matched) {
    const icon = m.match ? "✅" : "❌";
    md += `| \`${m.path}\` | ${m.status1} ${m.stato1} | ${m.status2} ${m.stato2} | ${icon} |\n`;
  }

  // Only in site 1
  if (only1.length > 0) {
    md += `\n---

## Pagine presenti solo in ${domain1}

| Pagina | Codice | Stato |
|---|---|---|
`;
    for (const p of only1) {
      md += `| \`${p.path}\` | ${p.status} | ${p.stato} |\n`;
    }
  }

  // Only in site 2
  if (only2.length > 0) {
    md += `\n---

## Pagine presenti solo in ${domain2}

| Pagina | Codice | Stato |
|---|---|---|
`;
    for (const p of only2) {
      md += `| \`${p.path}\` | ${p.status} | ${p.stato} |\n`;
    }
  }

  // Mismatches
  if (mismatches.length > 0) {
    md += `\n---

## ⚠️ Discrepanze

| Pagina | ${domain1} | ${domain2} |
|---|---|---|
`;
    for (const m of mismatches) {
      md += `| \`${m.path}\` | ${m.status1} ${m.stato1} | ${m.status2} ${m.stato2} |\n`;
    }
  }

  fs.writeFileSync(outPath, md);
  console.log(`✅ Report generato: ${outPath}`);
  console.log(`   ${matched.length} pagine confrontate, ${mismatches.length} discrepanze`);
}

main();

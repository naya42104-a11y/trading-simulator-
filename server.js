import express from "express";
import cors from "cors";
import { readFileSync, writeFileSync, existsSync } from "fs";

const app  = express();
const PORT = 3001;
const DB   = "./states.json";

app.use(cors());
app.use(express.json());

// Einfache JSON-Datei als Datenbank
function loadDB() {
  if (!existsSync(DB)) return {};
  try { return JSON.parse(readFileSync(DB, "utf8")); } catch { return {}; }
}
function saveDB(data) {
  writeFileSync(DB, JSON.stringify(data, null, 2));
}

// State laden
app.get("/state/:userId", (req, res) => {
  const db    = loadDB();
  const state = db[req.params.userId];
  if (!state) return res.json({ exists: false });
  res.json({ exists: true, ...state });
});

// State speichern
app.post("/state/:userId", (req, res) => {
  const db = loadDB();
  db[req.params.userId] = req.body;
  saveDB(db);
  res.json({ ok: true });
});

// State löschen (Reset)
app.delete("/state/:userId", (req, res) => {
  const db = loadDB();
  delete db[req.params.userId];
  saveDB(db);
  res.json({ ok: true });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ State-Server läuft auf http://0.0.0.0:${PORT}`);
});

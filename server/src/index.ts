import "dotenv/config";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { healthcheckDb } from "./db.js";
import { placesRouter } from "./routes/places.js";
import { routesRouter } from "./routes/routes.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", async (req, res) => {
    try {
        await healthcheckDb();
        res.json({ ok: true });
    } catch (e: any) {
        res.status(500).json({ ok: false, error: e?.message || "error" });
    }
});

app.use("/api/places", placesRouter);
app.use("/api/routes", routesRouter);

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

console.log("DATABASE_URL =", process.env.DATABASE_URL);

import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { generateRouteWithMstDfs, type RoutePoint, type RouteSettings } from "../lib/graph.js";
import { buildRoadRouteOSRM } from "../services/osrm";

export const routesRouter = Router();

routesRouter.get("/", async (req, res) => {
    const rows = await pool.query("SELECT id, name, created_at, settings, start FROM routes ORDER BY created_at DESC LIMIT 200");
    res.json(rows.rows);
});

routesRouter.get("/:id", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "Bad id" });
    const rows = await pool.query("SELECT * FROM routes WHERE id=$1", [id]);
    if (!rows.rows[0]) return res.status(404).json({ error: "Not found" });
    res.json(rows.rows[0]);
});

const generateSchema = z.object({
    start: z.object({ lat: z.number(), lon: z.number(), name: z.string().optional() }).passthrough(),
    settings: z
        .object({
            maxDistanceKm: z.number().min(0.5).max(100),
            durationMin: z.number().min(10).max(600),
            types: z.array(z.string()).default([]),
            maxStops: z.number().min(1).max(50).default(8),
        })
        .passthrough(),
});

routesRouter.post("/generate", async (req, res) => {
    const parsed = generateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const start: RoutePoint = {
        name: parsed.data.start.name || "Start",
        type: "start",
        lat: parsed.data.start.lat,
        lon: parsed.data.start.lon,
    };

    const settings = parsed.data.settings as RouteSettings;

    const candidatesRows = await pool.query("SELECT id, name, type, lat, lon FROM places");
    const candidates = candidatesRows.rows;

    const generated = generateRouteWithMstDfs(start, candidates, settings);

    const ordered: RoutePoint[] = Array.isArray((generated as any).waypoints)
        ? (generated as any).waypoints
        : Array.isArray((generated as any).points)
        ? (generated as any).points
        : [];

    const responseBase: any = { ...generated };

    if (ordered.length < 2) {
        return res.json({
            ...responseBase,
            waypoints: ordered,
            road: null,
        });
    }

    const targetKm = Number(settings.maxDistanceKm ?? 5);
    const targetMin = Number(settings.durationMin ?? 60);

    const maxStops = Math.min(Number(settings.maxStops ?? 8), 15);

    let bestWaypoints: RoutePoint[] = [ordered[0]];
    let bestRoad: any = null;

    const selected: RoutePoint[] = [ordered[0]];

    for (let i = 1; i < ordered.length && selected.length - 1 < maxStops; i++) {
        selected.push(ordered[i]);

        try {
            const road = await buildRoadRouteOSRM(selected.map((p) => ({ lat: p.lat, lon: p.lon })));

            const km = (road.distance_m ?? 0) / 1000;
            const min = (road.duration_s ?? 0) / 60;

            if (km <= targetKm && min <= targetMin) {
                bestWaypoints = [...selected];
                bestRoad = road;
            } else {
                selected.pop();
                break;
            }
        } catch (e: any) {
            console.error("OSRM route build failed on step:", e?.message || e);
            selected.pop();
            continue;
        }
    }

    return res.json({
        ...responseBase,
        waypoints: bestWaypoints,
        road: bestRoad,
    });
});

const saveSchema = z.object({
    name: z.string().min(1),
    start: z.any(),
    settings: z.any(),
    points: z.any(),
});

routesRouter.post("/", async (req, res) => {
    const parsed = saveSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const { name, start, settings, points } = parsed.data;
    const r = await pool.query("INSERT INTO routes(name, start, settings, points) VALUES ($1,$2,$3,$4) RETURNING id, name, created_at", [
        name,
        start,
        settings,
        points,
    ]);
    res.status(201).json(r.rows[0]);
});

routesRouter.delete("/:id", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "Bad id" });
    await pool.query("DELETE FROM routes WHERE id=$1", [id]);
    res.status(204).send();
});

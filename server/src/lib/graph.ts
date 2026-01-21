import { haversineKm, kmToMinutes, type LatLon } from "./geo.js";

export type Place = {
    id: number;
    name: string;
    type: string;
    lat: number;
    lon: number;
};

export type RouteSettings = {
    maxDistanceKm: number;
    durationMin: number;
    types: string[];
    maxStops: number;
};

export type RoutePoint = {
    id?: number;
    name: string;
    type: string;
    lat: number;
    lon: number;
};

function distKm(a: LatLon, b: LatLon) {
    return haversineKm(a, b);
}

export function generateRouteWithMstDfs(
    start: RoutePoint,
    candidates: Place[],
    settings: RouteSettings
): { points: RoutePoint[]; totalDistanceKm: number; totalDurationMin: number; debug: any } {
    const maxStops = Math.max(1, Math.min(settings.maxStops ?? 8, 50));

    const allowedTypes = new Set(settings.types?.length ? settings.types : candidates.map((c) => c.type));
    const filtered = candidates.filter((c) => allowedTypes.has(c.type));

    const shuffled = filtered
        .map((x) => ({ x, r: Math.random() }))
        .sort((a, b) => a.r - b.r)
        .map((o) => o.x);

    const pool = shuffled.slice(0, 120);

    const nodes: RoutePoint[] = [start, ...pool.map((p) => ({ id: p.id, name: p.name, type: p.type, lat: p.lat, lon: p.lon }))];

    const n = nodes.length;
    if (n === 1) {
        return { points: [start], totalDistanceKm: 0, totalDurationMin: 0, debug: { reason: "no candidates" } };
    }

    const inMst = new Array(n).fill(false);
    const parent = new Array<number>(n).fill(-1);
    const key = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    key[0] = 0;

    for (let count = 0; count < n - 1; count++) {
        let u = -1;
        let minKey = Number.POSITIVE_INFINITY;
        for (let v = 0; v < n; v++) {
            if (!inMst[v] && key[v] < minKey) {
                minKey = key[v];
                u = v;
            }
        }
        if (u === -1) break;
        inMst[u] = true;

        for (let v = 0; v < n; v++) {
            if (!inMst[v]) {
                const w = distKm(nodes[u], nodes[v]);
                if (w < key[v]) {
                    key[v] = w;
                    parent[v] = u;
                }
            }
        }
    }

    const adj: number[][] = Array.from({ length: n }, () => []);
    for (let v = 1; v < n; v++) {
        const p = parent[v];
        if (p >= 0) {
            adj[p].push(v);
            adj[v].push(p);
        }
    }

    const order: number[] = [];
    const visited = new Array(n).fill(false);
    const stack: number[] = [0];
    visited[0] = true;

    while (stack.length) {
        const u = stack.pop()!;
        order.push(u);

        const neighbors = [...adj[u]].sort(() => Math.random() - 0.5);
        for (const v of neighbors) {
            if (!visited[v]) {
                visited[v] = true;
                stack.push(v);
            }
        }
    }

    const maxDistanceKm = Math.max(0.5, settings.maxDistanceKm || 5);
    const maxDurationMin = Math.max(10, settings.durationMin || 60);

    const route: RoutePoint[] = [nodes[0]];
    let totalKm = 0;

    for (let i = 1; i < order.length && route.length <= maxStops; i++) {
        const next = nodes[order[i]];
        const prev = route[route.length - 1];
        const stepKm = distKm(prev, next);
        const stepMin = kmToMinutes(stepKm);

        const backKm = distKm(next, nodes[0]);
        const projectedKm = totalKm + stepKm + backKm;
        const projectedMin = kmToMinutes(projectedKm);

        if (projectedKm <= maxDistanceKm && projectedMin <= maxDurationMin) {
            route.push(next);
            totalKm += stepKm;
        }
    }

    if (route.length > 1) {
        totalKm += distKm(route[route.length - 1], nodes[0]);
        route.push(nodes[0]);
    }

    const totalMin = kmToMinutes(totalKm);

    return {
        points: route,
        totalDistanceKm: Number(totalKm.toFixed(2)),
        totalDurationMin: Math.round(totalMin),
        debug: { nodesConsidered: n, traversalOrder: order.slice(0, 50), parent },
    };
}

import type { GeneratedRoute, Place, RouteSettings, SavedRoute, RoutePoint, SavedPointsPayload } from "../types";

async function http<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(path, {
        headers: {
            "Content-Type": "application/json",
            ...(options?.headers || {}),
        },
        ...options,
    });

    if (!res.ok) {
        let msg = `Request failed: ${res.status}`;
        try {
            const body = await res.json();
            msg = body?.error ? JSON.stringify(body.error) : JSON.stringify(body);
        } catch {}
        throw new Error(msg);
    }
    return res.json();
}

export const api = {
    health: () => http<{ ok: boolean }>("/api/health"),
    getPlaces: (params: { types?: string[]; q?: string; limit?: number }) => {
        const usp = new URLSearchParams();
        if (params.types?.length) usp.set("types", params.types.join(","));
        if (params.q) usp.set("q", params.q);
        if (params.limit) usp.set("limit", String(params.limit));
        const suffix = usp.toString() ? `?${usp.toString()}` : "";
        return http<Place[]>(`/api/places${suffix}`);
    },
    addPlace: (p: Omit<Place, "id">) => http<Place>("/api/places", { method: "POST", body: JSON.stringify(p) }),
    generateRoute: (start: { lat: number; lon: number; name?: string }, settings: RouteSettings) =>
        http<GeneratedRoute>("/api/routes/generate", { method: "POST", body: JSON.stringify({ start, settings }) }),
    listRoutes: () => http<SavedRoute[]>("/api/routes"),
    getRoute: (id: number) => http<any>(`/api/routes/${id}`),
    saveRoute: (payload: { name: string; start: any; settings: any; points: SavedPointsPayload }) =>
        http<{ id: number; name: string; created_at: string }>("/api/routes", {
            method: "POST",
            body: JSON.stringify(payload),
        }),
    deleteRoute: (id: number) => http<void>(`/api/routes/${id}`, { method: "DELETE" }),
};

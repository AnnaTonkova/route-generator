export type Waypoint = { lat: number; lon: number };

export async function buildRoadRouteOSRM(waypoints: Waypoint[]) {
    if (waypoints.length < 2) {
        throw new Error("OSRM requires at least 2 waypoints");
    }

    const coords = waypoints.map((p) => `${p.lon},${p.lat}`).join(";");

    const base = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";

    const url = `${base}/${coords}` + `?overview=full&geometries=geojson&steps=true&alternatives=false&continue_straight=false`;

    const res = await fetch(url, {
        headers: { Accept: "application/json" },
    });

    if (!res.ok) {
        throw new Error(`OSRM error ${res.status}: ${await res.text()}`);
    }

    const data: any = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry) throw new Error("OSRM returned no route");

    const legs = route.legs ?? [];
    const instructions = legs.flatMap((leg: any, legIndex: number) =>
        (leg.steps ?? []).map((s: any) => ({
            legIndex,
            name: s.name,
            distance_m: s.distance,
            duration_s: s.duration,
            maneuver: s.maneuver,
        }))
    );

    return {
        distance_m: route.distance,
        duration_s: route.duration,
        geometry: route.geometry,
        legs,
        instructions,
    };
}

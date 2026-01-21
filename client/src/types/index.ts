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

export type GeneratedRoute = {
    points: RoutePoint[];
    totalDistanceKm: number;
    totalDurationMin: number;
    waypoints?: RoutePoint[];
    road?: Road | null;
};

export type SavedRoute = {
    id: number;
    name: string;
    created_at: string;
    start: any;
    settings: any;
    points: SavedPointsPayload;
};

export type Road = {
    distance_m: number;
    duration_s: number;
    geometry: {
        type: "LineString";
        coordinates: [number, number][];
    };
    instructions?: Array<{
        legIndex: number;
        name?: string;
        distance_m: number;
        duration_s: number;
        maneuver?: any;
    }>;
};

export type SavedPointsPayload =
    | RoutePoint[]
    | {
          waypoints: RoutePoint[];
          road: Road | null;
      };

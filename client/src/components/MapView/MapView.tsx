import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Polyline, useMapEvents, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import type { RoutePoint } from "../../types";
import FlyToStart from "../FlyToStart";
import LocateMe from "../LocateMe";
import "./MapView.css";
import { typeLabel } from "../../App";

const DefaultIcon = L.icon({
    iconUrl: new URL("leaflet/dist/images/marker-icon.png", import.meta.url).toString(),
    iconRetinaUrl: new URL("leaflet/dist/images/marker-icon-2x.png", import.meta.url).toString(),
    shadowUrl: new URL("leaflet/dist/images/marker-shadow.png", import.meta.url).toString(),
    iconSize: [25, 41],
    iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

type OsrmRoad = {
    geometry?: {
        type: "LineString";
        coordinates: [number, number][];
    };
    distance_m?: number;
    duration_s?: number;
};

type Props = {
    start: { lat: number; lon: number } | null;
    routePoints: RoutePoint[];
    road?: OsrmRoad | null;
    onPickStart: (lat: number, lon: number) => void;
};

function ClickPicker({ onPickStart }: { onPickStart: (lat: number, lon: number) => void }) {
    useMapEvents({
        click(e) {
            onPickStart(e.latlng.lat, e.latlng.lng);
        },
    });
    return null;
}

function makeNumberIcon(n: number) {
    return L.divIcon({
        className: "num-marker",
        html: `<div style="
      width:28px;height:28px;border-radius:999px;
      background:#111827;color:white;
      display:flex;align-items:center;justify-content:center;
      border:2px solid white;font-weight:700;
      box-shadow:0 4px 10px rgba(0,0,0,.25);
    ">${n}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 28],
    });
}

function distMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
    const k = 111_320;
    const dLat = (a.lat - b.lat) * k;
    const dLon = (a.lon - b.lon) * k * Math.cos((a.lat * Math.PI) / 180);
    return Math.sqrt(dLat * dLat + dLon * dLon);
}

function closestIndex(line: [number, number][], pos: { lat: number; lon: number }) {
    let bestI = 0;
    let bestD = Infinity;
    for (let i = 0; i < line.length; i++) {
        const d = distMeters({ lat: line[i][0], lon: line[i][1] }, pos);
        if (d < bestD) {
            bestD = d;
            bestI = i;
        }
    }
    return { index: bestI, meters: bestD };
}

export default function MapView({ start, routePoints, road, onPickStart }: Props) {
    const [locEnabled, setLocEnabled] = useState(false);
    const [followMe, setFollowMe] = useState(true);
    const center = start ? [start.lat, start.lon] : [56.8526, 53.2045];

    const didSetStartFromGeoRef = useRef(false);
    const [remainingLine, setRemainingLine] = useState<[number, number][]>([]);

    useEffect(() => {
        if (!locEnabled) {
            didSetStartFromGeoRef.current = false;
        }
    }, [locEnabled]);

    const polyline = useMemo(() => {
        const coords = road?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
            return coords.map(([lon, lat]) => [lat, lon] as [number, number]);
        }

        if (!routePoints?.length) return [];
        return routePoints.map((p) => [p.lat, p.lon] as [number, number]);
    }, [routePoints, road]);

    useEffect(() => {
        setRemainingLine(polyline);
    }, [polyline]);

    return (
        <div className="mapRoot">
            <MapContainer center={center as any} zoom={13} style={{ height: "100%", width: "100%" }}>
                <LocateMe
                    enabled={locEnabled}
                    follow={followMe}
                    onUpdate={(pos) => {
                        if (!pos) return;

                        if (!didSetStartFromGeoRef.current) {
                            didSetStartFromGeoRef.current = true;
                            onPickStart(pos.lat, pos.lon);
                        }

                        if (remainingLine.length < 2) return;

                        const { index, meters } = closestIndex(remainingLine, pos);

                        if (meters > 35) return;

                        if (index < 6) return;

                        setRemainingLine((line) => line.slice(index));
                    }}
                />

                <FlyToStart start={start} />
                <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <ClickPicker onPickStart={onPickStart} />

                {start && (
                    <Marker position={[start.lat, start.lon]}>
                        <Popup>Start</Popup>
                    </Marker>
                )}

                {routePoints
                    .filter((p, idx) => !(idx === 0 && p.type === "start"))
                    .map((p, idx) => (
                        <Marker key={`${p.lat}-${p.lon}-${idx}`} position={[p.lat, p.lon]} icon={makeNumberIcon(idx + 1)}>
                            <Popup>
                                <b>
                                    {idx + 1}. {p.name}
                                </b>
                                <div className="small">{typeLabel(p.type)}</div>
                            </Popup>
                        </Marker>
                    ))}

                {polyline.length >= 2 && <Polyline positions={polyline as any} />}
            </MapContainer>
            <div className="mapControls">
                <button className={`mapBtn ${locEnabled ? "active" : ""}`} onClick={() => setLocEnabled((v) => !v)} title="Моя позиция">
                    📍
                </button>

                {locEnabled && (
                    <button className={`mapBtn ${followMe ? "active" : ""}`} onClick={() => setFollowMe((v) => !v)} title="Следовать за мной">
                        👣
                    </button>
                )}
            </div>
        </div>
    );
}

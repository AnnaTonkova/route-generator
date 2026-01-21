import { useEffect, useState } from "react";
import { Circle, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";

type GeoPos = { lat: number; lon: number; accuracy?: number } | null;

const meIcon = L.divIcon({
    className: "",
    html: `<div style="
    width:14px;height:14px;border-radius:999px;
    background:#3b82f6;border:3px solid white;
    box-shadow:0 0 0 6px rgba(59,130,246,0.25);
  "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
});

export default function LocateMe({ enabled, follow, onUpdate }: { enabled: boolean; follow: boolean; onUpdate: (pos: GeoPos) => void }) {
    const map = useMap();
    const [pos, setPos] = useState<GeoPos>(null);
    const [err, setErr] = useState<string | null>(null);

    useEffect(() => {
        if (!enabled) return;

        if (!("geolocation" in navigator)) {
            setErr("Геолокация не поддерживается браузером");
            return;
        }

        setErr(null);

        const watchId = navigator.geolocation.watchPosition(
            (p) => {
                const next = {
                    lat: p.coords.latitude,
                    lon: p.coords.longitude,
                    accuracy: p.coords.accuracy,
                };
                setPos(next);
                onUpdate(next);

                if (follow) {
                    map.setView([next.lat, next.lon], Math.max(map.getZoom(), 16), { animate: true });
                }
            },
            (e) => setErr(e.message || "Не удалось получить геопозицию"),
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
        );

        return () => navigator.geolocation.clearWatch(watchId);
    }, [enabled, follow, map, onUpdate]);

    if (!enabled) return null;

    if (err) {
        return (
            <Popup position={map.getCenter()}>
                <b>Геолокация</b>
                <div>{err}</div>
            </Popup>
        );
    }

    if (!pos) return null;

    return (
        <>
            <Marker position={[pos.lat, pos.lon]} icon={meIcon}>
                <Popup>
                    <b>Вы здесь</b>
                    {typeof pos.accuracy === "number" && <div style={{ opacity: 0.75 }}>Точность: ~{Math.round(pos.accuracy)} м</div>}
                </Popup>
            </Marker>
            {typeof pos.accuracy === "number" && <Circle center={[pos.lat, pos.lon]} radius={pos.accuracy} />}
        </>
    );
}

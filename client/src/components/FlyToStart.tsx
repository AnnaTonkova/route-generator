import { useEffect } from "react";
import { useMap } from "react-leaflet";

type StartPoint = { lat: number; lon: number } | null;

export default function FlyToStart({ start }: { start: StartPoint }) {
    const map = useMap();

    useEffect(() => {
        if (!start) return;

        map.flyTo([start.lat, start.lon], Math.max(map.getZoom(), 16), { duration: 0.8 });

        const isMobile = window.matchMedia("(max-width: 920px)").matches;
        if (isMobile) {
            window.setTimeout(() => {
                map.panBy([0, 220], { animate: true });
            }, 350);
        }
    }, [start, map]);

    return null;
}

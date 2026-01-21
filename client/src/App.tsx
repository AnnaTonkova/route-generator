import React, { useEffect, useMemo, useState } from "react";
import MapView from "./components/MapView/MapView";
import { api } from "./api/client";
import type { GeneratedRoute, RoutePoint, RouteSettings, SavedRoute } from "./types";

type NominatimResult = { display_name: string; lat: string; lon: string };

const DEFAULT_TYPES = ["park", "culture", "shopping", "food", "fun", "sight"];

export const TYPE_LABEL: Record<string, string> = {
    park: "Парки",
    culture: "Культура",
    shopping: "Магазины",
    food: "Еда",
    fun: "Развлечения",
    sight: "Достопримечательности",
};

export function typeLabel(t: string) {
    return TYPE_LABEL[t] ?? t;
}

async function geocode(query: string): Promise<NominatimResult[]> {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
        headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    return res.json();
}

export default function App() {
    const [start, setStart] = useState<{ lat: number; lon: number; name?: string } | null>(null);
    const [address, setAddress] = useState("");
    const [addrResults, setAddrResults] = useState<NominatimResult[]>([]);
    const [settings, setSettings] = useState<RouteSettings>({
        maxDistanceKm: 5,
        durationMin: 60,
        types: ["park", "culture"],
        maxStops: 8,
    });

    const [generated, setGenerated] = useState<GeneratedRoute | null>(null);
    const [savingName, setSavingName] = useState("");
    const [saved, setSaved] = useState<SavedRoute[]>([]);
    const [selectedSavedId, setSelectedSavedId] = useState<number | null>(null);
    const [selectedSaved, setSelectedSaved] = useState<any | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const routePoints: RoutePoint[] = useMemo(() => {
        if (generated) return (generated as any).waypoints ?? (generated as any).points ?? [];
        if (selectedSaved) {
            const p = (selectedSaved as any).points;
            return Array.isArray(p) ? p : p?.waypoints ?? [];
        }
        return [];
    }, [generated, selectedSaved]);

    const road = useMemo(() => {
        if (generated) return (generated as any).road ?? null;
        if (selectedSaved) {
            const p = (selectedSaved as any).points;
            return p && !Array.isArray(p) ? p.road ?? null : null;
        }
        return null;
    }, [generated, selectedSaved]);

    const shownDistanceKm = useMemo(() => {
        const d = road?.distance_m;
        if (typeof d === "number") return d / 1000;
        return (generated as any)?.totalDistanceKm ?? null;
    }, [road, generated]);

    const shownDurationMin = useMemo(() => {
        const t = road?.duration_s;
        if (typeof t === "number") return Math.round(t / 60);
        return (generated as any)?.totalDurationMin ?? null;
    }, [road, generated]);

    async function refreshSaved() {
        const r = await api.listRoutes();
        setSaved(r);
    }

    useEffect(() => {
        refreshSaved().catch(() => {});
    }, []);

    async function handleSearchAddress() {
        setError(null);
        if (!address.trim()) return;
        const results = await geocode(address.trim());
        setAddrResults(results);
    }

    function pickStart(lat: number, lon: number, name?: string) {
        setStart({ lat, lon, name });
        setGenerated(null);
        setSelectedSaved(null);
        setSelectedSavedId(null);
    }

    async function handleGenerate() {
        setError(null);
        if (!start) {
            setError("Выбери стартовую точку (клик по карте или поиск адреса).");
            return;
        }
        setBusy(true);
        try {
            const result = await api.generateRoute({ lat: start.lat, lon: start.lon, name: start.name }, settings);
            setGenerated(result);
            setSelectedSaved(null);
            setSelectedSavedId(null);
        } catch (e: any) {
            setError(e?.message || "Ошибка генерации");
        } finally {
            setBusy(false);
        }
    }

    async function handleSave() {
        setError(null);
        if (!generated || !start) return;

        const name = (savingName || `Маршрут ${new Date().toLocaleString()}`).trim();
        setBusy(true);

        try {
            const waypoints = (generated as any).waypoints ?? (generated as any).points ?? [];
            const roadToSave = (generated as any).road ?? null;

            await api.saveRoute({
                name,
                start,
                settings,
                points: { waypoints, road: roadToSave },
            });

            setSavingName("");
            await refreshSaved();
        } catch (e: any) {
            setError(e?.message || "Ошибка сохранения");
        } finally {
            setBusy(false);
        }
    }

    async function openSaved(id: number) {
        setError(null);
        setGenerated(null);
        setBusy(true);
        try {
            const data = await api.getRoute(id);
            setSelectedSaved(data);
            setSelectedSavedId(id);
            if (data?.start?.lat && data?.start?.lon) {
                setStart({ lat: data.start.lat, lon: data.start.lon, name: data.start.name });
            }
        } catch (e: any) {
            setError(e?.message || "Ошибка загрузки маршрута");
        } finally {
            setBusy(false);
        }
    }

    async function deleteSaved(id: number) {
        setError(null);
        setBusy(true);
        try {
            await api.deleteRoute(id);
            if (selectedSavedId === id) {
                setSelectedSaved(null);
                setSelectedSavedId(null);
            }
            await refreshSaved();
        } catch (e: any) {
            setError(e?.message || "Ошибка удаления");
        } finally {
            setBusy(false);
        }
    }
    const instructions = generated?.road?.instructions ?? [];

    return (
        <div className="app">
            <aside className="panel">
                <div className="panelHeader">
                    <h1 className="title">Генератор случайных маршрутов</h1>
                    <div className="subtitle">Выбери старт, настрой предпочтения и сгенерируй прогулку.</div>
                </div>

                <section className="card">
                    <h3 className="cardTitle">1) Старт</h3>

                    <label className="label">Поиск адреса</label>
                    <div className="inline">
                        <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Например: Ижевск" />
                        <button className="btn btnSecondary" onClick={handleSearchAddress}>
                            Найти
                        </button>
                    </div>

                    {addrResults.length > 0 && (
                        <div className="mt">
                            <div className="pillList">
                                {addrResults.map((r, idx) => (
                                    <button
                                        key={idx}
                                        className="pill pillClickable"
                                        onClick={() => pickStart(Number(r.lat), Number(r.lon), r.display_name)}
                                    >
                                        {r.display_name}
                                    </button>
                                ))}
                            </div>
                            <div className="hint">или кликни по карте</div>
                        </div>
                    )}
                </section>

                <section className="card">
                    <h3 className="cardTitle">2) Настройки</h3>

                    <div className="grid2">
                        <div>
                            <label className="label">Макс. дистанция (км)</label>
                            <input
                                className="input"
                                type="number"
                                value={settings.maxDistanceKm}
                                min={0.5}
                                max={100}
                                step={0.5}
                                onChange={(e) => setSettings((s) => ({ ...s, maxDistanceKm: Number(e.target.value) }))}
                            />
                        </div>

                        <div>
                            <label className="label">Время (мин)</label>
                            <input
                                className="input"
                                type="number"
                                value={settings.durationMin}
                                min={10}
                                max={600}
                                step={10}
                                onChange={(e) => setSettings((s) => ({ ...s, durationMin: Number(e.target.value) }))}
                            />
                        </div>
                    </div>

                    <div className="mt">
                        <label className="label">Максимум точек (остановок)</label>
                        <input
                            className="input"
                            type="number"
                            value={settings.maxStops}
                            min={1}
                            max={50}
                            step={1}
                            onChange={(e) => setSettings((s) => ({ ...s, maxStops: Number(e.target.value) }))}
                        />
                    </div>

                    <div className="mt">
                        <label className="label">Типы мест</label>
                        <div className="pillList">
                            {DEFAULT_TYPES.map((t) => {
                                const on = settings.types.includes(t);
                                return (
                                    <button
                                        key={t}
                                        className={`pill pillClickable ${on ? "pillActive" : ""}`}
                                        onClick={() =>
                                            setSettings((s) => ({
                                                ...s,
                                                types: on ? s.types.filter((x) => x !== t) : [...s.types, t],
                                            }))
                                        }
                                    >
                                        {typeLabel(t)}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="hint">Если не выбрать ничего, будут использованы все типы из базы.</div>
                    </div>
                </section>

                <section className="card">
                    <h3 className="cardTitle">3) Генерация</h3>

                    <div className="btnRow">
                        <button className="btn btnPrimary" onClick={handleGenerate} disabled={busy}>
                            Сгенерировать
                        </button>
                        <button
                            className="btn btnSecondary"
                            onClick={() => {
                                setGenerated(null);
                                setSelectedSaved(null);
                                setSelectedSavedId(null);
                            }}
                            disabled={busy}
                        >
                            Очистить
                        </button>
                    </div>

                    {generated && (
                        <div className="mt">
                            <div className="stats">
                                <div className="stat">
                                    Дистанция: <b>{shownDistanceKm != null ? shownDistanceKm.toFixed(2) : "—"}</b> км
                                </div>
                                <div className="stat">
                                    Время: <b>~{shownDurationMin != null ? shownDurationMin : "—"}</b> мин
                                </div>
                            </div>

                            {instructions.length > 0 && (
                                <div className="mt">
                                    <h3 className="cardTitle">Как идти</h3>
                                    <div className="instructions">
                                        {instructions.slice(0, 60).map((ins: any, i: number) => (
                                            <div key={i} className="instructionItem">
                                                <b>{i + 1}.</b> {ins.maneuver?.modifier ? `${ins.maneuver.modifier} ` : ""}
                                                {ins.name ? `на ${ins.name}` : ""}
                                                <span className="instructionMeta">
                                                    ({Math.round(ins.distance_m)} м, ~{Math.round(ins.duration_s / 60)} мин)
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="hint mt">
                                Алгоритм: <b>MST (Prim)</b> + <b>DFS</b>, затем ограничение по дистанции/времени. Путь по дорогам через <b>OSRM</b>.
                            </div>

                            <div className="divider" />

                            <label className="label">Название для сохранения</label>
                            <input
                                className="input"
                                value={savingName}
                                onChange={(e) => setSavingName(e.target.value)}
                                placeholder="Например: Вечерняя прогулка"
                            />
                            <button className="btn btnSecondary mt" onClick={handleSave} disabled={busy}>
                                Сохранить маршрут
                            </button>
                        </div>
                    )}

                    {error && <div className="error mt">{error}</div>}
                </section>

                <section className="card">
                    <h3 className="cardTitle">Сохранённые маршруты</h3>

                    {saved.length === 0 ? (
                        <div className="hint">Пока нет сохранённых маршрутов.</div>
                    ) : (
                        <div className="savedList">
                            {saved.map((r) => (
                                <div key={r.id} className="savedItem">
                                    <div>
                                        <div className="savedName">{r.name}</div>
                                        <div className="hint">{new Date(r.created_at).toLocaleString()}</div>
                                    </div>

                                    <div className="savedActions">
                                        <button className="btn btnSecondary" onClick={() => openSaved(r.id)} disabled={busy}>
                                            Открыть
                                        </button>
                                        <button className="btn btnDanger" onClick={() => deleteSaved(r.id)} disabled={busy}>
                                            Удалить
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </aside>

            <main className="mapArea">
                <MapView start={start} routePoints={routePoints} road={road} onPickStart={(lat, lon) => pickStart(lat, lon, "Start (map click)")} />
                <div className="mapHint">Кликни по карте, чтобы выбрать старт</div>
            </main>
        </div>
    );
}

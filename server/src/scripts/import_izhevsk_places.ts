import "dotenv/config";
import { Pool } from "pg";

type OverpassElement = {
    type: "node" | "way" | "relation";
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
};

function pickName(tags?: Record<string, string>) {
    if (!tags) return null;
    return tags["name:ru"] || tags["name"] || tags["official_name"] || tags["short_name"] || null;
}

function getCoords(el: OverpassElement) {
    if (typeof el.lat === "number" && typeof el.lon === "number") return { lat: el.lat, lon: el.lon };
    if (el.center && typeof el.center.lat === "number" && typeof el.center.lon === "number") return { lat: el.center.lat, lon: el.center.lon };
    return null;
}

const QUERIES: Array<{ type: string; ql: string }> = [
    {
        type: "park",
        ql: `
        nwr["leisure"="park"](56.80,53.10,56.92,53.33);
        nwr["leisure"="garden"](56.80,53.10,56.92,53.33);
      `,
    },

    {
        type: "culture",
        ql: `
        nwr["tourism"="museum"](56.80,53.10,56.92,53.33);
        nwr["amenity"="theatre"](56.80,53.10,56.92,53.33);
        nwr["amenity"="cinema"](56.80,53.10,56.92,53.33);
        nwr["amenity"="arts_centre"](56.80,53.10,56.92,53.33);
        nwr["tourism"="gallery"](56.80,53.10,56.92,53.33);
      `,
    },

    {
        type: "shopping",
        ql: `
        nwr["shop"="mall"](56.80,53.10,56.92,53.33);
        nwr["shop"="supermarket"](56.80,53.10,56.92,53.33);
        nwr["shop"="department_store"](56.80,53.10,56.92,53.33);
        nwr["amenity"="marketplace"](56.80,53.10,56.92,53.33);
      `,
    },

    {
        type: "food",
        ql: `
        nwr["amenity"="restaurant"](56.80,53.10,56.92,53.33);
        nwr["amenity"="cafe"](56.80,53.10,56.92,53.33);
        nwr["amenity"="fast_food"](56.80,53.10,56.92,53.33);
        nwr["amenity"="bar"](56.80,53.10,56.92,53.33);
        nwr["amenity"="pub"](56.80,53.10,56.92,53.33);
      `,
    },

    {
        type: "fun",
        ql: `
        nwr["leisure"="playground"](56.80,53.10,56.92,53.33);
        nwr["leisure"="sports_centre"](56.80,53.10,56.92,53.33);
        nwr["leisure"="stadium"](56.80,53.10,56.92,53.33);
        nwr["leisure"="fitness_centre"](56.80,53.10,56.92,53.33);
        nwr["leisure"="bowling_alley"](56.80,53.10,56.92,53.33);
      `,
    },

    {
        type: "sight",
        ql: `
        nwr["tourism"="attraction"](56.80,53.10,56.92,53.33);
        nwr["historic"="monument"](56.80,53.10,56.92,53.33);
        nwr["historic"="memorial"](56.80,53.10,56.92,53.33);
        nwr["tourism"="viewpoint"](56.80,53.10,56.92,53.33);
      `,
    },
];

async function fetchOverpass(query: string): Promise<OverpassElement[]> {
    const url = "https://overpass.kumi.systems/api/interpreter";

    let lastErr: any = null;

    for (let attempt = 1; attempt <= 5; attempt++) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 120000);

            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
                    "user-agent": "route-generator-student-project/1.0",
                    accept: "application/json",
                },
                body: "data=" + encodeURIComponent(query),
                signal: controller.signal,
            }).finally(() => clearTimeout(timer));

            if (!res.ok) {
                const text = await res.text().catch(() => "");
                throw new Error(`${url} -> ${res.status} ${res.statusText} ${text}`.slice(0, 300));
            }

            const json = (await res.json()) as { elements: OverpassElement[] };
            return json.elements ?? [];
        } catch (e: any) {
            lastErr = e;
            await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
    }

    throw lastErr;
}

function buildQueryForType(type: string, qlBody: string) {
    return `
  [out:json][timeout:180];
  (
    ${qlBody}
  );
  out center tags;
  `;
}

async function main() {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
        console.error("DATABASE_URL is not set");
        process.exit(1);
    }

    const pool = new Pool({ connectionString: dbUrl });

    console.log("Truncating places...");
    await pool.query("TRUNCATE TABLE places RESTART IDENTITY;");

    const seen = new Set<string>();
    let totalInserted = 0;

    for (const item of QUERIES) {
        console.log(`Fetching: ${item.type}`);
        const q = buildQueryForType(item.type, item.ql);
        const els = await fetchOverpass(q);

        const rows: Array<{ name: string; type: string; lat: number; lon: number }> = [];

        for (const el of els) {
            const name = pickName(el.tags);
            if (!name) continue;

            const coords = getCoords(el);
            if (!coords) continue;

            const key = `${item.type}|${name}|${coords.lat.toFixed(5)}|${coords.lon.toFixed(5)}`;
            if (seen.has(key)) continue;
            seen.add(key);

            rows.push({ name, type: item.type, lat: coords.lat, lon: coords.lon });
        }

        if (rows.length > 0) {
            const values: any[] = [];
            const placeholders: string[] = [];
            rows.forEach((r, i) => {
                const base = i * 4;
                placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`);
                values.push(r.name, r.type, r.lat, r.lon);
            });

            await pool.query(`INSERT INTO places (name, type, lat, lon) VALUES ${placeholders.join(",")};`, values);

            totalInserted += rows.length;
        }

        console.log(`${item.type}: inserted ${rows.length}`);
    }

    await pool.end();
    console.log(`Done. Total inserted: ${totalInserted}`);
}

main().catch((e) => {
    console.error("Import failed:", e);
    process.exit(1);
});

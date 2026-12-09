import { readFile, writeFile } from "node:fs/promises";

const sourceUrl = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_admin_0_countries.geojson";
const [localSource] = process.argv.slice(2);
const source = localSource
  ? JSON.parse(await readFile(localSource, "utf8"))
  : await fetch(sourceUrl, { signal: AbortSignal.timeout(15000) }).then(response => {
      if (!response.ok) throw new Error(`Natural Earth: HTTP ${response.status}`);
      return response.json();
    });

const territoryCodes = { "Northern Cyprus": "CY", Somaliland: "SO" };
const countries = new Map();
for (const { properties, geometry } of source.features) {
  const code = territoryCodes[properties.ADMIN] ?? properties.ISO_A2_EH;
  if (!/^[A-Z]{2}$/.test(code) || code === "AQ") continue;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  // Equirectangular projection at two pixels per degree, with a 720 × 285 view box.
  const path = polygons.flatMap(polygon => polygon.map(ring => {
    const points = ring.map(([longitude, latitude]) =>
      `${((longitude + 180) * 2).toFixed(1)},${((84 - latitude) * 2).toFixed(1)}`);
    return `M${points.join("L")}Z`;
  })).join("");
  const current = countries.get(code);
  if (current) current.d += path;
  else countries.set(code, { code, d: path });
}

await writeFile(new URL("../public/food/maps/world-map.json", import.meta.url), JSON.stringify([...countries.values()]));
console.log(`Generated ${countries.size} map regions from Natural Earth`);

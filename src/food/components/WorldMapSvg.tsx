import { useState } from "react";
import { getCountryNameEn, getCountryNameZh } from "../data/world/countries";
import type { MapCountryPolygon } from "../foodTypes";

export function WorldMapSvg({
  polygons,
  selectedCode,
  dishCounts,
  interactive = true,
  unavailable = false,
  onSelect,
}: {
  polygons: MapCountryPolygon[];
  selectedCode?: string;
  dishCounts?: Map<string, number>;
  interactive?: boolean;
  unavailable?: boolean;
  onSelect?: (code: string) => void;
}) {
  const [hovered, setHovered] = useState<{ code: string; count: number } | undefined>();

  if (!polygons.length) {
    return (
      <div className="al-map-loading" role="status">
        <span>{unavailable ? "地图暂时无法加载，可通过国家与地区名录浏览。" : "正在载入地理轮廓…"}</span>
      </div>
    );
  }

  return (
    <div className="al-map-wrap">
      {interactive && (
        <div className="al-map-tooltip" aria-live="polite">
          {hovered ? (
            <>
              <strong>{getCountryNameZh(hovered.code)}</strong>
              <span>{getCountryNameEn(hovered.code)}</span>
              <span className="al-map-tip-count">
                {hovered.count > 0 ? `${hovered.count} 道收录菜肴` : "暂无开放数据收录"}
              </span>
            </>
          ) : (
            <span>悬停或点击地图任意国家与地区，或通过列表检索小型岛国与地区</span>
          )}
        </div>
      )}

      <svg className="al-world-svg" viewBox="0 0 720 285" role={interactive ? "group" : "img"} aria-label="世界风味地图">
        {polygons.map((poly, index) => {
          const count = dishCounts?.get(poly.code) ?? 0;
          const isSelected = selectedCode === poly.code;
          const hasData = count > 0;
          const className = [
            "al-map-country",
            hasData ? "has-data" : "no-data",
            isSelected ? "selected" : "",
            interactive ? "interactive" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <path
              key={`${poly.code}-${index}`}
              d={poly.d}
              data-country-code={poly.code}
              className={className}
              tabIndex={interactive ? 0 : undefined}
              role={interactive ? "button" : undefined}
              aria-label={interactive ? `${getCountryNameZh(poly.code)}（${getCountryNameEn(poly.code)}）` : undefined}
              aria-pressed={interactive ? isSelected : undefined}
              onMouseEnter={interactive ? () => setHovered({ code: poly.code, count }) : undefined}
              onMouseLeave={interactive ? () => setHovered(undefined) : undefined}
              onFocus={interactive ? () => setHovered({ code: poly.code, count }) : undefined}
              onBlur={interactive ? () => setHovered(undefined) : undefined}
              onClick={interactive && onSelect ? () => onSelect(poly.code) : undefined}
              onKeyDown={
                interactive && onSelect
                  ? event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(poly.code);
                      }
                    }
                  : undefined
              }
            />
          );
        })}
      </svg>
    </div>
  );
}

import "@fontsource-variable/bodoni-moda/wght.css";
import "@fontsource-variable/bodoni-moda/wght-italic.css";

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`al-wordmark ${compact ? "al-wordmark--compact" : ""}`} aria-label="A Larder of Sorts">
      <span className="al-wm-line" aria-hidden="true">
        <span className="al-wm-small">A</span>
        <span className="al-wm-display">Larder</span>
        <span className="al-wm-of">of</span>
        <span className="al-wm-display">Sorts</span>
      </span>
    </span>
  );
}

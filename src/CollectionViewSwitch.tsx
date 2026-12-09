export function CollectionViewSwitch({ overview, onChange, label }: {
  overview: boolean;
  onChange: (overview: boolean) => void;
  label: string;
}) {
  return (
    <div className="collection-view-switch" role="group" aria-label={label} data-overview={overview}>
      <button type="button" aria-pressed={!overview} onClick={() => onChange(false)}>按年月</button>
      <button type="button" aria-pressed={overview} onClick={() => onChange(true)}>总览</button>
    </div>
  );
}

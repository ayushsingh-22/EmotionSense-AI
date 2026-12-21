type Range = { from: string; to: string };

export function HistoryRange({ range, onChange }: { range: Range; onChange: (range: Range) => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      {(["from", "to"] as const).map(key => (
        <label key={key} className="min-w-0 text-sm font-medium capitalize">
          {key}
          <input type="date" className="mt-1 block w-full min-w-0 rounded-2xl border bg-card"
            value={range[key]} min={key === "to" ? range.from : undefined} max={key === "from" ? range.to : undefined}
            onChange={event => onChange({ ...range, [key]: event.target.value })} />
        </label>
      ))}
    </div>
  );
}

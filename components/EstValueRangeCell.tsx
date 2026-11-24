import { InlineCurrency } from "./InlineEdit";

// Shared low–high estimated-value editor for the Active/Upcoming 1031
// exchange list tables — InlineCurrency already renders "$1,234,567" with
// commas when not focused, so both ends of the range get that for free.
export default function EstValueRangeCell({
  min,
  max,
  onCommitMin,
  onCommitMax,
}: {
  min?: number;
  max?: number;
  onCommitMin: (v: number | undefined) => void;
  onCommitMax: (v: number | undefined) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <div className="flex-1 min-w-0">
        <InlineCurrency value={min} onCommit={onCommitMin} placeholder="Low" />
      </div>
      <span style={{ color: "var(--text-dimmer)" }}>–</span>
      <div className="flex-1 min-w-0">
        <InlineCurrency value={max} onCommit={onCommitMax} placeholder="High" />
      </div>
    </div>
  );
}

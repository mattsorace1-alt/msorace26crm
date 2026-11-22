// A one-line "why is this here" hint shown under a record's name whenever a
// workspace is narrowing the list — so a match never feels like a mystery.
export default function MatchReasonTag({ reason }: { reason?: string }) {
  if (!reason) return null;
  return (
    <div className="text-xs truncate" style={{ color: "var(--text-dimmer)" }} title={reason}>
      {reason}
    </div>
  );
}

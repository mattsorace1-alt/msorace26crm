// Shown at the top of any page whose list is currently narrowed by the
// active workspace (see lib/workspaceMatch.ts) — so a shorter list reads as
// "scoped", not as a bug or an empty dataset.
export default function WorkspaceBanner({
  workspace,
  note,
}: {
  workspace: { name: string; color: string } | null | undefined;
  note: string;
}) {
  if (!workspace) return null;
  return (
    <div
      className="panel p-3 mb-6 flex items-center gap-2 text-sm"
      style={{ background: `${workspace.color}1A`, borderColor: `${workspace.color}55` }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 999, background: workspace.color, display: "inline-block" }} />
      <span>
        Scoped to <strong>{workspace.name}</strong> — {note}
      </span>
    </div>
  );
}

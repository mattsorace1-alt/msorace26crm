"use client";

// A <th> with a drag handle on its right edge for column-width resizing.
// Pass `onResizeStart` from useColumnWidths' `startResize`, bound to this
// column's index. Omit `index` (or pass -1) on the trailing actions column
// to skip the handle — nothing useful to resize there.
export default function ResizableTh({
  children,
  index,
  onResizeStart,
  className,
}: {
  children?: React.ReactNode;
  index: number;
  onResizeStart?: (index: number, startX: number, allWidths: number[]) => void;
  className?: string;
}) {
  return (
    <th className={className} style={{ position: "relative" }}>
      {children}
      {onResizeStart && index >= 0 && (
        <span
          className="col-resize-handle"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const th = (e.currentTarget as HTMLElement).closest("th");
            const tr = th?.closest("tr");
            const allWidths = tr
              ? Array.from(tr.children).map((el) => (el as HTMLElement).getBoundingClientRect().width)
              : [];
            onResizeStart(index, e.clientX, allWidths);
          }}
        />
      )}
    </th>
  );
}

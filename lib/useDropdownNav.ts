import { useState, KeyboardEvent } from "react";

// Shared Up/Down/Enter/Escape behavior for any custom dropdown/autocomplete
// (rule: "keyboard nav on every dropdown" — consistent everywhere).
export function useDropdownNav<T>(matches: T[], onSelect: (item: T) => void, onClose: () => void) {
  const [activeIndex, setActiveIndex] = useState(-1);

  function reset() {
    setActiveIndex(-1);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (matches.length ? Math.min(i + 1, matches.length - 1) : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (matches.length ? Math.max(i - 1, 0) : -1));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && activeIndex < matches.length) {
        e.preventDefault();
        onSelect(matches[activeIndex]);
        reset();
      }
    } else if (e.key === "Escape") {
      onClose();
      reset();
    }
  }

  return { activeIndex, setActiveIndex, onKeyDown, reset };
}

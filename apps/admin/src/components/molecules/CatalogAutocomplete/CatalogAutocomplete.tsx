import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue.js";

export type CatalogAutocompleteProps<T> = {
  label: string;
  value: string;
  /** Texto exibido no input quando há seleção (ex.: "01.07.01 - descrição"). */
  selectedLabel?: string;
  placeholder?: string;
  /** data-testid do input. */
  "data-testid"?: string;
  debounceMs?: number;
  minQueryLength?: number;
  helperText?: string | null;
  disabled?: boolean;
  fetchItems: (q: string) => Promise<T[]>;
  getOptionValue: (item: T) => string;
  getOptionLabel: (item: T) => string;
  onSelect: (item: T | null) => void;
  /** Chamado a cada digitação (antes do debounce). */
  onInputChange?: (raw: string) => void;
};

export function CatalogAutocomplete<T>({
  label,
  value,
  selectedLabel,
  placeholder,
  "data-testid": dataTestId,
  debounceMs = 300,
  minQueryLength = 0,
  helperText,
  disabled,
  fetchItems,
  getOptionValue,
  getOptionLabel,
  onSelect,
  onInputChange,
}: CatalogAutocompleteProps<T>) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(selectedLabel || value);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<T[]>([]);
  const [error, setError] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, debounceMs);
  const skipFetchRef = useRef(false);

  useEffect(() => {
    if (selectedLabel) {
      setQuery(selectedLabel);
    } else if (!query && value) {
      setQuery(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só sincroniza quando valor externo muda
  }, [value, selectedLabel]);

  useEffect(() => {
    if (skipFetchRef.current) {
      skipFetchRef.current = false;
      return;
    }
    if (!open) return;
    const q = debouncedQuery.trim();
    if (q.length < minQueryLength) {
      setItems([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchItems(q)
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
        .catch((err: unknown) => {
        if (!cancelled) {
          setItems([]);
          const status =
            err && typeof err === "object" && "status" in err
              ? Number((err as { status: number }).status)
              : 0;
          setError(
            status === 401
              ? "Sessão expirada. Faça login novamente."
              : "Falha ao buscar o catálogo.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, fetchItems, minQueryLength, open]);

  useEffect(() => {
    function onDocClick(ev: MouseEvent) {
      if (!rootRef.current?.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleInput = useCallback(
    (raw: string) => {
      setQuery(raw);
      setOpen(true);
      onInputChange?.(raw);
      if (!raw.trim()) {
        onSelect(null);
      }
    },
    [onInputChange, onSelect],
  );

  const handlePick = useCallback(
    (item: T) => {
      skipFetchRef.current = true;
      const labelText = getOptionLabel(item);
      setQuery(labelText);
      setOpen(false);
      setItems([]);
      onSelect(item);
    },
    [getOptionLabel, onSelect],
  );

  return (
    <div className="relative w-full" ref={rootRef} data-testid={dataTestId ? `${dataTestId}-root` : undefined}>
      <label className="exeq-label" htmlFor={dataTestId}>
        {label}
      </label>
      <input
        id={dataTestId}
        className="exeq-input"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        value={query}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={() => setOpen(true)}
        data-testid={dataTestId}
      />
      {helperText ? (
        <p className="mt-1 text-xs text-text-secondary" data-testid={dataTestId ? `${dataTestId}-helper` : undefined}>
          {helperText}
        </p>
      ) : null}
      {error ? (
        <p className="mt-1 text-xs text-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {open && (loading || items.length > 0) ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-exeq border border-border bg-surface shadow-md"
          data-testid={dataTestId ? `${dataTestId}-list` : undefined}
        >
          {loading ? (
            <li className="px-3 py-2 text-sm text-text-secondary">Buscando…</li>
          ) : (
            items.map((item) => {
              const optionValue = getOptionValue(item);
              return (
                <li key={optionValue} role="option">
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-surface-secondary"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handlePick(item)}
                    data-testid={dataTestId ? `${dataTestId}-option-${optionValue}` : undefined}
                  >
                    {getOptionLabel(item)}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}

import { useEffect, useState } from "react";
import { errorText } from "../hooks/useAsync";
import * as api from "../lib/api";
import type { OffProduct } from "../lib/types";
import BarcodeScanner from "./BarcodeScanner";

type OffProductSearchProps = {
  onSelect: (product: OffProduct) => void;
};

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; products: OffProduct[] }
  | { status: "error"; error: string };

const lang = navigator.language.slice(0, 2).toLowerCase();

// Searches Open Food Facts as you type or scans a barcode, letting you pick a
// product to prefill the ingredient's name and per-100 g macros
export default function OffProductSearch({ onSelect }: OffProductSearchProps) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchState>({ status: "idle" });
  const [selected, setSelected] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;

    // Debounced; `cancelled` drops responses for queries the user has typed past
    let cancelled = false;
    const timer = setTimeout(async () => {
      setResult({ status: "loading" });
      try {
        const products = await api.searchOff(q, lang);
        if (!cancelled) setResult({ status: "done", products });
      } catch (e) {
        if (!cancelled) setResult({ status: "error", error: errorText(e) });
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  // Too short to search: show nothing rather than results for an older query
  const state: SearchState = query.trim().length < 2 ? { status: "idle" } : result;

  function select(product: OffProduct) {
    setSelected(product.code);
    onSelect(product);
  }

  return (
    <div className="rounded-2xl border border-line bg-cream p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink-2">Search food database</span>
        <button
          type="button"
          onClick={() => setScannerOpen((open) => !open)}
          className="rounded-full border border-leaf-200 bg-surface px-3 py-1.5 text-xs font-semibold text-leaf-700 transition-colors hover:bg-leaf-50 cursor-pointer"
        >
          {scannerOpen ? "Close scanner" : "Scan barcode"}
        </button>
      </div>

      {scannerOpen ? (
        <BarcodeScanner
          onDetected={async (code) => {
            const product = await api.lookupOff(code);
            select(product);
            setQuery("");
            setScannerOpen(false);
          }}
          onClose={() => setScannerOpen(false)}
        />
      ) : (
        <>
          <label htmlFor="off-search" className="sr-only">
            Search food database
          </label>
          <input
            id="off-search"
            type="search"
            placeholder="e.g. greek yogurt, oat flakes"
            autoComplete="off"
            className="field bg-surface text-sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          {state.status === "loading" && (
            <div className="flex justify-center py-5">
              <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-line border-t-leaf-500" />
            </div>
          )}

          {state.status === "error" && (
            <p className="mt-3 text-sm text-danger-fg">{state.error}</p>
          )}

          {state.status === "done" && state.products.length === 0 && (
            <p className="py-5 text-center text-sm text-muted">
              No products with full nutrition data found
            </p>
          )}

          {state.status === "done" && state.products.length > 0 && (
            <ul
              role="listbox"
              aria-label="Search results"
              className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1"
            >
              {state.products.map((p) => {
                const isSelected = selected === p.code;
                return (
                  <li key={p.code} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => select(p)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "border-leaf-500 bg-leaf-50"
                          : "border-line bg-surface hover:border-leaf-300"
                      }`}
                    >
                      <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                      {p.brand && <p className="truncate text-xs text-muted">{p.brand}</p>}
                      <p className="num mt-1 text-[11px] text-muted">
                        {p.calories} kcal · P {p.protein} · C {p.carbs} · F {p.fat} / 100g
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <p className="mt-3 text-[11px] text-muted">
        Data:{" "}
        <a
          href="https://world.openfoodfacts.org"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-ink-2"
        >
          Open Food Facts
        </a>
        ,{" "}
        <a
          href="https://opendatacommons.org/licenses/odbl/1-0/"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-ink-2"
        >
          ODbL
        </a>
      </p>
    </div>
  );
}

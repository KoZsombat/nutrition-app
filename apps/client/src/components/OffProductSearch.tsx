import { useEffect, useState } from "react";
import { LuScanLine, LuSearch } from "react-icons/lu";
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
    <div className="import-box">
      <div className="row-between">
        <span className="field-label" id="food-database-label">
          Food database and barcode
        </span>
        <button
          type="button"
          onClick={() => setScannerOpen((open) => !open)}
          className="btn btn-secondary btn-small"
          aria-expanded={scannerOpen}
        >
          <LuScanLine size={16} aria-hidden="true" />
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
          <div className="search-wrap">
            <LuSearch className="search-icon" size={16} aria-hidden="true" />
            <input
              id="off-search"
              type="search"
              aria-label="Search food database"
              placeholder="e.g. greek yogurt, oat flakes"
              autoComplete="off"
              className="field field--search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          {state.status === "loading" && (
            <div style={{ display: "flex", justifyContent: "center", padding: "12px 0" }}>
              <div className="spinner" role="status" aria-label="Searching products" />
            </div>
          )}

          {state.status === "error" && <p className="field-error">{state.error}</p>}

          {state.status === "done" && state.products.length === 0 && (
            <p className="helper">No products with full nutrition data found.</p>
          )}

          {state.status === "done" && state.products.length > 0 && (
            <ul
              role="listbox"
              aria-label="Search results"
              className="meal-rows"
              style={{ maxHeight: 280, overflowY: "auto" }}
            >
              {state.products.map((product) => {
                const isSelected = selected === product.code;
                return (
                  <li key={product.code} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => select(product)}
                      className="option"
                      style={
                        isSelected
                          ? { borderColor: "var(--main)", background: "var(--main-subtle)" }
                          : undefined
                      }
                    >
                      <span className="option-copy">
                        <span className="option-name">{product.name}</span>
                        {product.brand && (
                          <span className="option-macros">{product.brand}</span>
                        )}
                        <span className="option-macros num">
                          {product.calories} kcal · P {product.protein} · C {product.carbs} · F{" "}
                          {product.fat} / 100 g
                        </span>
                      </span>
                      {isSelected && <span className="pill pill--done">Selected</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <p className="helper">
        Data:{" "}
        <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="link">
          Open Food Facts
        </a>
        ,{" "}
        <a
          href="https://opendatacommons.org/licenses/odbl/1-0/"
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          ODbL
        </a>
      </p>
    </div>
  );
}

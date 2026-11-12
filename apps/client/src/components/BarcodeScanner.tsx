import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "../hooks/useAsync";

type BarcodeScannerProps = {
  // Performs the actual lookup; reject to show the error and allow rescanning
  onDetected: (code: string) => Promise<void>;
  onClose: () => void;
};

type BarcodeResult = { rawValue: string };

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<BarcodeResult[]>;
};

type BarcodeDetectorConstructor = {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
};

// EAN-8, UPC-A/E, EAN-13 and ITF-14 cover retail food packaging
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "itf", "code_128"];

function cameraErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access was denied. Enter the barcode below instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera found. Enter the barcode below instead.";
  }
  if (name === "NotReadableError") {
    return "The camera is in use by another app. Enter the barcode below instead.";
  }
  return errorText(error);
}

// Opens the rear camera and decodes a barcode, using the browser's native
// BarcodeDetector where available and ZXing (loaded on demand) elsewhere.
export default function BarcodeScanner({ onDetected, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const haltRef = useRef<(() => void) | null>(null);
  const onDetectedRef = useRef(onDetected);
  const busyRef = useRef(false);

  const [attempt, setAttempt] = useState(0);
  const [detected, setDetected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const lookup = useCallback(async (raw: string) => {
    const code = raw.replace(/\D/g, "");
    if (code.length < 8 || code.length > 14) {
      setManualError("A barcode has 8 to 14 digits");
      return;
    }
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setDetected(code);
    setLookupError(null);
    setManualError(null);
    // Stop the camera while the network lookup runs
    haltRef.current?.();

    try {
      await onDetectedRef.current(code);
    } catch (e) {
      setLookupError(errorText(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let halted = false;
    let stream: MediaStream | null = null;
    let controls: { stop: () => void } | null = null;
    let timer: number | undefined;

    const halt = () => {
      halted = true;
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      controls?.stop();
      controls = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
    haltRef.current = halt;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser cannot open a camera. Enter the barcode below.");
      }

      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (disposed) return halt();

      const video = videoRef.current;
      if (!video) return halt();
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      // The Barcode Detection API is missing from TypeScript's DOM lib
      const globalScope = window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor };
      const Detector = globalScope.BarcodeDetector;

      if (Detector) {
        let formats = FORMATS;
        if (Detector.getSupportedFormats) {
          const supported = await Detector.getSupportedFormats();
          formats = FORMATS.filter((format) => supported.includes(format));
        }
        const detector = formats.length > 0 ? new Detector({ formats }) : new Detector();

        const tick = async () => {
          if (disposed || halted) return;
          try {
            const results = await detector.detect(video);
            const value = results[0]?.rawValue;
            if (value) {
              void lookup(value);
              return;
            }
          } catch {
            // Video may not have a frame yet; try again
          }
          if (!disposed && !halted) timer = window.setTimeout(tick, 250);
        };
        void tick();
        return;
      }

      // Safari and Firefox lack BarcodeDetector; load ZXing only when scanning
      const [{ BrowserMultiFormatReader }, { BarcodeFormat }] = await Promise.all([
        import("@zxing/browser"),
        import("@zxing/library"),
      ]);
      if (disposed) return;

      const reader = new BrowserMultiFormatReader();
      reader.possibleFormats = [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.ITF,
        BarcodeFormat.CODE_128,
      ];
      const zxingControls = await reader.decodeFromVideoElement(video, (result) => {
        if (result) void lookup(result.getText());
      });
      if (disposed) zxingControls.stop();
      else controls = zxingControls;
    }

    start().catch((e: unknown) => {
      if (disposed) return;
      halt();
      setCameraError(cameraErrorMessage(e));
    });

    return () => {
      disposed = true;
      halt();
      if (haltRef.current === halt) haltRef.current = null;
    };
  }, [attempt, lookup]);

  function rescan() {
    setDetected(null);
    setCameraError(null);
    setLookupError(null);
    setManualError(null);
    setAttempt((value) => value + 1);
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="relative aspect-4/3 overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          muted
          playsInline
          autoPlay
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-24 w-4/5 rounded-xl border-2 border-white/70" />
        </div>
        {detected && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/65 px-4 text-center text-white">
            <span className="num text-sm tracking-wide">{detected}</span>
            <span className="text-xs text-white/80">
              {busy ? "Looking up product…" : "Barcode read"}
            </span>
          </div>
        )}
      </div>

      {cameraError && <p className="text-sm text-danger-fg">{cameraError}</p>}
      {lookupError && <p className="text-sm text-danger-fg">{lookupError}</p>}

      <div className="flex gap-2">
        <label htmlFor="barcode-manual" className="sr-only">
          Barcode
        </label>
        <input
          id="barcode-manual"
          inputMode="numeric"
          autoComplete="off"
          placeholder="or type the barcode"
          className="field bg-surface text-sm"
          value={manual}
          onChange={(e) => setManual(e.target.value.replace(/\D/g, "").slice(0, 14))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void lookup(manual);
            }
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void lookup(manual)}
          className="shrink-0 rounded-full bg-leaf-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-leaf-600 disabled:opacity-60 cursor-pointer"
        >
          Look up
        </button>
      </div>
      {manualError && <p className="text-sm text-danger-fg">{manualError}</p>}

      <div className="flex justify-between gap-2">
        <button
          type="button"
          onClick={rescan}
          className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-leaf-50 cursor-pointer"
        >
          Scan again
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-leaf-50 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

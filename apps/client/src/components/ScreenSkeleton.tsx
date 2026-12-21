export default function ScreenSkeleton({ variant = "list" }: { variant?: "today" | "list" }) {
  if (variant === "today") {
    return (
      <div className="sk-stack" aria-busy="true" aria-label="Loading today">
        <span className="sr-only">Loading today</span>
        <div className="sk-head" aria-hidden="true">
          <span className="sk-block sk-date" />
          <span className="sk-block sk-title" />
        </div>
        <div className="sk-hero" aria-hidden="true">
          <div className="sk-hero-top">
            <span className="sk-ring" />
            <div className="sk-lines">
              <span className="sk-block sk-line sk-line--lg" />
              <span className="sk-block sk-line sk-line--sm" />
              <span className="sk-block sk-line sk-line--sm" />
            </div>
          </div>
          <div className="sk-macros">
            <span className="sk-macro" />
            <span className="sk-macro" />
            <span className="sk-macro" />
          </div>
        </div>
        <span className="sk-btn" aria-hidden="true" />
        <span className="sk-band" aria-hidden="true" />
        <span className="sk-row" aria-hidden="true" />
        <span className="sk-row" aria-hidden="true" />
        <span className="sk-tile" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="sk-stack" aria-busy="true" aria-label="Loading">
      <span className="sr-only">Loading</span>
      <div className="sk-head" aria-hidden="true">
        <span className="sk-block sk-date" />
        <span className="sk-block sk-title" />
      </div>
      <span className="sk-card" aria-hidden="true" />
      <span className="sk-row" aria-hidden="true" />
      <span className="sk-row" aria-hidden="true" />
      <span className="sk-row" aria-hidden="true" />
    </div>
  );
}

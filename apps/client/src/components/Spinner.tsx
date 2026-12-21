export default function Spinner() {
  return (
    <div className="spinner-wrap" role="status" aria-label="Loading">
      <div className="spinner" aria-hidden="true" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

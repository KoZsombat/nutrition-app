import { Component, type ReactNode } from "react";

type ErrorBoundaryProps = { children: ReactNode };
type ErrorBoundaryState = { hasError: boolean };

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="state-error-card" style={{ margin: "0 auto" }}>
        <h2>This screen hit a problem</h2>
        <p>Reload to try again. Nothing was changed on the server.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
          Reload
        </button>
      </main>
    );
  }
}

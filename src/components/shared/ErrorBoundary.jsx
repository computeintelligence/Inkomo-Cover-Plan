import React from "react";
import { AlertTriangle } from "lucide-react";

/**
 * Catches render errors in its subtree so a single component failure
 * doesn't unmount the entire admin shell. Surfaces the error message
 * AND the React component stack so the exact failing component can be
 * identified without the (minified) browser console.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error("ErrorBoundary caught render error:", error, info);
    this.setState({ info });
  }

  // Auto-recover: if the parent passes a `resetKey` that changes (e.g. data
  // finished loading), clear a stale error so the list isn't hidden forever
  // by a boundary that caught a transient crash which is now fixed.
  componentDidUpdate(prevProps) {
    if (this.state.error && this.props.resetKey !== undefined && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null, info: null });
    }
  }

  reset = () => this.setState({ error: null, info: null });

  render() {
    if (this.state.error) {
      return (
        <div className="m-4 p-6 rounded-xl border border-destructive/30 bg-destructive/5">
          <div className="flex items-center gap-2 mb-3 text-destructive">
            <AlertTriangle className="w-5 h-5" />
            <h2 className="font-semibold">This section couldn't load</h2>
          </div>
          <pre className="text-xs whitespace-pre-wrap break-words text-muted-foreground bg-muted rounded-lg p-3 overflow-auto max-h-40">
{this.state.error?.message || String(this.state.error)}
          </pre>
          {this.state.info?.componentStack && (
            <details open className="mt-2">
              <summary className="text-xs font-medium text-muted-foreground cursor-pointer">
                Component stack (shows which component failed)
              </summary>
              <pre className="text-[11px] whitespace-pre-wrap break-words text-destructive/80 bg-destructive/5 rounded-lg p-3 overflow-auto max-h-56 mt-1">
{this.state.info.componentStack}
              </pre>
            </details>
          )}
          <div className="flex gap-2 mt-4">
            <button
              onClick={this.reset}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium"
            >
              Try again
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 rounded-md border border-border text-sm font-medium"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
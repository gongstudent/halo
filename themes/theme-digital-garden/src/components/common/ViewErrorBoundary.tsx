import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export interface ViewErrorBoundaryProps {
  readonly children: ReactNode;
  readonly resetKey?: string;
}

interface ViewErrorBoundaryState {
  readonly error: Error | null;
}

/**
 * Keeps one broken view from blanking the whole SPA shell. Resetting on route
 * changes lets the user navigate away without a full page reload.
 */
export class ViewErrorBoundary extends Component<
  ViewErrorBoundaryProps,
  ViewErrorBoundaryState
> {
  override state: ViewErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Digital Garden view crashed", error, info.componentStack);
  }

  override componentDidUpdate(prevProps: ViewErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  private readonly handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (!this.state.error) {
      return this.props.children;
    }
    return (
      <div className="mx-auto flex min-h-[55vh] w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/[0.08] bg-zinc-50 text-zinc-400 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-500">
          <AlertTriangle size={18} aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
          这个页面暂时无法显示
        </h1>
        <p className="mt-1.5 text-xs leading-5 text-zinc-400 dark:text-zinc-500">
          页面渲染时遇到了问题，刷新后通常可以恢复。
        </p>
        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            <RefreshCw size={13} aria-hidden="true" />
            重新加载
          </button>
          <a
            href="#/"
            onClick={() => this.setState({ error: null })}
            className="inline-flex items-center rounded-lg border border-black/[0.08] px-3 py-2 text-xs text-zinc-600 transition hover:border-black/20 hover:text-zinc-900 dark:border-white/[0.08] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
          >
            返回首页
          </a>
        </div>
      </div>
    );
  }
}

export default ViewErrorBoundary;

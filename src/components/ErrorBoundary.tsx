import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  operationInfo?: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed && parsed.error) {
        return {
          hasError: true,
          message: parsed.error,
          operationInfo: parsed.path
            ? `${parsed.operationType ?? 'request'} on ${parsed.path}`
            : undefined,
        };
      }
    } catch {
      // Non-JSON error message
    }
    return {
      hasError: true,
      message: raw,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '', operationInfo: undefined });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060D1A] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#0B1528] p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Something went wrong</h2>
                {this.state.operationInfo && (
                  <p className="text-xs font-mono text-slate-400 mt-0.5">{this.state.operationInfo}</p>
                )}
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed break-words">
              {this.state.message}
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-4 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 font-medium text-sm px-4 transition-colors"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../localization/useT';
import { NeonButton } from './NeonButton';

interface ErrorBoundaryProps {
  /** When this changes, the boundary tries to show its children again. The route path is used. */
  resetKey: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  resetKey: string;
}

/**
 * Catches an error thrown while a page renders, so that one broken screen
 * does not leave the player with a blank page. Saved data is not touched.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState): Partial<ErrorBoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('A page failed to render.', error, info.componentStack);
  }

  render(): ReactNode {
    return this.state.error ? <CrashScreen message={this.state.error.message} /> : this.props.children;
  }
}

function CrashScreen({ message }: { message: string }) {
  const { t } = useT();
  return (
    <div role="alert" className="mx-auto grid min-h-full max-w-xl place-content-center gap-4 p-6">
      <h1 className="text-2xl font-bold text-neon-pink">{t.error.crashTitle}</h1>
      <p className="text-slate-300">{t.error.crashHint}</p>
      <pre className="panel max-h-48 overflow-auto whitespace-pre-wrap rounded-lg p-4 text-sm text-slate-200">{message}</pre>
      <div className="flex flex-wrap items-center gap-4">
        <NeonButton onClick={() => window.location.reload()}>{t.error.reload}</NeonButton>
        <Link to="/" className="font-semibold text-neon-cyan underline underline-offset-4">
          {t.common.menu}
        </Link>
      </div>
    </div>
  );
}

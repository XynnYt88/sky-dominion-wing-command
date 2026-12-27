import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Catches render/load errors (for example a GLB that fails to download on a weak mobile
 * connection, or a shader that a phone GPU rejects) so one broken asset or effect
 * no longer takes down the whole page with the root "This page didn't load" screen.
 */
export class SafeBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode; name?: string; onError?: (() => void) | undefined },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.warn(`[SafeBoundary${this.props.name ? `:${this.props.name}` : ""}] recovered from`, error, info.componentStack);
    this.props.onError?.();
  }
  override render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}

/**
 * @fileoverview Accessible React ErrorBoundary catching unexpected render or Firestore runtime errors.
 */

import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  public override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('MedSupply AI ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-12 max-w-2xl rounded-xl border border-[#B3261E] bg-[#FCE8E6] p-6 text-[#8C1D18]"
        >
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              error
            </span>
            <div className="space-y-3">
              <h2 className="text-lg font-bold">Application Recovery Notice</h2>
              <p className="text-sm leading-relaxed">{this.state.errorMessage}</p>
              <button
                type="button"
                onClick={this.handleReload}
                className="rounded-lg bg-[#0B57D0] px-4 py-2 text-sm font-medium text-white hover:bg-[#0842A0]"
              >
                Retry View
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

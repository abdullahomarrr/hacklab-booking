import { Component, ReactNode } from 'react';
import { Button } from './Button';
import Notice from './Notice';

/** Keeps a crash in one page from leaving the visitor with a blank screen. */
class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
    state = { hasFailed: false };

    static getDerivedStateFromError = () => ({ hasFailed: true });

    render() {
        return this.state.hasFailed ? (
            <Notice mood="sad" title="Something went wrong" text="Reloading the page usually fixes it.">
                <Button onClick={() => window.location.reload()}>Reload</Button>
            </Notice>
        ) : (
            this.props.children
        );
    }
}

export default ErrorBoundary;

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CheckIcon } from './icons';
import styles from './Toast.module.css';

interface Message {
    text: string;
    isError: boolean;
}

interface ToastApi {
    success: (text: string) => void;
    error: (text: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Popovers are drawn above everything else on the page, open dialogs included. */
const showOnTop = (element: HTMLElement | null) => {
    element?.setAttribute('popover', 'manual');
    element?.showPopover?.();
};

/** Shows one short message at a time at the bottom of the screen. */
export const ToastProvider = ({ children }: { children: ReactNode }) => {
    const [message, setMessage] = useState<Message | null>(null);
    const success = useCallback((text: string) => setMessage({ text, isError: false }), []);
    const error = useCallback((text: string) => setMessage({ text, isError: true }), []);
    const toast = useMemo(() => ({ success, error }), [success, error]);

    useEffect(() => {
        const timer = setTimeout(() => setMessage(null), message?.isError ? 7000 : 4500);
        return () => clearTimeout(timer);
    }, [message]);

    return (
        <ToastContext.Provider value={toast}>
            {children}
            {message && (
                <div
                    ref={showOnTop}
                    key={message.text}
                    className={styles.toast}
                    role={message.isError ? 'alert' : 'status'}
                >
                    {!message.isError && <CheckIcon />}
                    {message.text}
                </div>
            )}
        </ToastContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = (): ToastApi => {
    const toast = useContext(ToastContext);
    if (!toast) {
        throw new Error('useToast only works inside a ToastProvider');
    }
    return toast;
};

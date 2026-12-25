import { FormEvent, ReactNode, useEffect, useId, useRef } from 'react';
import classNames from '../lib/classNames';
import { Button } from './Button';
import styles from './Dialog.module.css';

interface DialogProps {
    title: string;
    text?: ReactNode;
    confirmLabel: string;
    cancelLabel?: string;
    isDangerous?: boolean;
    isBusy?: boolean;
    isWide?: boolean;
    canConfirm?: boolean;
    onConfirm: () => void;
    onClose: () => void;
    children?: ReactNode;
}

/** A question on top of the page, with optional fields. Escape and the second button both close it. */
const Dialog = ({
    title,
    text,
    confirmLabel,
    cancelLabel = 'Never mind',
    isDangerous = false,
    isBusy = false,
    isWide = false,
    canConfirm = true,
    onConfirm,
    onClose,
    children,
}: DialogProps) => {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => dialog.current?.showModal(), []);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (canConfirm && !isBusy) {
            onConfirm();
        }
    };

    return (
        <dialog
            ref={dialog}
            className={classNames(styles.dialog, isWide && styles.wide)}
            aria-labelledby={titleId}
            onClose={onClose}
        >
            <form className={styles.form} onSubmit={submit} noValidate>
                <h2 id={titleId}>{title}</h2>
                {text && <p className={styles.text}>{text}</p>}
                {children}
                <div className={styles.actions}>
                    <Button size="large" onClick={onClose}>
                        {cancelLabel}
                    </Button>
                    <Button
                        type="submit"
                        size="large"
                        variant={isDangerous ? 'danger' : 'primary'}
                        disabled={!canConfirm || isBusy}
                    >
                        {confirmLabel}
                    </Button>
                </div>
            </form>
        </dialog>
    );
};

export default Dialog;

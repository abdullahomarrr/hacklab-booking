import { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import classNames from '../lib/classNames';
import styles from './Button.module.css';
import { ArrowRightIcon } from './icons';

interface Look {
    variant?: 'primary' | 'secondary' | 'ghost' | 'quiet' | 'danger' | 'dangerText';
    size?: 'small' | 'medium' | 'large';
    className?: string;
}

const look = ({ variant = 'secondary', size = 'medium', className }: Look) =>
    classNames(styles.button, styles[variant], styles[size], className);

type ButtonProps = Look & ButtonHTMLAttributes<HTMLButtonElement>;

export const Button = ({ variant, size, className, type = 'button', ...rest }: ButtonProps) => (
    <button type={type} className={look({ variant, size, className })} {...rest} />
);

interface ButtonLinkProps extends Look {
    to: string;
    children: ReactNode;
}

/** A link that looks like a button. */
export const ButtonLink = ({ variant, size, className, to, children }: ButtonLinkProps) => (
    <Link to={to} className={look({ variant, size, className })}>
        {children}
    </Link>
);

/** The main action of a page. */
export const FillButton = ({
    className,
    children,
    type = 'button',
    ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button
        type={type}
        className={classNames(look({ variant: 'primary', size: 'large' }), styles.fill, className)}
        {...rest}
    >
        <span>{children}</span>
        <ArrowRightIcon size={16} className={styles.arrow} />
    </button>
);

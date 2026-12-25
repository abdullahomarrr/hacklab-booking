import { useLayoutEffect } from 'react';
import { Outlet, useOutletContext } from 'react-router-dom';
import { useProfile } from '../api/queries';
import { Profile } from '../api/types';
import { applyTheme } from '../lib/theme';
import { Loading } from './Notice';
import styles from './Page.module.css';
import Sidebar from './Sidebar';

/** Loads who is signed in, which everything inside can then count on. */
export const SignedIn = () => {
    const { data: profile, error } = useProfile();
    const theme = profile?.theme;
    useLayoutEffect(() => {
        if (theme) {
            applyTheme(theme);
        }
    }, [theme]);

    return profile ? <Outlet context={profile} /> : <Loading error={error} />;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useMe = () => useOutletContext<Profile>();

/** The sidebar, with the current page next to it. */
const Layout = () => {
    const me = useMe();
    return (
        <div className={styles.layout}>
            <Sidebar profile={me} />
            <Outlet context={me} />
        </div>
    );
};

export default Layout;

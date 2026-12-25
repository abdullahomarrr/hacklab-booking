import { ReactNode, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Profile } from '../api/types';
import classNames from '../lib/classNames';
import { canManageAccess, canReview, ROLE_NAMES } from '../lib/people';
import { Avatar } from './Avatar';
import {
    CalendarPlusIcon,
    CheckCircleIcon,
    GearIcon,
    HomeIcon,
    ListIcon,
    PeopleIcon,
    ShieldIcon,
    SidebarIcon,
} from './icons';
import Mascot from './Mascot';
import styles from './Sidebar.module.css';

const STORAGE_KEY = 'hacklab-sidebar';

interface NavItemProps {
    to: string;
    label: string;
    icon: ReactNode;
    count?: number;
}

const NavItem = ({ to, label, icon, count = 0 }: NavItemProps) => {
    const name = count > 0 ? `${label}, ${count} waiting` : label;
    return (
        <NavLink
            to={to}
            end={to === '/'}
            title={name}
            aria-label={name}
            className={({ isActive }) => classNames(styles.link, isActive && styles.active)}
        >
            {icon}
            <span className={styles.text}>{label}</span>
            {count > 0 && <span className={styles.badge}>{count}</span>}
        </NavLink>
    );
};

const describeRole = ({ role, approves }: Profile) =>
    canReview(role) && approves.length > 0 ? `${ROLE_NAMES[role]} · ${approves.join(', ')}` : ROLE_NAMES[role];

const Sidebar = ({ profile }: { profile: Profile }) => {
    const [isCollapsed, setIsCollapsed] = useState(() => localStorage.getItem(STORAGE_KEY) === 'collapsed');
    const isReviewer = canReview(profile.role);
    const isManager = canManageAccess(profile.role);

    const toggle = () => {
        localStorage.setItem(STORAGE_KEY, isCollapsed ? 'open' : 'collapsed');
        setIsCollapsed(!isCollapsed);
    };
    const toggleLabel = isCollapsed ? 'Expand sidebar' : 'Collapse sidebar';

    return (
        <nav aria-label="Main" className={classNames(styles.sidebar, isCollapsed && styles.collapsed)}>
            <Link to="/" className={styles.logo} aria-label="Hacklab home">
                <Mascot width={isCollapsed ? 44 : 46} />
                <span className={styles.text}>
                    <strong>Hacklab</strong>
                    <small>Room booking · UTM</small>
                </span>
            </Link>

            <div className={styles.section}>
                <NavItem to="/" label="Home" icon={<HomeIcon />} />
                <NavItem to="/book" label="Book a room" icon={<CalendarPlusIcon />} />
                <NavItem to="/bookings" label="My bookings" icon={<ListIcon />} />
                <NavItem to="/groups" label="Groups" icon={<PeopleIcon />} />
            </div>

            {(isReviewer || isManager) && (
                <div className={classNames(styles.section, styles.manage)}>
                    <div className={styles.sectionTitle}>Manage</div>
                    {isReviewer && (
                        <NavItem
                            to="/approvals"
                            label="Approvals"
                            icon={<CheckCircleIcon />}
                            count={profile.waitingForReview}
                        />
                    )}
                    {isManager && <NavItem to="/admin" label="Admin" icon={<ShieldIcon />} />}
                </div>
            )}

            <div className={classNames(styles.section, styles.bottom)}>
                <NavItem to="/settings" label="Settings" icon={<GearIcon />} />
                <button
                    type="button"
                    className={classNames(styles.link, styles.toggle)}
                    title={toggleLabel}
                    aria-label={toggleLabel}
                    aria-expanded={!isCollapsed}
                    onClick={toggle}
                >
                    <SidebarIcon />
                    <span className={styles.text}>Collapse sidebar</span>
                </button>
                <div className={styles.me} title={profile.name}>
                    <Avatar name={profile.name} />
                    <span className={styles.text}>
                        <strong>{profile.name}</strong>
                        <small>{describeRole(profile)}</small>
                    </span>
                </div>
            </div>
        </nav>
    );
};

export default Sidebar;

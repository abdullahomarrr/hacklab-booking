import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api/client';
import { Channel, CHANNELS, EventName, Profile, Theme, WebhookApp } from '../api/types';
import { Button } from '../components/Button';
import Field from '../components/Field';
import fieldStyles from '../components/Field.module.css';
import { useMe } from '../components/Layout';
import Page from '../components/Page';
import Segmented from '../components/Segmented';
import tableStyles from '../components/Table.module.css';
import useAction from '../hooks/useAction';
import { NAME_LENGTH } from '../lib/bookingRules';
import classNames from '../lib/classNames';
import { canManageAccess, canReview } from '../lib/people';
import { applyTheme } from '../lib/theme';
import styles from './Settings.module.css';

const SIGN_OUT = 'https://hacklabbooking.utm.utoronto.ca/Shibboleth.sso/Logout?return=https://cssc.utm.utoronto.ca/';

const APP_NAMES: Record<Channel, string> = { email: 'Email', slack: 'Slack', discord: 'Discord' };
const WEBHOOK_HINTS: Record<WebhookApp, string> = {
    discord: 'https://discord.com/api/webhooks/…',
    slack: 'https://hooks.slack.com/services/…',
};

const THEMES: { value: Theme; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
];

/** The updates someone can get, which depend on what they do here. */
const getEvents = ({ role }: Profile): [EventName, string][] => [
    ...(canReview(role) ? [['BOOKING_APPROVAL_REQUESTED', 'A request is waiting for me'] as [EventName, string]] : []),
    ...(canManageAccess(role) ? [['ROOM_ACCESS_REQUESTED', 'Someone needs TCard access'] as [EventName, string]] : []),
    ['BOOKING_STATUS_CHANGED', 'My booking is approved or declined'],
    ['GROUP_BOOKING_CREATED', 'Someone books for my group'],
    ['USER_INVITED_TO_GROUP', 'I am invited to a group'],
    ['ROOM_ACCESS_CHANGED', 'My TCard access changes'],
    ['BOOKING_REMINDER', 'Reminder 1 hour before a booking'],
];

const webhookOf = (profile: Profile, app: WebhookApp) => profile[`${app}Webhook`];
const isConnected = (profile: Profile, channel: Channel) => channel === 'email' || webhookOf(profile, channel) !== null;

interface NotificationsProps {
    me: Profile;
    value: Profile['webhooks'];
    onChange: (value: Profile['webhooks']) => void;
}

const Notifications = ({ me, value, onChange }: NotificationsProps) => {
    const toggle = (event: EventName, channel: Channel) => {
        const chosen = value[event];
        const next = CHANNELS.filter((item) => chosen.includes(item) !== (item === channel));
        onChange({ ...value, [event]: next });
    };
    return (
        <section aria-labelledby="notifications" className={styles.section}>
            <div>
                <h2 id="notifications">Notifications</h2>
                <p>Choose where each update reaches you. Slack and Discord need to be connected below first.</p>
            </div>
            <div className={tableStyles.scroll}>
                <table className={classNames(tableStyles.table, styles.table)}>
                    <thead>
                        <tr>
                            <th scope="col">Update</th>
                            {CHANNELS.map((channel) => (
                                <th key={channel} scope="col">
                                    {APP_NAMES[channel]}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {getEvents(me).map(([event, label]) => (
                            <tr key={event}>
                                <th scope="row">{label}</th>
                                {CHANNELS.map((channel) => (
                                    <td key={channel}>
                                        <input
                                            type="checkbox"
                                            aria-label={`${APP_NAMES[channel]}: ${label}`}
                                            disabled={!isConnected(me, channel)}
                                            checked={isConnected(me, channel) && value[event].includes(channel)}
                                            onChange={() => toggle(event, channel)}
                                        />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
};

/** Connecting saves right away, so it can be tested before choosing what to send there. */
const ConnectedApp = ({ me, app }: { me: Profile; app: WebhookApp }) => {
    const { run, isBusy } = useAction();
    const [url, setUrl] = useState('');
    const current = webhookOf(me, app);
    const name = APP_NAMES[app];
    const save = (value: string | null) => () => api.put('/accounts', { [`${app}Webhook`]: value });

    const connect = async (event: FormEvent) => {
        event.preventDefault();
        if (url.trim() && (await run(save(url.trim()), `${name} is connected. Now pick what to send there.`))) {
            setUrl('');
        }
    };

    return (
        <form onSubmit={connect}>
            <Field
                id={app}
                label={
                    <>
                        {name} {current && <span className={styles.connected}>· connected</span>}
                    </>
                }
            >
                <div className={styles.app}>
                    <input
                        id={app}
                        className={fieldStyles.input}
                        placeholder={WEBHOOK_HINTS[app]}
                        autoComplete="off"
                        maxLength={300}
                        readOnly={current !== null}
                        value={current ?? url}
                        onChange={(event) => setUrl(event.target.value)}
                    />
                    {current ? (
                        <>
                            <Button
                                size="large"
                                disabled={isBusy}
                                onClick={() =>
                                    run(() => api.post(`/accounts/webhooks/${app}/test`), `Test sent to ${name}.`)
                                }
                            >
                                Send test
                            </Button>
                            <Button
                                size="large"
                                variant="quiet"
                                disabled={isBusy}
                                onClick={() => run(save(null), `${name} is disconnected.`)}
                            >
                                Disconnect
                            </Button>
                        </>
                    ) : (
                        <Button type="submit" size="large" disabled={!url.trim() || isBusy}>
                            Connect
                        </Button>
                    )}
                </div>
            </Field>
        </form>
    );
};

type Editable = Pick<Profile, 'name' | 'webhooks' | 'theme'>;

const Settings = () => {
    const me = useMe();
    const { run, isBusy } = useAction();
    const [changes, setChanges] = useState<Partial<Editable>>({});
    const { name, webhooks, theme }: Editable = { ...me, ...changes };
    const update = (change: Partial<Editable>) => setChanges({ ...changes, ...change });

    const isChanged =
        name !== me.name || theme !== me.theme || JSON.stringify(webhooks) !== JSON.stringify(me.webhooks);

    // Shows a theme as soon as it is picked, and goes back to the saved one when leaving without saving.
    useEffect(() => {
        applyTheme(theme);
        return () => applyTheme(me.theme);
    }, [theme, me.theme]);

    const save = async () => {
        if (await run(() => api.put('/accounts', { ...changes }), 'Settings saved.')) {
            setChanges({});
        }
    };

    return (
        <Page title="Settings">
            <h1 style={{ fontSize: 32 }}>Settings</h1>

            <section aria-labelledby="profile" className={styles.section}>
                <div>
                    <h2 id="profile">Profile</h2>
                    <p>From your UofT account. Approvers see your name.</p>
                </div>
                <div className={styles.profile}>
                    <Field id="name" label="Display name">
                        <input
                            id="name"
                            className={fieldStyles.input}
                            maxLength={NAME_LENGTH}
                            value={name}
                            onChange={(event) => update({ name: event.target.value })}
                        />
                    </Field>
                    <Field id="utorid" label="UTORid">
                        <input id="utorid" className={fieldStyles.input} readOnly value={me.utorid} />
                    </Field>
                    <Field id="email" label="Email">
                        <input id="email" className={fieldStyles.input} readOnly value={me.email} />
                    </Field>
                </div>
            </section>

            <Notifications me={me} value={webhooks} onChange={(next) => update({ webhooks: next })} />

            <section aria-labelledby="apps" className={styles.section}>
                <div>
                    <h2 id="apps">Connected apps</h2>
                    <p>Paste a webhook URL to get updates in a channel.</p>
                </div>
                <ConnectedApp me={me} app="discord" />
                <ConnectedApp me={me} app="slack" />
            </section>

            <section aria-labelledby="appearance" className={classNames(styles.section, styles.row)}>
                <div>
                    <h2 id="appearance">Appearance</h2>
                    <p>Match your device, or pick one.</p>
                </div>
                <Segmented
                    label="Theme"
                    options={THEMES}
                    value={theme}
                    onChange={(next) => update({ theme: next })}
                    className={styles.themes}
                />
            </section>

            <section aria-labelledby="account" className={classNames(styles.section, styles.row)}>
                <div>
                    <h2 id="account">Account</h2>
                    <p>Signs you out of other UofT websites in this browser too.</p>
                </div>
                <a href={SIGN_OUT}>Sign out</a>
            </section>

            {isChanged && (
                <div className={styles.save}>
                    <Button size="large" variant="ghost" onClick={() => setChanges({})}>
                        Discard
                    </Button>
                    <Button size="large" variant="primary" disabled={!name.trim() || isBusy} onClick={save}>
                        Save changes
                    </Button>
                </div>
            )}
        </Page>
    );
};

export default Settings;

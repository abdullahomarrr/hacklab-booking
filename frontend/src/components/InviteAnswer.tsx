import { api } from '../api/client';
import { Group } from '../api/types';
import useAction from '../hooks/useAction';
import { Button } from './Button';

/** The buttons to decline or join a group you are invited to. */
const InviteAnswer = ({ group, size }: { group: Group; size?: 'small' }) => {
    const { run, isBusy } = useAction();
    return (
        <>
            <Button
                size={size}
                variant={size === 'small' ? 'quiet' : undefined}
                disabled={isBusy}
                onClick={() => run(() => api.post(`/groups/${group.id}/decline`), 'Invite declined.')}
            >
                Decline
            </Button>
            <Button
                size={size}
                variant="primary"
                disabled={isBusy}
                onClick={() => run(() => api.post(`/groups/${group.id}/join`), `You joined ${group.name}.`)}
            >
                Join
            </Button>
        </>
    );
};

export default InviteAnswer;

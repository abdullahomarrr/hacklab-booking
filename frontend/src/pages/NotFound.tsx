import { ButtonLink } from '../components/Button';
import Notice from '../components/Notice';
import Page from '../components/Page';

const NotFound = () => (
    <Page title="Not found">
        <Notice mood="sad" title="This page does not exist" text="The link may be old, or have a typo in it.">
            <ButtonLink to="/">Go home</ButtonLink>
        </Notice>
    </Page>
);

export default NotFound;

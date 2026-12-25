import { request } from 'http';
import type { Plugin } from 'vite';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://127.0.0.1:3001';

/** The people `backend/dev/seed.ts` creates. The first one is signed in until you pick another. */
const PEOPLE = [
    ['leejor12', 'jordan.lee@mail.utoronto.ca', 'Jordan Lee', 'Student'],
    ['shahpri1', 'priya.shah@mail.utoronto.ca', 'Priya Shah', 'Student'],
    ['okafors3', 'sam.okafor@mail.utoronto.ca', 'Sam Okafor', 'Student, no TCard access yet'],
    ['newbie01', 'nora.new@mail.utoronto.ca', 'Nora New', 'Student, first visit'],
    ['patelam', 'amira.patel@utoronto.ca', 'Dr. Amira Patel', 'Approver'],
    ['chenmich', 'michael.chen@utoronto.ca', 'Dr. Michael Chen', 'Admin'],
    ['tcardutm', 'tcard.office@utoronto.ca', 'TCard Office', 'TCard office'],
];

const PAGE = `<!doctype html><title>Sign in as</title>
<body style="font: 16px/1.6 system-ui; max-width: 420px; margin: 80px auto">
<h1 style="font-size: 24px">Sign in as</h1>
<ul>${PEOPLE.map(([utorid, , name, role]) => `<li><a href="/dev/${utorid}">${name}</a> · ${role}</li>`).join('')}</ul>`;

/**
 * Stands in for Shibboleth and nginx while developing. It passes `/api` on to the backend with the headers of
 * whoever was picked on `/dev`. Vite only runs this in the development server, so none of it is ever deployed.
 */
const fakeSignIn = (): Plugin => ({
    name: 'fake-sign-in',
    apply: 'serve',
    configureServer: ({ middlewares }) => {
        middlewares.use('/dev', (req, res) => {
            const utorid = req.url?.slice(1);
            if (utorid) {
                res.writeHead(302, {
                    'Set-Cookie': `devuser=${utorid}; Path=/; HttpOnly; SameSite=Lax`,
                    Location: '/',
                });
            } else {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
            }
            res.end(utorid ? '' : PAGE);
        });

        middlewares.use('/api', (req, res) => {
            const picked = /devuser=(\w+)/.exec(req.headers.cookie ?? '')?.[1];
            const [utorid, email, name] = PEOPLE.find(([id]) => id === picked) ?? PEOPLE[0];
            const headers = { ...req.headers, utorid, http_mail: email, http_cn: name };
            const upstream = request(`${BACKEND_URL}${req.url}`, { method: req.method, headers }, (answer) => {
                res.writeHead(answer.statusCode ?? 502, answer.headers);
                answer.pipe(res);
            });
            upstream.on('error', () => {
                res.statusCode = 502;
                res.end(JSON.stringify({ message: 'The backend is not running.' }));
            });
            req.pipe(upstream);
        });
    },
});

export default fakeSignIn;

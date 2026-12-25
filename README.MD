<h1><img width="500" src="https://i.imgur.com/CCHOZb7.png" alt="Hacklab Booking System"></h1>

<strong>MCS Project with Prof. Liut and Aameri</strong>
<br>
<a href="https://hacklabbooking.utm.utoronto.ca">https://hacklabbooking.utm.utoronto.ca</a> &bullet; <a href="https://github.com/utmgdsc/hacklab-booking/wiki">Documentation</a></center>
<br>
<hr>

The Hacklab Booking System is a web application that allows users to book the Hacklab for a specific time and date.


### 💻 Technologies Used
* The frontend is built using [React](https://react.dev/), [Vite](https://vite.dev/) and CSS Modules.

* The backend is built using [Node.js](https://nodejs.org/en/), [Express](https://expressjs.com/) and [Prisma](https://www.prisma.io/).

* The database is [PostgreSQL](https://www.postgresql.org/).

* The application runs in [Docker](https://www.docker.com/) containers and is deployed using [Docker Compose](https://docs.docker.com/compose/).

### 🛠️ Running it on your machine

You only need Node.js 20 or newer. The backend brings its own Postgres and fills it with sample data the first time.

```sh
make init                          # installs both projects
npm run local --prefix ./backend   # in one terminal
npm run dev --prefix ./frontend    # in another
```

Then open <http://localhost:3000>. Go to <http://localhost:3000/dev> to sign in as a student, an approver, an admin or the TCard office. Emails are written to the backend's log instead of being sent.

To start over with fresh sample data, stop the backend and delete `backend/.postgres`.

| | Backend | Frontend |
| --- | --- | --- |
| Tests | `npm test` | |
| Lint | `npm run eslint` | `npm run lint` |
| Format | `npm run pretty` | `npm run pretty` |

### 🗂️ Where things are

| | |
| --- | --- |
| `backend/src/config/bookingRules.ts` | Opening hours, booking lengths and other limits. The frontend has a copy in `src/lib/bookingRules.ts`. |
| `backend/src/api` | Routes, who may call them, and what they accept |
| `backend/src/models` | What each action does |
| `backend/src/notifications` | Emails, Slack and Discord messages |
| `frontend/src/pages` | One file per page |
| `frontend/src/components` | Everything the pages share |
| `frontend/src/styles/global.css` | Colours, for the light and the dark theme |

### 🧓 Deployment
As of now, the project is hosted on a VM provided by UTM. There is an Apache instance listening on ports 80 and 443 and reverse proxies to port 3555.

Our app is self-contained and has its own nginx reverse proxy to have all requests to `/api` directed to the backend container and all other requests to the frontend container.

The front end is created with react and is served by serve. The backend is a nodejs app.

To deploy, get the latest code, and run `docker compose up -d --build`. This will start up our application on port 3555. A different port would require modifying the compose file.

## 🌃 System Architecture

![Abstracted System Architecture](https://i.imgur.com/YgUfPZs.png)

### Booking rules

- Bookings are 1 to 4 hours long, start on the hour, and are between 8 AM and 10 PM, Monday to Friday, up to 120 days ahead.
- Several people can ask for the same time. Approving one request declines the others, and tells them the nearest free time.
- Changing the time of an approved booking sends it back for review.
- An approver can take back a decision for 15 minutes.

### User Roles

#### Student

Everyone starts as a student the first time they sign in with Shibboleth. Students can book rooms, for themselves or for a group, and create groups.

#### Approver

An admin makes someone an approver, then picks the rooms they approve. Approvers get every request for those rooms, and can approve or decline them. Their own bookings of those rooms are approved right away.

#### TCard office

Keeps track of whose TCard opens which room. They hear about it when an approved booking still needs access.

#### Admin

Can do everything above for every room. Admins also add and edit rooms, change roles, and see the activity log.

### Groups

Groups let several people see and manage the same bookings. They are optional.

- **Members** can book for the group, see its bookings, and leave.
- **Managers** can also change and cancel the group's bookings, invite and remove people, make others a manager, and rename or delete the group. Bookings stay when their group is deleted.

### Design Constraints and Limitations

- The first admin has to be added in PostgreSQL directly: `UPDATE "User" SET role = 'admin' WHERE utorid = '...';`
- The backend trusts the `utorid`, `http_mail` and `http_cn` headers. Only Apache, after Shibboleth, may be able to reach it, and Apache must remove those headers from incoming requests.
- University holidays are not blocked automatically.

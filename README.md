# Roommate Finder

Roommate Finder is a full-stack web application that helps people discover compatible roommates and manage a shared household. Users can build preference-based profiles, review compatibility scores, exchange roommate requests, and coordinate tasks, events, and expenses after matching.

## Key Features

- Local, Google, and Facebook authentication with four-hour user sessions
- Profile setup with location, rent budget, lifestyle preferences, interests, and profile-picture upload
- Compatibility scoring based on age, distance between Lebanese cities, and cleanliness preferences
- Match history, profile viewing, and roommate request acceptance
- Shared dashboard, to-do list, calendar, and bill management for household members

## Tech Stack

- **Frontend:** EJS, CSS, and client-side JavaScript
- **Backend:** Node.js and Express.js
- **Database:** PostgreSQL with parameterized SQL queries
- **Authentication:** Passport.js, bcrypt, and express-session
- **File uploads:** Multer

## Prerequisites

- Node.js and npm
- PostgreSQL
- Google and Facebook OAuth credentials for social sign-in

## Installation and Setup

1. Clone the repository and enter the project directory.
2. Run `npm install` to install the dependencies.
3. Create a PostgreSQL database and restore the included SQL dump:

   ```bash
   createdb roommate_finder
   psql -d roommate_finder -f Database
   ```

   If PostgreSQL requires a username, add `-U <username>` to both commands.

4. Create a `.env` file in the project root:

   ```env
   SESSION_SECRET=replace_with_a_long_random_value
   PG_USER=postgres
   PG_HOST=localhost
   PG_DATABASE=roommate_finder
   PG_PASSWORD=your_postgresql_password
   PG_PORT=5432
   GOOGLE_CLIENT_ID=your_google_client_id
   GOOGLE_CLIENT_SECRET=your_google_client_secret
   FACEBOOK_APP_ID=your_facebook_app_id
   FACEBOOK_APP_SECRET=your_facebook_app_secret
   ```

5. Configure the OAuth callbacks:

   - Google: `http://localhost:3000/auth/google/roommates`
   - Facebook: `http://localhost:3000/auth/facebook/callback`

6. Start the application with `node index.js` and open `http://localhost:3000`.

## How Matching Works

Candidates are filtered by rent budget (within $200), availability, smoking preference, pet preference, and gender preference. Compatibility is then scored using age difference (30%), geographic distance (30%), and both users' cleanliness preferences (40%). Distance is calculated with the Haversine formula using the bundled Lebanese cities dataset.

## Project Structure

```text
.
|-- index.js                 # Server, routes, authentication, and database logic
|-- Database                 # PostgreSQL SQL dump and schema
|-- package.json             # Project metadata and dependencies
|-- public/
|   |-- data/                # Lebanese city coordinates used for matching
|   |-- images/              # Static landing-page assets
|   |-- layout.css           # Shared application styling
|   `-- main.js              # Client-side interactions
|-- views/                   # EJS pages for profiles, matches, tasks, events, and bills
`-- screenshots/             # README feature screenshots
```

## Database

The bundled PostgreSQL dump defines the `users`, `matches`, `roommates`, `todos`, `events`, and `bills` tables. Application queries use placeholders for user-provided values, and local-account passwords are hashed with bcrypt using 12 salt rounds.

## Development Notes

- The server runs on port `3000`.
- `.env` is ignored by Git and should never be committed.
- Profile pictures are stored in PostgreSQL; temporary upload files are removed after processing.
- The current `npm test` command is a placeholder, so automated tests are not yet configured.
- The default express-session memory store is suitable for local development only. Use a persistent session store and secure cookies before production deployment.

## Screenshots

### Landing Page
Introduces Roommate Finder and highlights verified profiles, smart matching, and direct communication.

![Roommate Finder landing page](screenshots/landing-page.png)

### Community Highlights
Shows the shared experiences and user feedback that help prospective roommates understand the community.

![Roommate Finder community highlights](screenshots/community-highlights.png)

### Roommate Dashboard
Provides a quick view of current roommates with shortcuts to shared bills, tasks, and upcoming events.

![Roommate dashboard](screenshots/roommate-dashboard.png)

### Shared To-Do List
Lets roommates create, assign, filter, update, complete, and delete household tasks.

![Shared roommate to-do list](screenshots/roommate-todo-list.png)

### Match History
Displays previous matches, compatibility scores, match dates, and links to roommate profiles.

![Roommate match history](screenshots/match-history.png)

### Finance Management
Tracks shared bills, payment status, due-date reminders, roommate assignments, and monthly expenses.

![Shared finance management](screenshots/finance-management.png)

### User Profile
Summarizes personal details, roommate preferences, and profile privacy with account management controls.

![Roommate user profile](screenshots/user-profile.png)

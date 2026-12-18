# Fiction Library

A MERN digital library with public book discovery, authenticated reader features, and role-based administration.

## Architecture

- `frontend/` — React + Vite single-page application. UI is organized under `src/` by components, pages, layouts, hooks, context, services, routes, and assets. Axios is the API client, with React Router for navigation.
- `backend/` — Node.js + Express REST API. `src/` is organized into configuration, controllers, middleware, Mongoose models, routes, services, and utilities.
- MongoDB stores users, books, categories, favourites, reading history, and reading progress. JWT protects reader and staff APIs, and librarians can create and view categories. The librarian also manages category updates, category deletion, and user accounts.
- Book PDFs are stored outside the public web root in `backend/private-pdfs` (or the configured `PDF_STORAGE_DIR`) and streamed only through authenticated API routes.

## Development phases

1. Project structure and application scaffold.
2. MongoDB connection and backend foundation.
3. Authentication and authorization.
4. Book and category management APIs.
5. Frontend design and navigation.
6. Library search, filters, pagination, and sorting.
7. PDF reading and progress.
8. Reader and admin dashboards.
9. Testing, debugging, and security review.
10. Optimization and deployment preparation.

## Start the frontend

```sh
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

## Start the backend

Requires Node.js and a reachable MongoDB instance. From the repository root:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Set `MONGODB_URI` in `backend/.env` to your MongoDB connection string and set `JWT_SECRET` to a unique random value of at least 32 characters. Keep `.env` private; it is ignored by Git. You can generate a secret locally with:

```sh
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

Then run:

```sh
npm run dev
```

The API listens on `http://localhost:5000` by default. Configure `PORT`, `CLIENT_ORIGIN`, `MONGODB_URI`, `JWT_SECRET`, and optionally `JWT_EXPIRES_IN` in `backend/.env`.

## Run the production build

Use Node.js 24 and a reachable MongoDB database. From the project root in PowerShell, install from the lockfiles and build the frontend:

```powershell
npm ci --prefix frontend
npm ci --prefix backend
npm run build --prefix frontend
npm run test:production --prefix backend
```

Set `SERVE_FRONTEND=true` in `backend/.env`, then start the server:

```powershell
npm start --prefix backend
```

Open `http://localhost:5000` and check `http://localhost:5000/api/health` for database readiness. Leave `VITE_API_URL` unset for this deployment, including in any frontend `.env` copied from an older version. To deploy the frontend separately, set `VITE_API_URL` before building, configure the static host to serve `index.html` for client routes, and add the frontend origin to `CLIENT_ORIGIN`.

Keep `frontend/dist` alongside `backend` when deploying. Configure HTTPS at the hosting layer and use persistent storage for MongoDB, `PDF_STORAGE_DIR`, and `BOOK_COVER_STORAGE_DIR`. Sign in as the configured librarian and create a category before uploading your first book.

## Authentication API

Configure `LIBRARIAN_ID` and `LIBRARIAN_PASSWORD` in the existing
`backend/.env` and restart the backend. Use a strong, unique password.
Keep both settings out of frontend configuration. To start locally, run
`npm install` and `npm run dev` in both `backend` and `frontend`, with
MongoDB running and `MONGODB_URI` and `JWT_SECRET` configured in the backend.

- User Login at `/login` calls `POST /api/auth/login` with `email` and
  `password`, then opens `/dashboard`.
- Librarian Login at `/librarian/login` calls `POST /api/auth/librarian/login`
  with `id` and `password`, then opens `/admin`. Updating the configured
  credentials invalidates existing librarian sessions.
- Registration creates user accounts. Librarian access comes from the backend
  environment. Existing database staff roles do not grant staff login.

- `POST /api/auth/register` — JSON body: `{ "fullName", "email", "password", "confirmPassword" }`. Creates a regular user and returns a JWT.
- `GET /api/auth/me` — requires `Authorization: Bearer <token>` and returns the authenticated profile.
- `GET /api/health` — reports API and MongoDB readiness.

## Book API

Book writes require a valid librarian JWT. Book reads are public.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/books` | Librarian | Create a book |
| `GET` | `/api/books` | Public | Search and browse books |
| `GET` | `/api/books/:id` | Public | Get book details |
| `PUT` | `/api/books/:id` | Librarian | Update book fields, including publication status |
| `DELETE` | `/api/books/:id` | Librarian | Delete a book |

`GET /api/books` accepts `search` (title, author, or ISBN), `category` (category ID), `page` (default `1`), `limit` (default `12`, maximum `100`), and `sort` (`newest` or `oldest`). Responses include `books` and pagination totals. ISBN-10 and ISBN-13 checksums are validated, and ISBNs are unique.

Book creation requires `title`, `author`, `description`, `category`, and either an integer `publicationYear` (1000–9999) or an exact `publicationDate`. A unique `bookNumber` is generated when omitted. Other optional fields include `isbn`, `coverImage` (HTTPS URL), `isPublished`, `distributionAuthorized`, `language`, `publisher`, and `totalPages`. The frontend starts new entries as drafts until uploads finish. Unpublished books are omitted from public search, details, and user library responses. Public responses keep PDF and cover storage metadata private.

## Category API

Category writes require a valid librarian JWT. Category reads are public.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/categories` | Librarian | Create a category |
| `GET` | `/api/categories` | Public | List categories |
| `GET` | `/api/categories/:id` | Public | Get category details |
| `PUT` | `/api/categories/:id` | Admin | Update a category |
| `DELETE` | `/api/categories/:id` | Admin | Delete an unassigned category |

Category JSON accepts `name` and optional `description`. Names are unique without regard to letter case. Deleting a category assigned to any book returns `409 Conflict`.

Protected requests use `Authorization: Bearer <token>`. Invalid IDs and input return `400`, missing resources return `404`, duplicate unique values and assigned category deletion return `409`, and insufficient roles return `403`.

## Frontend pages and connected features

Both roles use the same published catalog in **Browse Books**. The sidebar shows **Add Book** and **Manage Books** for librarians and administrators. Manage Books reuses the catalog cards and shows drafts plus publishing, editing, and deletion controls. The catalog refetches on window focus and every 30 seconds while visible.

Use **Publish Book** to upload the selected files and open Browse Books when publication succeeds. The form requires an e-book PDF and a distribution confirmation to publish a new book. **Save draft** is available for unfinished records. The API requires `distributionAuthorized: true` on the book record before accepting cover or PDF uploads. Existing editions stay available, and replacing their files requires the same confirmation.

The `frontend/` application is branded Leaf & Letter and uses React Router, Tailwind CSS, Axios, and reusable responsive components. The home and library pages load real books/categories from the API. The library supports API search, category filtering, sorting, and pagination. Book details display the catalog fields returned by the backend. Login, registration, logout, protected routes, and role-aware dashboards use the existing JWT endpoints.

The librarian can create and update categories and delete unused categories. Profile and sign-out controls are in the account menu. In development, Vite proxies `/api` to `http://127.0.0.1:5000`. Leave `VITE_API_URL` unset for that setup. Set `API_PROXY_TARGET` in `frontend/.env` if the backend runs on a different port.

Favourites, reading history, reading progress, profile details, and dashboard statistics are stored per account in MongoDB. The authenticated PDF reader records opened books and saves page progress through `PUT /api/reading-progress`. Enter a page number and press Enter to jump to it. The reader sends pending progress when you navigate to another page in the app.

The main routes are `/books` for public browsing, `/dashboard` for the shared signed-in catalog, and `/admin/books` for librarian management.

## User library and profile APIs

All endpoints in this section require `Authorization: Bearer <token>` and scope records to the authenticated user.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/favourites` | Add `{ "bookId" }` to the current user's favourites; duplicate entries return `409`. |
| `GET` | `/api/favourites` | List favourites with public book details. |
| `DELETE` | `/api/favourites` | Remove `{ "bookId" }` from favourites. |
| `POST` | `/api/reading-history` | Track opening `{ "bookId" }`; updates the existing entry's last-read date. |
| `GET` | `/api/reading-history` | List recently opened books and saved progress. |
| `DELETE` | `/api/reading-history` | Clear all history, or provide `{ "bookId" }` to remove one entry. |
| `GET` | `/api/reading-progress` | List saved progress; optional `?bookId=<id>` filters to one book. |
| `GET` | `/api/reading-progress/:bookId` | Get progress for a book. |
| `PUT` | `/api/reading-progress` | Save `{ "bookId", "lastPage", "totalPages" }`; percentage is calculated by the API and history is refreshed. |
| `GET` | `/api/users/profile` | Get the current user's safe profile. |
| `PUT` | `/api/users/profile` | Update `{ "fullName" }`, `{ "email" }`, or both. |
| `PUT` | `/api/users/change-password` | Change password with `{ "currentPassword", "newPassword", "confirmPassword" }`. |
| `GET` | `/api/users/dashboard-stats` | Get favourite/read/currently-reading totals, recent reads, and seven-day activity. |

Passwords and private file URLs are never included in these responses. Reading progress is calculated from the last page and total pages supplied by the client reader.

## PDF upload, reader, and download

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/books/:id/pdf` | Librarian JWT, multipart | Upload or replace the `pdf` field; optional `downloadAllowed` field is `true` or `false`. |
| `PUT` | `/api/books/:id/pdf` | Librarian JWT, JSON | Update `{ "downloadAllowed": true }` for a stored PDF. |
| `DELETE` | `/api/books/:id/pdf` | Librarian JWT | Remove the stored PDF and its metadata. |
| `GET` | `/api/books/:id/pdf` | Any authenticated user | Stream the PDF inline; supports byte ranges for PDF.js. |
| `GET` | `/api/books/:id/pdf?download=true` | Authenticated, only when permitted | Stream as an attachment; otherwise returns `403`. |

Uploads must have a `.pdf` filename, `application/pdf` MIME type, and a `%PDF-` file signature. The default size limit is 50 MB; set `PDF_MAX_SIZE_MB` (maximum 100) and optionally `PDF_STORAGE_DIR` in `backend/.env`. Files go to `backend/private-pdfs` by default; that directory is excluded from Git and is not mounted as static content. For deployment, put it on a private persistent volume that is writable by the API process and included in backups. Set `VITE_PDF_MAX_SIZE_MB` for the matching frontend hint.

The signed-in reader at `/books/:id/read` supports page navigation, zoom, fit-to-width, full-screen, keyboard controls (←/→, +/−, F), progress restore/resume, and debounced progress saves. Admins can enable or revoke downloads in the Add/Edit Book form. Public book responses never include the storage key or filesystem path.

## Admin studio APIs

`/api/admin/overview`, `/analytics`, `/activities`, `/books`, and read-only user list/detail endpoints require a librarian session. The librarian can also activate and deactivate user accounts. User responses only include safe profile fields; passwords are never selected or serialized.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/overview` | Live counts for users, books, categories, stored PDFs, downloadable PDFs, favourites, reading-history records, recent books, and admin activity. |
| `GET` | `/api/admin/analytics?months=12` | Monthly registrations, book additions and reading activity; popular books, most-read books, and category distribution. `months` accepts 1–24. |
| `GET` | `/api/admin/activities?limit=20` | Recent admin audit log entries; `limit` accepts 1–100. |
| `GET` | `/api/admin/categories` | Categories with MongoDB-calculated book counts. |
| `GET` | `/api/admin/users` | Librarian. Search and paginate users; accepts `search`, `role=admin|librarian|user`, `status=active|inactive`, `page`, and `limit` (maximum 100). |
| `GET` | `/api/admin/users/:id` | Librarian. Safe account details and favourite, history, and progress totals. |
| `PATCH` | `/api/admin/users/:id/status` | Legacy-admin-only. Activate/deactivate with `{ "isActive": true|false }`. The caller cannot disable their own account; role changes are not accepted. |
| `GET` | `/api/admin/books` | Search and paginate all books, including unpublished books; accepts the same filters as `GET /api/books`. |
| `GET` | `/api/admin/books/:id` | Get an admin book record, including unpublished titles, without storage metadata. |
| `GET` | `/api/admin/books/:id/cover` | Authenticated admin cover preview, including unpublished titles. |
| `POST` | `/api/admin/books/:id/cover` | Upload/replace multipart `cover` (JPEG, PNG, or WebP, maximum 5 MB). |
| `DELETE` | `/api/admin/books/:id/cover` | Remove the stored cover image. |

The librarian can publish or unpublish a book through `PUT /api/books/:id` with `{ "isPublished": true|false }`. Book create/update/delete routes require a valid librarian JWT. Public images use `GET /api/books/:id/cover`, which returns `404` for unpublished books. Uploaded covers are stored outside the public web root in `backend/private-book-covers` (or `BOOK_COVER_STORAGE_DIR`), checked by MIME type, extension, and file signature, and served with an image content type and `nosniff` header.

Account status is checked at login and on every authenticated request, so deactivated accounts lose access immediately. Admin activity records cover book create/update/delete, PDF upload/delete, category create/delete, and account activation/deactivation. Monthly reading trends are based on each user's current `ReadingHistory.lastReadAt` records; the current history model does not retain a separate event for every repeat opening.

Run database-backed admin checks with `cd backend; npm run test:phase8`. The script creates temporary test records and removes them when it finishes.

## PDF upload, reader, and download

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/books/:id/pdf` | Librarian JWT, multipart | Upload or replace the `pdf` field; optional `downloadAllowed` field is `true` or `false`. |
| `DELETE` | `/api/books/:id/pdf` | Librarian JWT | Remove the stored PDF and its metadata. |
| `GET` | `/api/books/:id/pdf` | Any authenticated user | Stream the PDF inline; supports byte ranges for PDF.js. |
| `GET` | `/api/books/:id/pdf?download=true` | Authenticated, only when permitted | Stream as an attachment; otherwise returns `403`. |

Uploads must have a `.pdf` filename, `application/pdf` MIME type, and a `%PDF-` file signature. The default size limit is 50 MB; set `PDF_MAX_SIZE_MB` (maximum 100) and optionally `PDF_STORAGE_DIR` in `backend/.env`. The default storage directory is ignored by Git and is not mounted as static content. Keep it on a private persistent volume for deployments; the directory must be backed up and writable by the API process. The frontend upload size hint uses `VITE_PDF_MAX_SIZE_MB`.

The reader supports page navigation, zoom, fit-to-width, full-screen, keyboard controls (←/→, +/−, F), restore/resume, and debounced progress saving. Reading requires sign-in. An admin can enable or revoke downloads in the Add/Edit Book form; public book responses never include the storage key or filesystem path.



## Security, testing, and quality assurance (Phase 9)

- Express uses Helmet, a one megabyte JSON body limit, an explicit `CLIENT_ORIGIN` origin allowlist, and bearer-token authentication. CORS is configured without credentialed cookies because the current client sends JWT bearer headers.
- API requests are limited to 300 per IP per 15 minutes; authentication endpoints and PDF uploads have stricter, separate per-IP limits. PDF uploads also enforce a configurable size cap (default 50 MB, maximum 100 MB), MIME/extension checks, and a PDF signature check. Uploads use randomly named files in the private PDF directory rather than buffering complete files in memory. The directory is not served as static content; streaming checks authentication and download permission and supports byte ranges.
- Password hashes are excluded from regular model selection and safe API responses. Registration cannot choose a role. Authorization checks current database role and account status. Private library queries scope records to the authenticated user.
- Keep `backend/.env` and `frontend/.env` out of version control. Never put secrets in `VITE_*` variables; Vite values are public in the browser bundle. Set a unique `JWT_SECRET` (32+ characters), a restricted MongoDB database user, and exact comma-separated frontend origins in `CLIENT_ORIGIN` for deployment. Rotate any credential that has been pasted into chat, logs, or source control.

Environment variables:

| Variable | Location | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | backend | MongoDB connection string |
| `JWT_SECRET` | backend | Signing key; at least 32 characters |
| `JWT_EXPIRES_IN` | backend | Token lifetime (default `1d`) |
| `PORT` | backend | API listen port (default `5000`) |
| `CLIENT_ORIGIN` | backend | Exact comma-separated browser origins (default `http://localhost:5173`) |
| `PDF_MAX_SIZE_MB` | backend | Upload limit, 1–100 MB (default `50`) |
| `PDF_STORAGE_DIR` | backend | Optional private persistent PDF storage directory |
| `BOOK_COVER_STORAGE_DIR` | backend | Optional private persistent cover-image directory |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | backend | MongoDB server selection timeout |
| `SERVE_FRONTEND` | backend | Serve the built React application when set to `true` |
| `VITE_API_URL` | frontend | Optional override for separate API hosting. Defaults to same-origin `/api` |
| `API_PROXY_TARGET` | frontend | Vite development proxy target. Defaults to `http://127.0.0.1:5000` |
| `VITE_PDF_MAX_SIZE_MB` | frontend | Upload form size hint; backend remains authoritative |

Run backend syntax checks and database-backed smoke suites from `backend/`:

```sh
npm run check:syntax
npm run test:phase6
npm run test:phase7
npm run test:phase8
npm run test:phase9
npm run test:book-workflow
```

For an existing database, run `npm run migrate:book-identifiers` once after deploying the updated model. It assigns stable `LL-…` numbers to legacy books that lack one and converts the ISBN unique index to sparse uniqueness so ISBN can be omitted on new records.

Run dependency audits and the frontend production build from their respective directories:

```sh
npm audit --audit-level=high
npm run build
```

The database-backed scripts create uniquely named temporary users/books/categories and clean them up. The book workflow suite exercises librarian login, book and cover creation, publication visibility, PDF upload, PDF.js document parsing, authenticated byte-range streaming, permissions, and deletion with temporary test fixtures. Phase 9 verifies auth token validity/expiry, inactive users, staff access controls, duplicate registration and role escalation, file validation, CORS, Helmet headers, private storage routing, invalid IDs, and sanitized 404 responses. Browser-based React rendering, responsive, and console checks require browser automation; the repository currently has no browser test runner. JWTs are stored in browser `localStorage`, so a future HttpOnly-cookie/session migration would reduce token exposure if an XSS vulnerability is introduced. The MongoDB URI credentials supplied in the conversation should be rotated before deployment.








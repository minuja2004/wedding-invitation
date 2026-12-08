# Cinematic wedding invitation

A mobile-first React invitation with a two-scene opening, formal invitation, Sri Lanka–time countdown, wedding schedule, directions, calendar download, sharing, and RSVP. The Express API stores guest responses in MongoDB. Its optional dashboard is available only with a server-side admin token.

## Run locally

Use Node.js 22.12 or later. On Windows PowerShell, use `npm.cmd` if script execution is restricted.

```powershell
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

Open `http://localhost:5173/`. With the default configuration the site shows demo mode and disables RSVP submission.

To test the API, set `VITE_RSVP_API_URL=http://localhost:3001` in `.env` and restart Vite. Open a second terminal and run `npm.cmd run api`. Add a MongoDB connection string to `MONGODB_URI` to enable genuine saves. Without a database in development, the API reports demo mode. `http://localhost:3001/health` reports storage readiness.

## Edit the invitation

- Edit `shared/wedding.json` to set the full names, parent wording, date, times, venue, RSVP cutoff, or guest limit. The invitation currently uses the placeholder names specified in the build brief. The optional short-name fields control decorative copy, while full names appear on the formal card and in the calendar download.
- The countdown and calendar begin at 10:12 AM Sri Lanka time on 18 February 2027, equivalent to 04:42 UTC. RSVP closes at midnight at the end of 1 February in Sri Lanka, equivalent to 18:30 UTC on 1 February. Leave `calendarEnd` empty until an end time is confirmed.
- Keep `calendarUid` stable as you edit the invitation. Calendar clients use it to identify the same event.
- `public/media/` contains the optimized versions of both supplied clips, stills, and a social card. The opening waits for guest interaction before requesting video. Intro audio starts muted and can be enabled in the player. For optional music after the intro, place a properly licensed file under `public/media/` and set `VITE_MUSIC_PATH` to its root-relative path.
- Change the favicon at `public/favicon.svg`. Set `VITE_SITE_URL` to the final frontend origin for the canonical link, social card URL, and shared invitation link. To change the social card artwork, replace `public/media/social.jpg` with a 1200 × 630 image or set a different path in the wedding configuration.
- For reduced motion, the intro shows both still frames with manual navigation and stops decorative animations.

## MongoDB Atlas

1. Create an Atlas project and database deployment. Under **Database & Network Access**, create a database user with read/write access scoped to the `wedding` database, or to the database named by `MONGODB_DB`.
2. Add the Render service's outbound IP ranges to the Atlas IP access list. For local testing, allow your own outbound IP while needed.
3. Choose **Connect → Drivers** and copy the Node.js `mongodb+srv://` connection string. Fill in the database user's credentials, using percent encoding for reserved characters in the username or password. Put the URI in Render's `MONGODB_URI` environment variable or in local `.env`. [MongoDB Atlas driver setup](https://www.mongodb.com/docs/atlas/driver-connection/)
4. The API creates the `rsvps` collection indexes at startup. It saves the response status, guest count and timestamps. Clients can retry the same submission without creating another record.

## Deploy to Render and Vercel

1. Push the source to a repository accessible to both hosts. Include `package-lock.json` and the files under `public/media/`.
2. Import the repository into Vercel as a Vite project so you have its frontend origin. Keep the root directory at the repository root. Use `npm ci`, `npm run build`, and output directory `dist`. [Vercel Vite setup](https://vercel.com/docs/frameworks/frontend/vite)
3. On Render, add a Web Service from the same repository. Use Node, build command `npm ci --omit=dev`, start command `npm run api`, and health check path `/health`. The included `render.yaml` can also provision the service. Set `NODE_ENV=production`, `TRUST_PROXY_HOPS=1` for the Render proxy, `MONGODB_URI`, and `FRONTEND_ORIGINS` to the exact HTTPS Vercel origin. Multiple verified origins can be comma separated. Set `MONGODB_DB` if you chose a custom database name. [Render web services](https://render.com/docs/web-services)
4. In Vercel project settings set `VITE_RSVP_API_URL` to the Render HTTPS origin and `VITE_SITE_URL` to the canonical Vercel or custom HTTPS origin. Redeploy Vercel after saving the variables. Keep database credentials and admin tokens in the Render environment. [Vercel environment variables](https://vercel.com/docs/environment-variables/framework-environment-variables)
5. Confirm that Render's `/health` returns `{"ready":true,"storage":"connected"}`. Before sharing the invitation, open the Vercel URL, verify the social card and RSVP availability, and use a staging database for test submissions.

## Optional private dashboard

Generate an admin token in your terminal and save it as `ADMIN_TOKEN` on Render.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

On your HTTPS API origin, open `/admin` and sign in with username `admin` and the token as the password. The dashboard lists accepted and declined responses, total attending guests, and paginated guest replies. Its JSON endpoint is `GET /api/admin/rsvps` with a Bearer token. Without `ADMIN_TOKEN`, both routes are disabled.

## Verification

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

The HTTP tests cover validation, demo mode, RSVP cutoff, response privacy, and retry behavior. To include the real MongoDB persistence test, set `MONGODB_TEST_URI` to a disposable MongoDB server with permission to create and drop a test database. The test uses a randomly named database and removes it on completion.

With Chrome installed and the default demo site running at `http://localhost:5173/`, run `npm.cmd run test:browser` to exercise the mobile and desktop invitation, calendar, navigation, and motion controls. Screenshots are saved in `.qa/`.


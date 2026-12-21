# Afterglow Cinema frontend

Requires Node.js 22.18 or newer. Install and start the Vite app from this directory.

```sh
npm ci
npm run dev
```

The development server sends `/api` requests to the NestJS server on port 3100. For another API origin, copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL`. For production, host the API under the configured base and serve `index.html` for frontend routes such as `/movies/1` and `/staff/check-in`.

Populate a development database and start the backend as documented in the [API guide](../docs/API.md). Use the seeded customer or employee accounts listed there. The app shows a retry action if the catalogue request fails.

- `/movies` and `/cinemas` open the customer catalogue.
- `/staff/login` opens employee sign-in. Check-in supports typed codes, keyboard scanners, and camera access on HTTPS or localhost.
- `/kiosk` opens public ticket pickup. After pickup, print or reopen the print dialog from the preview. Use the counter for replacement tickets.

Run `npm test` for API client and formatting checks, and `npm run build` for type checking and a production build. Run `npm run preview` to serve the build locally.

The auditorium hero is original generated artwork. Movie cards use `posterUrl` from the existing API and show title placeholders when a poster is unavailable.

## Optional demo catalogue with real posters

On a disposable development database, set `SEED_CATALOG=real` for the existing backend seed command. The seed replaces sample data. It never needs to run against a database you want to keep.

```powershell
$env:SEED_CATALOG = 'real'
npm run prisma:seed
Remove-Item Env:SEED_CATALOG
```

Run those commands from `backend/`. The option populates the existing catalogue with six Blender Studio short films and their original posters. The dates represent their screening run in the demo. See the [poster credits](public/posters/credits.html) for source and license details.

To add the 30-film popular programme to an existing demo database, run `npm run prisma:seed:popular-catalog` from `backend/`. It adds demo screenings to free slots in the existing cinema rooms and retains their bookings. Rerunning the command after the programme ends adds fresh screenings. The dates shown in the app are local screening dates. The English poster images are served by TMDB.

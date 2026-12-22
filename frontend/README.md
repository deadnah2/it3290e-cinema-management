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
- `/admin` opens chain management. Admins can edit the catalogue, cinemas, employees, rooms, seats and showtimes.
- `/manager` opens the assigned cinema. Managers can schedule screenings, update rooms and seats, manage staff and open the front desk.
- `/admin/reports` and `/manager/reports` show sales and attendance by screening date in Vietnam time. Only admins can select a cinema or view top customers.
- `/kiosk` opens public ticket pickup. After pickup, print or reopen the print dialog from the preview. Use the counter for replacement tickets.

The management pages use employee sign-in at `/staff/login` and the endpoints in the [frontend API mapping](../docs/FRONTEND_API_MAPPING.md).

Run `npm test` for the API client, formatting, scheduling and reporting checks, and `npm run build` for type checking and a production build. Run `npm run preview` to serve the build locally.

The auditorium hero is original generated artwork. Movie cards use `posterUrl` from the existing API and show title placeholders when a poster is unavailable.

## Demo data

Run `npm run prisma:seed` from `backend/` to create the demo accounts, bookings, and 30-film popular programme with real posters. The standard seed replaces the database's demo data, so use it on a disposable development database.

For a catalogue of 36 real films, set `SEED_CATALOG=real` before running the standard seed. This selects the six Blender Studio films with local posters in `frontend/public/posters/`. The default seed uses six fictional films without posters alongside the 30 popular titles.

```powershell
$env:SEED_CATALOG = 'real'
npm run prisma:seed
Remove-Item Env:SEED_CATALOG
```

To add or refresh the popular programme in an existing demo database while keeping its bookings, run `npm run prisma:seed:popular-catalog` from `backend/`. The dates shown in the app are local screening dates. See the [poster credits](public/posters/credits.html) for the sources.

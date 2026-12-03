# Deploying the MVP: Netlify + Render + Supabase

A test link for the team, with no login. Three free services, each with one job:

```
Browser ──► Netlify  (the built React app, design/)
              │  /api/*  is proxied, /api removed
              ▼
            Render   (FastAPI, the Dockerfile in the repo root)
              │  DATABASE_URL
              ▼
            Supabase (PostgreSQL, a copy of your local metamenu_baby)
```

Files this uses (all in the repo): `Dockerfile` and `.dockerignore` (the API image), `design/netlify.toml`
(build, the `/api` proxy, browser-side routing, `noindex`).

**No login means anyone with the link can read the data and change the action plan and proposals.** Share the link
only with the people testing, and keep a backup (step 7) so you can put the data back afterwards.

---

## 0. Before you start

- [ ] Accounts: [Supabase](https://supabase.com), [Render](https://render.com), [Netlify](https://netlify.com).
      Sign in to Render and Netlify **with GitHub**, using an account that can see `asitcoderapper/metamenu-taxanomy`
      (or ask the repo owner to install the Render and Netlify GitHub apps on it).
- [ ] Your local database is loaded and up to date (`.env` → `metamenu_baby`):
      ```bash
      uv run alembic current        # 0008 (head)
      ```
- [ ] `pg_dump --version` says 18 (Homebrew Postgres 18, the same as the local server).
- [ ] The branch you will deploy has `Dockerfile`, `.dockerignore` and `design/netlify.toml`, and is pushed to GitHub.
      Both Render and Netlify deploy a branch and redeploy on every push to it (`main` once merged).

Pick **one region** for Supabase and Render (e.g. US East / N. Virginia, or Oregon on both). Every screen makes
several database queries, so the API and the database should sit next to each other.

---

## 1. Supabase: create the database

1. **New project.** Name `metamenu`, choose a **strong database password and save it** (you can't read it back later),
   region as above. Wait until the project is ready (~2 min).
2. **Turn off the Data API.** Supabase also serves every table over a REST API, readable with the project's
   public anon key. We only use it as plain Postgres, so: *Project Settings → Data API* → turn off **Enable Data API**
   (if your dashboard shows it elsewhere: *Integrations → Data API*). Leave it off.
3. **Copy the connection string.** Click **Connect** (top of the dashboard) → **Session pooler** (port **5432**). It looks like:
   ```
   postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```
   - Use **Session pooler**, not *Direct connection* (IPv6 only on the free plan; Render can't reach it) and not
     *Transaction pooler* on 6543 (it breaks psycopg's prepared statements).
   - Put your password in place of `[YOUR-PASSWORD]`. If it has characters like `@ : / # ? %`, encode it first:
     ```bash
     python3 -c "import urllib.parse,getpass; print(urllib.parse.quote(getpass.getpass(), safe=''))"
     ```
   - Add `?sslmode=require` at the end.

   Keep this full string handy; below it is `SUPABASE_URL`. Never commit it.
   ```bash
   export SUPABASE_URL='postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require'
   ```

## 2. Copy your local data into Supabase

The data files are git-ignored, so the hosted database is a copy of your local one (schema, data, triggers, views
and the Alembic revision all come along). Run in the repo root on your Mac:

```bash
pg_dump -Fc --no-owner --no-acl -d "$(grep ^DATABASE_URL .env | cut -d= -f2-)" -f metamenu_baby.dump
```
```bash
pg_restore --no-owner --no-acl -d "$SUPABASE_URL" metamenu_baby.dump
```

- The first restore goes into an empty database, so no `--clean`. It takes a few minutes (~100 MB).
- A few lines about `transaction_timeout`, `COMMENT ON EXTENSION` or `plpgsql` are harmless. Anything about a
  table, view, trigger or function is not: read it before going on.
- `*.dump` files are client data: keep them out of git and delete old ones.

**Check** that the copy is complete (numbers as of 2026-12-03, from the local database):
```bash
psql "$SUPABASE_URL" -Atc "select (select version_num from alembic_version), (select count(*) from pages), (select count(*) from subcategories), (select count(*) from plan_items), (select count(*) from site_stats)"
```
Expected: `0008|30870|383|<your plan items>|25`. Run the same query against your local URL if the numbers have moved.

## 3. Render: run the API

1. **New → Web Service → Git provider** → pick `metamenu-taxanomy`.
2. Settings:
   | Field | Value |
   |---|---|
   | Name | `metamenu-api` (becomes `https://metamenu-api.onrender.com`; if taken, Render adds a suffix) |
   | Language | **Docker** (it finds the `Dockerfile` in the repo root) |
   | Branch | the branch from step 0 |
   | Region | same as Supabase |
   | Root directory | empty (repo root) |
   | Instance type | **Free** to start (see "Cold starts" below), Starter ($7/mo) for no sleep |
3. **Environment variables:**
   | Key | Value |
   |---|---|
   | `DATABASE_URL` | the full `SUPABASE_URL` from step 1 |
   | `TAXONOMY_DOMAIN` | `target.com` (already the image's default) |
   | `TAXONOMY_ROOT` | `Baby Products` (already the image's default) |

   Don't add the DataForSEO login: the API doesn't use it.
4. **Advanced → Health Check Path:** `/health`.
5. **Create Web Service.** The first build takes a few minutes. In **Logs** you should see
   `Application startup complete`.
6. **Check** (replace with your service's URL):
   ```bash
   curl https://metamenu-api.onrender.com/health
   ```
   ```bash
   curl https://metamenu-api.onrender.com/projects
   ```
   Expect `{"status":"ok"}` and the project "Target – Baby Products" vs walmart.com. A 500 on `/health` means the
   API can't reach the database: check `DATABASE_URL` (step 1.3).

## 4. Netlify: point the proxy at the API, then deploy the frontend

1. In `design/netlify.toml`, replace `https://REPLACE-WITH-YOUR-API.onrender.com` with your Render URL from step 3
   (keep `/:splat` at the end). Commit and push.
2. Netlify: **Add new project → Import an existing project → GitHub** → pick `metamenu-taxanomy`.
3. Settings:
   | Field | Value |
   |---|---|
   | Branch to deploy | the branch from step 0 |
   | **Base directory** | `design` |
   | Build command | leave as filled in from `netlify.toml`: `pnpm --filter web build` |
   | Publish directory | `design/apps/web/dist` (from `netlify.toml`) |

   Netlify installs with the pnpm version pinned in `design/package.json` (`packageManager`) and Node 22
   (`netlify.toml`). The build also checks the bundle budgets; it fails if a bundle grows past them.
4. **Deploy.** When it is done, rename the site so the link reads well:
   *Project configuration → General → Change project name* → e.g. `metamenu-mvp` → `https://metamenu-mvp.netlify.app`.

## 5. Check it end to end

Wake the API first (`/api/health` below) if it has been idle, then:

- [ ] `https://<site>.netlify.app/api/health` → `{"status":"ok"}` (proves the proxy works)
- [ ] The home page loads; **All categories** shows the 29 Baby categories with traffic and priorities
- [ ] A **Category** page: the sidebar tree, the table, the "Proposed subcategories" card
- [ ] A **Subcategory** page: the five tiles, the page-level rows, the "Page audit and schema" tab
- [ ] **Overview**: Target's 24-month chart and 8 tiles; **Competitors**: Target's site traffic (Walmart "–" is expected)
- [ ] **Action plan**: "+ Add" a row, change status and owner, remove it with Undo; reload and see it persisted
- [ ] Proposals: Add to plan, Dismiss, Restore
- [ ] Paste a deep link (e.g. `/categories/<id>`) into a new tab: it loads, no Netlify 404
- [ ] Open it on a phone, too
- [ ] Browser dev tools → Network: no red requests; Console: no errors

## 6. Hand it over

Send the link with three notes:
1. **First load after a quiet spell can take up to a minute** (free hosting wakes up); refresh if it errors once.
2. **Some screens show labelled sample data** (Page audit, Competitors' collection page performance, parts of the
   Subcategory audit tab). Those aren't bugs. Walmart has no site history yet, so its Overview/Competitors numbers show "–".
3. **Changes are shared**: plan items and proposal decisions are saved for everyone using the link.

## 7. Backups, resets and updates

**Backup before testing starts** (and whenever the plan items matter):
```bash
pg_dump -Fc --no-owner --no-acl -d "$SUPABASE_URL" -f supabase_backup_$(date +%Y%m%d).dump
```

**Put the data back** (to undo test edits, or after reloading data locally): restore a dump over the existing tables.
This replaces everything, plan items included.
```bash
pg_restore --clean --if-exists --no-owner --no-acl -d "$SUPABASE_URL" metamenu_baby.dump
```

**Code changes:** push to the deployed branch. Render rebuilds the API and Netlify the frontend on their own.

**Schema changes (a new Alembic revision):** upgrade Supabase from your Mac *before* (or right as) the new code deploys:
```bash
DATABASE_URL="$SUPABASE_URL" uv run alembic upgrade head
```
(`DATABASE_URL` in the environment wins over `.env`.)

**New data from the loaders:** load locally as usual (`scripts/load_baby.sh`, `run_rules`), check it, then dump and
restore as above.

---

## Limits of the free plans

| Service | What to know |
|---|---|
| Render Free | Sleeps after 15 minutes without requests; waking takes ~30–60 s. Netlify gives up on a proxied request after about 30 s, so the very first request can fail once: open `/api/health`, wait, refresh. Starter ($7/mo) never sleeps |
| Supabase Free | 500 MB database (we use ~100 MB). **Pauses after 7 days without activity**: *Restore project* in the dashboard brings it back in a few minutes |
| Netlify Free | Plenty for a test link; every push to the branch is a build |

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Netlify build: pnpm / Corepack error | pnpm version fetch failed | Read the log line; a signature error goes away with the build environment variable `COREPACK_INTEGRITY_KEYS=0` |
| Netlify build: "bundle over budget" | `scripts/check-bundle.mjs` | Same failure as `pnpm build` locally; fix there |
| Screens show errors, `/api/health` is a Netlify 404 | Proxy URL not replaced, or base directory isn't `design` | Step 4.1 and 4.3; redeploy |
| `/api/...` returns 502/504 | API asleep or crashed | Open the Render URL's `/health`; read Render's Logs |
| Render log: `Network is unreachable` / IPv6 address | Direct connection string | Use the **Session pooler** string (step 1.3) |
| Render log: `prepared statement ... already exists` | Transaction pooler (6543) | Use the Session pooler on **5432** |
| Render log: `password authentication failed` | Password not encoded, or wrong | Encode it (step 1.3); reset it under Database settings if lost |
| Render log: `relation "projects" does not exist` | Restore didn't run or went to another database | Step 2, and run its check query |
| Supabase "project paused" | 7 days idle | *Restore project* in the dashboard |
| A deep link shows Netlify's 404 | The `/*` redirect isn't applied | `netlify.toml` must be in `design/` and the base directory `design` |

Run the API image locally (same as Render), e.g. against your local database:
```bash
docker build -t metamenu-api . && docker run --rm -p 8000:8000 -e DATABASE_URL="postgresql://metamenu:<password>@host.docker.internal:5432/metamenu_baby" metamenu-api
```

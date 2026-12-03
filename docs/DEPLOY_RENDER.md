# Deploying the MVP on Render alone

Everything on Render's free plan, set up from one file ([`render.yaml`](../render.yaml)):

```
Browser ──► metamenu      one web service (Dockerfile.render → app/serve.py)
              │  /        the built React app (design/)
              │  /api/*   the FastAPI app, /api removed (as the Vite dev proxy does)
              ▼  DATABASE_URL (internal URL, same region)
            metamenu-db   PostgreSQL 18, a copy of your local metamenu_baby
```

One service serves both the app and the API, so there is no proxy and no CORS to set up. No login: **anyone with the
link can read the data and change the action plan and proposals.** Share it only with the people testing.

Checked locally on 2026-12-03 with the free plan's limits (`docker run --cpus 0.1 --memory 512m`): the app starts in
~16 s, every screen's API call answers in under 1 s against a full-speed database, and it uses ~70 MB of memory.

The other setup (Netlify + Render + Supabase) is in [`DEPLOY.md`](DEPLOY.md); you don't need it for this one.

---

## 0. Before you start

- [ ] **Render account**, signed in **with GitHub**. Render needs to see `asitcoderapper/metamenu-taxanomy`: if you
      aren't the owner, the owner (or an admin) installs the Render GitHub app on that repo, or gives you admin.
- [ ] **The code is on GitHub**: `render.yaml`, `Dockerfile.render`, `.dockerignore` and `app/serve.py` are
      committed and pushed to the branch you will deploy (`main` once merged). Render redeploys on every push to it.
- [ ] **Your local database is loaded and current** (`.env` → `metamenu_baby`):
      ```bash
      uv run alembic current
      ```
      It says `0008 (head)`. `pg_dump --version` says 18.
- [ ] **Region.** `render.yaml` uses `singapore` (closest to the team in India). If the people watching are in the US,
      change both `region:` lines to `oregon` or `virginia` **before** step 1: it can't be changed afterwards.
- [ ] **One free database per workspace.** If your Render workspace already has a free PostgreSQL, delete it or use
      another workspace, or step 1 fails.

## 1. Create everything from the Blueprint

1. Render dashboard → **New** → **Blueprint**.
2. Pick the repo `metamenu-taxanomy` and the **branch** from step 0. Blueprint name: `metamenu`.
3. Render reads `render.yaml` and lists two resources: **metamenu-db** (PostgreSQL, Free) and **metamenu** (Web
   Service, Docker, Free). Click **Deploy Blueprint** (or **Apply**).
4. Wait. The database is ready in a minute or two. The web service builds the frontend and the API in one image
   (~5 minutes the first time). Open **metamenu → Logs**: the deploy is done at
   `Application startup complete` and the status turns **Live**.
5. Note the service's URL at the top of its page: `https://metamenu.onrender.com`, or with a suffix
   (`https://metamenu-xxxx.onrender.com`) if the name is taken. That URL is the link you share.

The app is up but the database is empty: screens show errors until step 3. `https://<url>/api/health` already says
`{"status":"ok"}` (it only checks the connection).

## 2. Get the database's external URL

**metamenu-db → Connect → External** (or **Info → External Database URL**). Copy it. It looks like
`postgresql://metamenu:<password>@dpg-xxxx-a.singapore-postgres.render.com/metamenu_baby`.
In the terminal you'll use below (never commit it):

```bash
export RENDER_DB_URL='postgresql://metamenu:<password>@dpg-xxxx-a.singapore-postgres.render.com/metamenu_baby?sslmode=require'
```

## 3. Copy your local data into it

The data files are git-ignored, so the hosted database is a copy of your local one: schema, data, triggers, views and
the Alembic revision all come along. In the repo root on your Mac:

```bash
pg_dump -Fc --no-owner --no-acl -d "$(grep ^DATABASE_URL .env | cut -d= -f2-)" -f metamenu_baby.dump
```
```bash
pg_restore --no-owner --no-acl --jobs 4 -d "$RENDER_DB_URL" metamenu_baby.dump
```

- It takes a few minutes (~100 MB over the internet). It should finish with no errors (same Postgres version on both
  sides). If any line names a table, view, trigger or function, read it before going on.
- **Keep `metamenu_baby.dump`**: it is your clean copy for step 6. Dumps are client data: never commit them.

**Check** the copy:
```bash
psql "$RENDER_DB_URL" -Atc "select (select version_num from alembic_version), (select count(*) from pages), (select count(*) from subcategories), (select count(*) from plan_items), (select count(*) from site_stats), (select count(*) from recommendations)"
```
Expected (local database on 2026-12-03): `0008|30870|383|3|25|514`. Run the same query with your local URL if your
data has moved since.

No restart needed: the API reads the database on every request.

## 4. Test the link

Open `https://<url>/`. If it hasn't been used for 15 minutes, Render shows a loading page for about a minute first.

- [ ] `https://<url>/api/health` → `{"status":"ok"}`; `https://<url>/api/docs` shows the API's endpoints
- [ ] **All categories**: the 29 Baby categories, KPI tiles, priorities, "Where to focus"
- [ ] A **Category** page: the sidebar tree, the table ("<Category> as a whole" first), "Proposed subcategories"
- [ ] A **Subcategory** page: the five tiles, the page-level rows, the "Page audit and schema" tab
- [ ] **Overview**: Target's 8 tiles and 24-month chart; **Competitors**: Target's site traffic (Walmart "–" is expected)
- [ ] **Action plan**: "+ Add" from a row, change status and owner, remove with Undo; reload: the change stayed
- [ ] **Proposals**: Add to plan, Dismiss (Undo), Restore
- [ ] Paste a deep link (`https://<url>/categories/<id>`) into a new tab: the screen loads, not a 404
- [ ] On a phone; and in the browser's dev tools: no red requests in Network, no errors in Console

Tell the testers:
1. The first load after a quiet spell takes about a minute (free hosting wakes up). Then it is quick.
2. Screens tagged **Sample data** (Page audit, Competitors' collection page performance, parts of the Subcategory
   audit tab) aren't bugs. Walmart has no site history yet, so it shows "–" on Overview and Competitors.
3. Edits are shared: plan items and proposal decisions are saved for everyone using the link.

## 5. Fixing things during testing

- **Code fix:** commit and push to the deployed branch. Render rebuilds and swaps the new version in when it is
  healthy (~5 minutes; the old one keeps serving meanwhile).
- **Data fix:** fix it locally (loaders, `run_rules`), check it, then dump and restore as in step 6.
- **Schema change** (a new Alembic revision), from your Mac, as the new code deploys:
  ```bash
  DATABASE_URL="$RENDER_DB_URL" uv run alembic upgrade head
  ```

## 6. Before the presentation

1. **Put the data back to a clean state**, so testers' plan items and dismissed proposals don't show up in front of
   the client. Take a fresh dump from your local database if it changed (step 3), then:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$RENDER_DB_URL" metamenu_baby.dump
   ```
   Then run the check query from step 3. (Want to keep what testers added? `pg_dump -Fc --no-owner --no-acl -d "$RENDER_DB_URL" -f after_testing.dump` first.)
2. **Don't let it sleep in the meeting.** A free service sleeps after 15 minutes without visits and takes about a
   minute to wake. Either:
   - **Upgrade it for the day (recommended for a client demo):** metamenu → **Settings → Instance Type → Starter**.
     It never sleeps and has 5× the CPU. Paid instances are billed for the time they run, so a day costs very little.
     Switch back to Free afterwards (Render's pricing page has the details).
   - Or stay free: open the link **5 minutes before** and click through every screen once (that also warms the
     database's cache), and keep the tab open.
3. **Freeze the branch.** Every push redeploys. Push nothing during the meeting.
4. Do one last pass of the step 4 checklist on the machine you'll present from.

## 7. Afterwards

- **The free database expires 30 days after it was created** (then a 14-day grace period, then it is deleted with its
  data). Before that: upgrade it (**metamenu-db → Upgrade**, Basic plan), or let it go and recreate it from your dump.
- Free databases have **no backups**: your local database and `metamenu_baby.dump` are the backup.
- Free web services get 750 instance hours a month per workspace (sleeping time doesn't count): plenty for one service.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Blueprint: can't create the database | A free PostgreSQL already exists in the workspace | Delete it, or use another workspace (step 0) |
| Build fails at `pnpm install` / Corepack | The pnpm download failed | **Manual Deploy → Clear build cache & deploy**; read the log line |
| Build fails: "bundle over budget" | `design/apps/web/scripts/check-bundle.mjs` | The same check fails in `pnpm build` locally; fix it there |
| Deploy hangs, then "health check failed" | The API can't start or reach the database | Logs; `DATABASE_URL` under metamenu → Environment must come from `metamenu-db` |
| Screens show errors, `/api/health` is ok | The database is empty or the restore failed | Step 3 and its check query |
| `/api/...` gives 500, log says `relation ... does not exist` | Same | Step 3 |
| A page says "Frontend not built" (503) | The image was built without the frontend | Deploy from `Dockerfile.render`, not `Dockerfile` (`render.yaml` sets it) |
| `pg_restore` can't connect | Internal URL used, or a typo | Use the **External** URL with `?sslmode=require` (step 2) |
| Loading page for a minute | The free service was asleep | Expected; step 6.2 for the demo |

Run the same image locally (what Render runs), against your local database, at the free plan's limits:
```bash
docker build -f Dockerfile.render -t metamenu . && docker run --rm --cpus 0.1 --memory 512m -p 8000:8000 -e DATABASE_URL="postgresql://metamenu:<password>@host.docker.internal:5432/metamenu_baby" metamenu
```

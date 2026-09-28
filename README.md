# Net Lease CRM

A CRE brokerage CRM for net lease / sale-leaseback deal flow — properties, contacts,
companies, and tasks, built on Next.js (App Router) + Convex, deployable to Vercel.

This is a from-scratch rebuild of a single-file prototype, now with a real backend
(Convex) instead of browser storage, so data is shared across devices and users
instead of living in one browser.

## What's built

- **Dashboard** — quick counts, recent properties, and a live map (Esri street tiles,
  no API key) plotting every geocoded property, color-coded by stage
- **Properties** — full list + add/edit, searchable Contact/Company pickers with
  inline "+ New Contact" / "+ New Company" creation, auto-geocoded from city/state
- **Contacts** — every contact requires a linked Company (not just free text)
- **Companies** — list + add/edit, shows every contact linked to that company
- **Active 1031 Exchanges** — 45/180-day deadlines auto-calculated from close date,
  color-coded as they approach
- **Upcoming 1031 Exchanges** — prospecting list for clients who haven't started yet
- **Buyer Needs** — what buyers are actively looking for
- **BOVs / Proposals** — auto-fills contact/company from the selected property
- **Private Equity Firm Prospecting**
- **Listings** — pick a property, log every buyer touchpoint (Crexi views, tours,
  offers, LOIs) against it
- **Tasks** — open/done list with due date, time, and priority
- **Calendar** — Sunday–Saturday weekly grid, 7am–midnight, click a slot to schedule a task
- **Ask** — a chat interface that answers natural-language questions about your live
  data ("which contacts in Texas have no phone number on file", "summarize what's
  overdue") by pulling everything from Convex and asking Claude. Requires an
  Anthropic API key — see setup below.

## Local setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Set up Convex** (free tier is plenty to start)

   ```bash
   npx convex dev
   ```

   This will:
   - Prompt you to log in to Convex (via GitHub) and create a project
   - Generate `convex/_generated/` (the typed client — gitignored, regenerated automatically)
   - Write `NEXT_PUBLIC_CONVEX_URL` into `.env.local` for you
   - Push the schema and functions in `convex/` to your Convex deployment
   - Keep running in the background, watching for changes to `convex/*.ts`

   Leave this running in one terminal.

3. **Set your Anthropic API key for the Ask feature** (optional — skip if you don't need it yet)

   Get a key from [console.anthropic.com](https://console.anthropic.com), then, with
   `npx convex dev` running from step 2, in another terminal:

   ```bash
   npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here
   ```

   This stores the key server-side in your Convex deployment — it's never sent to the
   browser. The Ask page will show an error telling you to run this command if the key
   isn't set yet, so it's safe to skip and come back to later.

4. **Run the Next.js dev server** (in a second terminal)

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Deploying

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
gh repo create net-lease-crm --private --source=. --push
# or manually: create a repo on github.com, then
#   git remote add origin <your-repo-url>
#   git push -u origin main
```

### 2. Deploy the Convex backend

If you haven't already run `npx convex dev` locally (step 2 above), do that first —
it creates your Convex project and deployment. For production, Convex recommends
a separate production deployment:

```bash
npx convex deploy
```

This gives you a production `NEXT_PUBLIC_CONVEX_URL` — you'll paste this into Vercel below.

If you're using the Ask feature, also set the API key on this production deployment
(it's separate from your dev deployment's env vars):

```bash
npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here --prod
```

### 3. Deploy to Vercel

- Go to [vercel.com/new](https://vercel.com/new) and import the GitHub repo you just pushed
- Framework preset: Next.js (auto-detected)
- Add an environment variable:
  - `NEXT_PUBLIC_CONVEX_URL` = the production URL from `npx convex deploy`
- Deploy

Vercel will rebuild automatically on every push to `main`.

### Keeping Convex functions in sync with deploys

Whenever you change anything in `convex/`, run `npx convex deploy` again before (or
as part of) your Vercel deploy so the backend functions match what the frontend
expects. A common pattern is to set this as your Vercel project's build command:

```
npx convex deploy --cmd 'npm run build'
```

## Project structure

```
app/                    Next.js App Router pages
  page.tsx              Dashboard
  properties/page.tsx   Properties
  contacts/page.tsx     Contacts
  companies/page.tsx    Companies
  tasks/page.tsx        Tasks
  calendar/page.tsx     Calendar
components/             Shared UI (Sidebar, Modal, EntityCombobox)
convex/
  schema.ts             Full data model for every entity
  accounts.ts           Companies CRUD
  contacts.ts           Contacts CRUD
  deals.ts              Properties CRUD
  tasks.ts              Tasks CRUD
  pipeline.ts           CRUD for exchanges, buyer needs, BOVs, PE firms, listing activity
lib/constants.ts         Dropdown option lists (property types, stages, etc.)
```

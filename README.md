# CNM Pharmacy

Public website, staff admin dashboard, and POS system for CNM Pharmacy (Area 4B Libjo, Brgy. Sto. Niño, Parañaque City).

Plain HTML/CSS/JS — no build step, no Node.js required. Backed by [Supabase](https://supabase.com) (auth + database) and deployed on [Vercel](https://vercel.com).

## Project structure

```
index.html            Public marketing website (home, services, about, contact)
assets/                Shared CSS/JS/images for the public site
shared/
  supabase-client.js   Supabase client + auth helpers, shared by /admin and /pos
admin/
  login.html           Staff login (owner + employee)
  dashboard.html        Today's orders, stats, low stock alerts
  products.html          Product catalog management (owner: full CRUD)
  employees.html          Staff account management (owner only)
pos/
  index.html              Point of sale screen
  js/pos.js                Barcode scanning, cart, checkout logic
supabase/
  schema.sql              Database schema + RLS policies (run once in Supabase)
```

## One-time setup

### 1. Supabase project

1. In the [Supabase dashboard](https://supabase.com/dashboard), open your project.
2. Go to **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and run it. This creates the `profiles`, `products`, `orders`, and `order_items` tables with row-level security already configured.
3. Go to **Project Settings → API** and confirm the **Project URL** and **Publishable (anon) key**.
4. Open [`shared/supabase-client.js`](shared/supabase-client.js) and set:
   ```js
   const SUPABASE_URL = 'https://YOUR-PROJECT-REF.supabase.co';
   const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_...';
   ```

### 2. Create the first owner account

1. In Supabase: **Authentication → Users → Add user**. Enter an email + password for yourself (the pharmacy owner).
2. Copy the new user's **User UID**.
3. Back in **SQL Editor**, run:
   ```sql
   insert into public.profiles (id, full_name, role)
   values ('<paste-user-uuid-here>', 'Your Name', 'owner');
   ```
4. Log in at `/admin/login.html` with that email/password. You'll land on the dashboard with full owner access.

### 3. Add employees

Once logged in as owner, go to **Employees** in the sidebar — it walks you through creating a Supabase Auth user for each employee and linking their profile (role `employee`). Employees can log in at `/admin/login.html` and get POS + today's-orders access, without revenue analytics or employee management.

## Barcode scanning

The POS screen (`/pos/index.html`) keeps a hidden-in-plain-sight text field focused at all times. A USB or Bluetooth barcode scanner acts like a keyboard — scanning a barcode types the digits followed by Enter, which looks up the product and adds it to the cart automatically. No special drivers or browser permissions needed.

## Deployment

The repo is connected to Vercel — pushing to the `main` branch on GitHub triggers an automatic deploy. It's a static site, so no build command is required (leave the Vercel "Build Command" empty / Framework Preset set to "Other").

## Local preview

Any static file server works, e.g. from this folder:

```
npx serve .
```

or open `index.html` directly in a browser (Supabase-backed pages need to be served over `http://` rather than `file://` for ES module imports to work).

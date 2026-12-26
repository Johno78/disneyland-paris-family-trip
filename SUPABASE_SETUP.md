# Enable shared family access

The app currently stores its data in each browser's local storage. This setup adds a secure Supabase backend so both families can work on the same trip data.

## 1. Create the Supabase project

1. Open https://supabase.com/ and create a free project.
2. Name it something like `disneyland-paris-trip`.
3. Choose a strong database password and keep it somewhere safe.
4. Wait for the project to finish provisioning.

## 2. Create the database tables and security rules

1. In the Supabase dashboard, open **SQL Editor**.
2. Open `supabase/schema.sql` from this repository and copy its full contents.
3. Paste it into a new SQL query and click **Run**.

The SQL creates one shared trip record and a membership allowlist. Only users explicitly added to `trip_members` can read or change the shared trip.

## 3. Set up family logins

1. In Supabase, open **Authentication → Providers → Email** and make sure email sign-in is enabled.
2. Under **Authentication → Users**, invite the email addresses for the people who should access the trip.
3. Once each invited person has accepted and appears as a user, copy their User UID.
4. In **SQL Editor**, add each approved person to the allowlist. Example:

```sql
insert into public.trip_members (user_id, email, role)
values
  ('PASTE-REAL-USER-UUID', 'person@example.com', 'admin');
```

Repeat for each family member. Do not guess or reuse the example values.

## 4. Get the app connection details

In **Project Settings → API** (or **Connect**), copy:
- Project URL
- Publishable key (or legacy anon/public key)

These are public client-side values and are protected by the database security rules above. **Never put the service_role or secret key in the website or GitHub repository.**

## 5. Finish connecting the website

Send the Project URL and publishable/anon key in the ChatGPT conversation. I can then connect the GitHub Pages app to Supabase Auth and shared trip storage.

## Important: existing trip data

Until the connection is completed, the live website continues to save separately in each browser. Existing local data is not automatically uploaded or merged. We should import the chosen family's current data once the shared connection is ready.

## What this setup will provide

- Individual sign-in for invited family members.
- One shared itinerary, ride wishlist, people and experiences, dining plan, packing list, budget and trip details.
- Access restricted to approved family accounts.
- A shared record that can be used from phones, tablets and computers.

Transport links remain as they are. Live transport feeds and taxi booking integrations are a separate later step.


## 6. Deploy the shared-data Edge Function

The authenticated function is now in `supabase/functions/trip-data/index.ts`. It uses `@supabase/server` directly as an Edge Function import, so you do **not** run `npm install @supabase/server` inside this static GitHub Pages project.

From a computer with the Supabase CLI installed, run these commands in a local clone of this repository:

```bash
npx supabase login
npx supabase link --project-ref ucgokqfvvskvtogsdmdb
npx supabase functions deploy trip-data
```

Run `supabase/schema.sql` manually in the Supabase SQL Editor as described above; this repository currently keeps it as a setup script, not a CLI migration.

The function requires a signed-in user and uses the caller-scoped Supabase client, so the database membership allowlist and Row Level Security policies remain in force. The browser app still needs its login and sync code connected to this function before shared changes will appear in the website.

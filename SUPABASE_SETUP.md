# Turning on shared family access

The website is already connected to the Supabase project. These steps switch on the logins.

## 1. Create the tables

Supabase dashboard -> **SQL Editor** -> paste all of `supabase/schema.sql` -> **Run**. It is safe to run more than once.

## 2. Create the logins

**Authentication -> Users -> Add user -> Create new user**. Enter an email and password and tick **Auto Confirm User**. One login per family is enough, or one per person.

Do not use "Send invitation": the website has no page for choosing a password from an invite email.

## 3. Allow those logins into the trip

In **SQL Editor**, put in the real email addresses and run:

```sql
insert into public.trip_members (user_id, email, role)
select id, email, 'admin' from auth.users
where email in ('first@example.com', 'second@example.com')
on conflict (user_id) do nothing;
```

Only logins added here can see or change the trip.

## How it works

- Signed in: changes are shared, and other devices pick them up within about 20 seconds. Both families' edits are combined item by item.
- Not signed in: everything stays on that device. It is added to the shared trip at the first sign-in.
- The publishable key in the website is meant to be public. Never put the service_role or secret key in this repository.
- The Edge Function in `supabase/functions` is not used by the website and does not need deploying.

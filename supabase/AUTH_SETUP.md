# Auth configuration

## Email confirmation is currently OFF

Set deliberately, not by oversight.

**Why.** The project uses Resend as custom SMTP. Without a verified
domain, Resend delivers only to the account owner's own verified
address — every other recipient bounces, and Supabase then fails the
whole `signUp` with "Error sending confirmation email". That made it
impossible to create accounts for teammates or students, while appearing
to work for whoever set it up, because their own address *is* verified.

A failed send aborts the entire signup: Supabase rolls the user back
rather than leaving an unconfirmed account behind, so no partial records
accumulate. Verified by inspecting Authentication -> Users after two
failed attempts — neither address was present.

**What turning it off changes.** One column: `email_confirmed_at` is set
at signup instead of after a click. Nothing else. Identity is still the
`auth.users` UUID, `profiles.id` still references it as both primary and
foreign key, the `handle_new_user` trigger still creates exactly one
profile per user, and Supabase still rejects duplicate emails.

**What it costs.** Nobody proves they own the address they signed up
with. Typos and other people's emails can hold accounts. Acceptable for
a demo and a supervised pilot; not acceptable for open public signup.

## Turning it back on

Needed before any deployment where strangers can register.

1. Verify a domain in Resend (or whichever SMTP provider) so mail can be
   sent to arbitrary recipients.
2. Point Supabase's custom SMTP settings at it.
3. Authentication → Providers → Email → enable "Confirm email".

The OTP verification flow in `src/pages/Register.tsx` is intentionally
left in place and still works — it activates automatically whenever
`signUp` returns no session, which is what happens once confirmation is
enabled. Nothing needs rebuilding.

## Without custom SMTP

Removing the Resend configuration falls back to Supabase's built-in
mailer, which *will* send to any address but is rate-limited to a
handful of messages per hour. Workable for creating a few accounts by
hand, useless for onboarding a cohort.

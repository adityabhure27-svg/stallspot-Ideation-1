# Demo accounts: StallSpot Dev only

All demo accounts share one password: **`Demo-34fesufDb8BWlE`**

| Role | Email | Use it to |
|---|---|---|
| Admin | `admin@demo.stallspot.test` | Sign in at **/admin/login** (separate entry): approve organizers, plans, audit |
| Organizer + vendor | `rohan@demo.stallspot.test` | Run *Utsav Events (demo)*; switch to his vendor side without signing out |
| Vendor | `meera@demo.stallspot.test` | Enquire, request stalls, pay, ask for help |
| Event staff | `arjun@demo.stallspot.test` | Handle help requests assigned to *Zone C volunteer* |
| Event staff | `priya@demo.stallspot.test` | Second staff member, to show staff only see their own assignments |
| Organizer (pending) | `neha@demo.stallspot.test` | *Rangmanch Fairs (demo)*: waiting for admin approval |

Sample data: *Winter Makers Mela (demo)* (combined mode, 12 stalls, two marked unavailable, payment instructions say "do not pay"), *Sunday Craft Bazaar (demo)* (lead generation), two draft plans with **no price** (pricing isn't approved), and a demo subscription for Utsav Events activated without payment.

`.test` addresses can't receive email; these accounts are already confirmed.

**Before any real launch:** follow `stallspot-backend/docs/go-live-data.md`. It uses `scripts/purge_demo_data.sql`, which removes every `@demo.stallspot.test` account and everything they created. It's a dry run unless run with `confirm=yes`, and it's tested.

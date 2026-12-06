# Test results

Run: `./tests/run_all.sh` on PostgreSQL 16 with the Supabase shim, 2026-12-06T07:56Z. Files: `test_flows_and_security.sql`, `test_discovery.sql`, `test_cancellation.sql`, `test_geo.sql`, `test_concurrency.sh`. 129 checks, all passing.

```
✓ signup trigger creates a profile per user
✓ vendor cannot self-provision admin (permission denied for function provision_admin)
✓ vendor cannot insert an admin membership directly (permission denied for table user_role_memberships)
✓ vendor cannot call admin RPCs (SS403: Admin only)
✓ my_workspaces reports no admin for vendor
✓ dual-role user has vendor + organizer workspaces
✓ organizer cannot self-approve (SS403: Organizer status can only be changed by an admin)
✓ pending organizer cannot publish (SS403: Your organizer account must be approved before publishing)
✓ plan without an approved price cannot be published (SS422: Set an approved price before publishing this plan)
✓ organizers cannot see unpublished plans
✓ booking event cannot publish without payment instructions (SS422: Online booking needs payment instructions)
✓ cannot publish without an active subscription (SS403: An active subscription is needed to publish)
✓ manual activation requires a payment note (SS422: Record how payment was confirmed)
✓ vendor cannot add stalls to an organizer's event (new row violates row-level security policy for table "event_stalls")
✓ vendor can read stalls of a published event
✓ anon sees only the 2 published events (not drafts)
✓ anon cannot read payment instructions (permission denied for table event_payment_settings)
✓ anon sees only approved organizers
✓ anon cannot read organizer private details (permission denied for table organizer_private_details)
✓ anon can see stall availability
✓ anon cannot submit leads (permission denied for function submit_lead)
✓ lead submission is idempotent
✓ lead-generation event refuses booking requests (SS409: This event isn't taking online booking requests. Send an enquiry instead.)
✓ another vendor cannot see Meera's lead
✓ another organizer cannot see Rohan's leads
✓ another organizer cannot update Rohan's lead (SS404: Lead not found)
✓ organizer notified of new lead
✓ organizer can see contact of a vendor who enquired
✓ lead cannot go back from converted to contacted (SS409: Lead cannot change from "converted" here)
✓ converting a lead does not create a booking
✓ vendor sees organizer's reply
✓ vendor cannot see organizer's private lead notes
✓ one open request per vendor per event (SS409: You already have an open request for this event)
✓ preferred stall is NOT reserved by a request
✓ vendor sees only their own booking requests
✓ another organizer cannot allocate on Rohan's event (SS404: Request not found)
✓ rejection needs a reason (SS422: Tell the vendor why)
✓ same stall cannot be proposed to a second vendor (SS409: That stall is already proposed or booked)
✓ category balance has no warning before acceptance
✓ vendor sees the proposal
✓ acceptance creates a booking awaiting payment (not confirmed)
✓ vendor cannot confirm their own booking by direct update (permission denied for table bookings)
✓ booking is still awaiting payment
✓ vendor with an active booking can read payment instructions
✓ database refuses confirmation without verified payment, even for privileged callers (SS409: Booking cannot be confirmed without verified payment evidence)
✓ category target produces a warning, not a rejection
✓ evidence path must be inside the booking folder (SS422: Upload the screenshot to this booking's folder)
✓ vendor cannot verify their own payment (SS404: Payment evidence not found)
✓ other vendor cannot read payment evidence
✓ other organizer cannot read bookings or evidence
✓ admin can oversee bookings
✓ admin does not verify vendor payments in the normal flow (SS404: Payment evidence not found)
✓ payment rejection needs a reason (SS422: Tell the vendor why)
✓ resubmission request returns booking to awaiting payment
✓ verified payment confirms the booking
✓ confirmed stall shows as booked
✓ vendor notified of confirmation
✓ vendor without a confirmed stall cannot raise help requests (SS403: Help requests are for vendors with a confirmed stall at this event)
✓ organizer and stall are derived server-side
✓ invite needs an existing account (SS404: No StallSpot account with that email. Ask them to sign up first.)
✓ staff see nothing before assignment
✓ assistance-only staff cannot see bookings or leads
✓ staff cannot see a request assigned to someone else
✓ assigned staff sees the request
✓ assigned staff sees the internal note
✓ staff notified of assignment
✓ staff cannot close; organizer keeps oversight (SS409: Help request cannot change from "resolved" here)
✓ vendor sees the event team's reply
✓ vendor never sees internal notes
✓ internal-note audit entries are hidden from the vendor
✓ vendor sees their own audit trail
✓ revoked staff lose access immediately
✓ hold deadline set only because the event configures one
✓ overdue proposal expires
✓ expired proposal releases the stall
✓ request returns to organizer review after expiry
✓ vendor can decline
✓ declined proposal releases the stall
✓ another organizer cannot edit Rohan's event (SS404: Event not found)
✓ another organizer cannot see Rohan's drafts
✓ suspended organizer cannot create events (SS403: Your organizer account is not active)
✓ users only ever see their own notifications
✓ vendor can mark notifications read
✓ unknown category is refused by the database (new row for relation "events" violates check constraint "events_category_check")
✓ anon discovery lists only the 2 public events
✓ category filter works
✓ city filter is case-insensitive
✓ search matches titles
✓ pagination reports the full total
✓ feed shows the lowest available stall price
✓ cities come from real public events
✓ anon cannot save events (permission denied for table saved_events)
✓ saved flag shows for the saver
✓ saved-only view
✓ cannot save on someone else's behalf (new row violates row-level security policy for table "saved_events")
✓ cannot save a draft event (new row violates row-level security policy for table "saved_events")
✓ saves are private to each user
✓ accepted proposal leaves the request approved
✓ vendor cancelling a booking withdraws the request
✓ withdrawal carries the vendor's reason
✓ cancelled booking releases the stall
✓ vendor can send a fresh request after cancelling
✓ organizer must give a reason to cancel (SS422: A reason is required)
✓ organizer cancelling a booking closes the request as rejected
✓ vendor sees the organizer's reason
✓ request closure is audited
✓ vendor is told they can request again
✓ vendor can request again after an organizer cancellation
✓ vendor cannot load locations (SS403: Only admins can load location data)
✓ vendor cannot see unlisted places (SS403: Only admins can see unlisted places)
✓ admin loads a country (code upper-cased)
✓ admin loads states
✓ admin loads cities
✓ loading again updates in place
✓ unknown kind is refused (SS422: Unknown location kind)
✓ loads are audited
✓ existing records are re-linked after a load
✓ existing Pune event linked to Pune
✓ organizer profile city (Nagpur) linked
✓ named state picks the right Aurangabad
✓ no state given: the larger Aurangabad
✓ unlisted town kept as typed, state still linked
✓ admin sees the unlisted town
✓ event back on a listed city
✓ visitors can read the location list
✓ visitors cannot write locations (permission denied for table geo_cities)
✓ signed-in users cannot edit locations (permission denied for table geo_cities)
✓ concurrent proposals for one stall: exactly one wins
✓ database unique index blocks a duplicate even without the RPC
```

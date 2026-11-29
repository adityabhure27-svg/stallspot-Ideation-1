# Prototype boundaries

Authentication, roles, payment evidence and messages are simulations. Local storage is not secure multi-user persistence. Payment verification is a demo confirmation, not bank reconciliation.

The build implements an initial connected vertical slice, not every screen in the master specification. CSV import/mapping, drawing regions, persistent file previews, layout version review, alternative stall offers, automated hold expiry, cancellation/refund decisions, granular permission enforcement and material-event-change workflows are not implemented.

The settings form demonstrates inputs but does not change operational decision ownership. Seeded demo vendors are visible for review; vendor-owned submissions use “Your demo studio”. Contact fields are validated but not retained as a production profile.

Production requires authenticated server-side authorization, transactional inventory allocation, durable records, protected uploads, idempotency, payment reconciliation and reviewed commercial/legal policies.

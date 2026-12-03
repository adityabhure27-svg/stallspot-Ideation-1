# End-to-end tests (real StallSpot Dev database)

`booking_flow.py` drives a real browser through the full booking workflow with the demo accounts
(see `DEMO_ACCOUNTS.md`, Dev only): request → proposal (shown under *Waiting for vendor*) → accept →
payment reference → organizer verifies → **Confirmed** → organizer cancels → vendor can request again.
It cleans up after itself (cancels the test booking, withdraws test requests tagged `E2E-`).

```bash
pip install playwright && python -m playwright install chromium
npm run dev                                   # or use a Vercel preview URL you can open
python e2e/booking_flow.py http://localhost:3000
```
Never point it at production.

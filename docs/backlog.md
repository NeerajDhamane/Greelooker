# Known work after consolidation

Source: the supplied GreeLooker handoff v2. This is a carry-forward list, not a new
product audit. The directory migration does not make the product launch-ready.

## Engineering follow-up

- Shop lint cleanup is complete: stable filter components preserve focus; all 48 findings and the temporary lint baseline are removed.
- Extend browser interaction coverage beyond shop filtering to auth, cart persistence, mobile navigation and chat; add a disposable Postgres integration-test environment.
- Add API documentation, request IDs and structured logging when implementing that engineering phase.
- Introduce versioned database migrations and separate seeds before evolving the schema.
- Address the existing large frontend bundle and heavy images with measured performance work.

## Launch blockers carried from the handoff

- Resolve exposed-secret rotation and password-reset delivery; production must not expose development reset links or stack traces.
- Build a server-owned product catalog and price calculation, actual checkout/payment/address handling and atomic mixed-cart ordering.
- Review Google account linking, deployment proxy configuration, security headers and production CORS behavior.
- Review the existing database TLS configuration; this migration retains its current behavior.
- Replace fabricated endorsements and align AI claims with the actual implementation.

## Feature roadmap

1. Floating chat widget and intent/flow fixes.
2. Expanded catalog, profiles and recommendation outcome logging.
3. Python service scaffold and tested Node fallback.
4. Trained recommender and evaluation gates; later learning from real outcomes.
5. Photo identification, unknown handling, photo upload and Buy/Have flows.
6. Real commerce, notifications, admin workflows and care improvements.
7. Responsive design, accessibility and launch verification.

Existing UI gaps (mobile navigation, gift message persistence, fake photo
analysis, unwired recommendation purchase action and notification controls)
remain product work requiring their own approved changes. AI hosting, licensed
photo datasets, non-catalog plants, payments/region, notification provider and
guest chat remain open decisions from the handoff.

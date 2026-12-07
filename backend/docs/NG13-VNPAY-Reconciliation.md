# NG13 - VNPAY Payment Reconciliation
## Implementation
- QueryDR API integration with HMAC SHA512 verification.
- Reconcile expired pending VNPAY payments.
- Keep unresolved transactions pending.
- Confirm eligible bookings for verified on-time payments.
- Log late payments for manual review.
- Never automatically restore cancelled bookings.
- Prevent duplicate voucher release.
- Protect booking and payment updates using database transactions.
- Return URL remains read-only.
- IPN and QueryDR share payment success handling.
## Command
php artisan payments:reconcile-vnpay --dry-run
php artisan payments:reconcile-vnpay
## Configuration
VNPAY_QUERY_URL=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction
VNPAY_QUERY_IP=127.0.0.1
VNPAY_QUERY_TIMEOUT=15
VNPAY_RECONCILE_ENABLED=false
Scheduler interval: every 5 minutes.
Overlap protection: withoutOverlapping().
Reconciliation is disabled by default.
## Local verification - 2026-12-07
- QueryDR Unit: 9 passed, 18 assertions.
- SQLite Feature: 32 passed, 202 assertions.
- MySQL Feature: 32 passed, 170 assertions.
- Total: 73 test executions, 390 assertions.
- MySQL 8.4.3: 21 migrations passed.
- MySQL independent connection lock test: PASS.
- MySQL test data rollback: PASS.
- IPN and QueryDR concurrent stale-result scenario: PASS.
- Scheduler registration, interval and feature gate: PASS.
## Outstanding integration blocker
VNPAY Sandbox QueryDR returns HTTP 200 with response
code 99 (Unexpected error) and no secure hash.
Both localhost and public IP diagnostics returned
the same error. Root cause is not confirmed.
Do not bypass signature verification.
Do not automatically expire unresolved payments.
Keep VNPAY_RECONCILE_ENABLED=false until verified.
## Manual review
For a verified late payment or payment on a cancelled booking:
- Record the payment result.
- Do not automatically restore the booking.
- Review the booking, payment and application logs.
- Coordinate customer support and refund handling.
- Do not issue duplicate refunds or voucher releases.
Automatic refunds are not implemented.
A durable manual-review workflow remains outstanding.
## Deployment acceptance
- Verify real QueryDR responses and merchant access.
- Verify public HTTPS IPN and Return URL.
- Confirm hosting scheduler and shared cache locking.
- Coordinate booking expiry with the booking backend owner.
- Coordinate payment handling with the owner backend owner.
- Enable reconciliation only after integration acceptance.
Local verification passed.
Full Sandbox and hosting acceptance remain pending.
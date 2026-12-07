<?php

namespace App\Console\Commands;

use App\Models\Payment;
use App\Services\PaymentReconciliationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class ReconcileVnpayPayments extends Command
{
    protected $signature = 'payments:reconcile-vnpay
                            {--dry-run : Preview eligible payments only}';

    protected $description =
        'Reconcile expired pending VNPAY payments';

    public function handle(
        PaymentReconciliationService $service
    ): int {
        $dryRun = (bool) $this->option('dry-run');

        if (
            !$dryRun
            && !config('vnpay.reconcile_enabled', false)
        ) {
            $this->warn(
                'VNPAY reconciliation is disabled.'
            );

            return self::SUCCESS;
        }

        $query = Payment::query()
            ->where('method', 'vnpay')
            ->where('status', 'pending')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', now())
            ->whereNotNull('order_code')
            ->whereNotNull('checkout_url')
            ->where('checkout_url', '!=', '');

        $total = (clone $query)->count();

        $this->info(
            'Eligible VNPAY payments: '.$total
        );

        if ($dryRun) {
            $this->warn(
                'DRY RUN: No gateway requests or database updates.'
            );

            $query->select([
                'id',
                'booking_id',
                'status',
                'expires_at',
            ])->chunkById(100, function ($payments) {
                foreach ($payments as $payment) {
                    $this->line(
                        'Payment #'.$payment->id
                        .' | Booking #'.$payment->booking_id
                        .' | '.$payment->status
                        .' | '.$payment->expires_at
                    );
                }
            });

            return self::SUCCESS;
        }

        $results = [
            'paid_confirmed' => 0,
            'paid_manual_review' => 0,
            'expired' => 0,
            'unresolved' => 0,
            'query_error' => 0,
            'skipped' => 0,
            'disabled' => 0,
            'exception' => 0,
        ];

        $query->select('id')
            ->chunkById(100, function ($payments) use (
                $service,
                &$results
            ) {
                foreach ($payments as $payment) {
                    try {
                        $result = $service->reconcile(
                            $payment->id
                        );

                        $results[$result] =
                            ($results[$result] ?? 0) + 1;

                        $this->line(
                            'Payment #'.$payment->id
                            .': '.$result
                        );

                    } catch (\Throwable $e) {
                        $results['exception']++;

                        Log::error(
                            'VNPAY reconciliation command failed',
                            [
                                'payment_id' => $payment->id,
                                'exception' => get_class($e),
                            ]
                        );

                        $this->error(
                            'Payment #'.$payment->id
                            .': exception'
                        );
                    }
                }
            });

        $this->newLine();

        $this->table(
            ['Result', 'Count'],
            collect($results)
                ->map(
                    fn ($count, $status) => [
                        $status,
                        $count,
                    ]
                )
                ->values()
                ->all()
        );

        Log::info(
            'VNPAY reconciliation command completed',
            $results
        );

        return (
            $results['exception'] > 0
            || $results['query_error'] > 0
        )
            ? self::FAILURE
            : self::SUCCESS;
    }
}

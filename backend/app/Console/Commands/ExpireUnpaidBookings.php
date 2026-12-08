<?php

namespace App\Console\Commands;

use App\Models\Booking;
use App\Models\Voucher;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ExpireUnpaidBookings extends Command
{
    protected $signature = 'bookings:expire-unpaid';

    protected $description =
        'Cancel expired pending bookings that do not have a Payment and release their vouchers once';

    public function handle(): int
    {
        $now = now('Asia/Ho_Chi_Minh');
        $expiredCount = 0;
        $skippedCount = 0;

        Booking::query()
            ->where('status', 'pending')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', $now)
            ->whereDoesntHave('payments')
            ->select('id')
            ->chunkById(100, function ($rows) use (&$expiredCount, &$skippedCount, $now) {
                foreach ($rows as $row) {
                    try {
                        $didExpire = DB::transaction(function () use ($row, $now) {
                            // PaymentController locks the same Booking row before creating Payment.
                            // Rechecking after this lock prevents a cash/VNPAY race from being cancelled.
                            $booking = Booking::query()
                                ->lockForUpdate()
                                ->find($row->id);

                            if (
                                !$booking
                                || $booking->status !== 'pending'
                                || $booking->expires_at === null
                                || $booking->expires_at->gt($now)
                                || $booking->payments()->exists()
                            ) {
                                return false;
                            }

                            // The Booking row is the idempotency lock. Once cancelled it
                            // cannot enter this branch again, so voucher usage is released once.
                            if ($booking->voucher_id !== null) {
                                $voucher = Voucher::query()
                                    ->lockForUpdate()
                                    ->find($booking->voucher_id);

                                if ($voucher && $voucher->used_count > 0) {
                                    $voucher->decrement('used_count');
                                }
                            }

                            $booking->update([
                                'status' => 'cancelled',
                                'expires_at' => null,
                            ]);

                            return true;
                        }, 3);

                        if ($didExpire) {
                            $expiredCount++;
                        } else {
                            $skippedCount++;
                        }
                    } catch (\Throwable $exception) {
                        $skippedCount++;
                        Log::error('Unable to expire unpaid Booking', [
                            'booking_id' => $row->id,
                            'exception' => get_class($exception),
                        ]);
                    }
                }
            });

        $this->info("Expired bookings: {$expiredCount}");
        $this->line("Skipped bookings: {$skippedCount}");

        return self::SUCCESS;
    }
}

<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\Voucher;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class PaymentReconciliationService
{
    public function __construct(
        private VnpayService $vnpay
    ) {
    }

    public function reconcile(int $paymentId): string
    {
        if (!config('vnpay.reconcile_enabled', false)) {
            return 'disabled';
        }

        $payment = Payment::find($paymentId);

        if (!$payment || !$this->isEligible($payment)) {
            return 'skipped';
        }

        // Truy vấn gateway bên ngoài database transaction.
        // Không giữ khóa database trong lúc chờ HTTP.
        try {
            $response = $this->vnpay
                ->queryTransaction($payment);

        } catch (\Throwable $e) {
            Log::warning('VNPAY reconciliation query failed', [
                'payment_id' => $paymentId,
                'exception' => get_class($e),
            ]);

            return 'query_error';
        }

        $responseCode = (string) (
            $response['vnp_ResponseCode'] ?? ''
        );

        $transactionStatus = (string) (
            $response['vnp_TransactionStatus'] ?? ''
        );

        $transactionType = (string) (
            $response['vnp_TransactionType'] ?? ''
        );

        // Chỉ xử lý khi QueryDR thành công
        // và đây là giao dịch thanh toán.
        if (
            $responseCode !== '00'
            || $transactionType !== '01'
            || !in_array(
                $transactionStatus,
                ['00', '02'],
                true
            )
        ) {
            Log::warning('VNPAY reconciliation unresolved', [
                'payment_id' => $paymentId,
                'response_code' => $responseCode,
                'transaction_status' => $transactionStatus,
                'transaction_type' => $transactionType,
            ]);

            return 'unresolved';
        }

        return DB::transaction(function () use (
            $payment,
            $response,
            $transactionStatus
        ) {
            // Khóa Booking trước Payment,
            // đồng nhất thứ tự khóa với PaymentController.
            $booking = Booking::lockForUpdate()
                ->findOrFail($payment->booking_id);

            $lockedPayment = Payment::lockForUpdate()
                ->findOrFail($payment->id);

            // Kiểm tra lại vì IPN có thể đã cập nhật
            // trong lúc QueryDR đang chạy.
            if (
                !$this->isEligible($lockedPayment)
                || $lockedPayment->booking_id !==
                    $booking->id
                || $lockedPayment->order_code !==
                    $payment->order_code
                || $lockedPayment->amount !==
                    $payment->amount
                || $lockedPayment->checkout_url !==
                    $payment->checkout_url
            ) {
                return 'skipped';
            }

            if ($transactionStatus === '00') {
                return $this->handleSuccess(
                    $booking,
                    $lockedPayment,
                    $response
                );
            }

            return $this->handleExpired(
                $booking,
                $lockedPayment
            );

        }, 3);
    }

    private function isEligible(Payment $payment): bool
    {
        return $payment->method === 'vnpay'
            && $payment->status === 'pending'
            && $payment->expires_at !== null
            && $payment->expires_at->lte(now())
            && filled($payment->order_code)
            && filled($payment->checkout_url);
    }

    public function handleSuccess(
        Booking $booking,
        Payment $payment,
        array $response
    ): string {
        $reference = (string) (
            $response['vnp_TransactionNo'] ?? ''
        );

        if (
            $reference === ''
            || $reference === '0'
            || strlen($reference) > 100
        ) {
            Log::warning(
                'VNPAY reconciliation invalid transaction reference',
                ['payment_id' => $payment->id]
            );

            return 'unresolved';
        }

        $payDate = (string) (
            $response['vnp_PayDate'] ?? ''
        );

        if (!preg_match('/^\d{14}$/', $payDate)) {
            return 'unresolved';
        }

        try {
            $paidAt = Carbon::createFromFormat(
                'YmdHis',
                $payDate,
                config('vnpay.timezone')
            );

            if (
                !$paidAt
                || $paidAt->format('YmdHis') !== $payDate
                || $paidAt->gt(now()->addMinutes(5))
            ) {
                return 'unresolved';
            }

            $paidAt = $paidAt->setTimezone(
                config('app.timezone')
            );

        } catch (\Throwable $e) {
            return 'unresolved';
        }

        // Gateway đã xác nhận nhận tiền.
        $payment->update([
            'status' => 'paid',
            'transaction_ref' => $reference,
            'paid_at' => $paidAt,
        ]);

        $bookingTime = Carbon::parse(
            $booking->booking_date->format('Y-m-d')
                .' '.$booking->start_time,
            'Asia/Ho_Chi_Minh'
        );

        // Chỉ xác nhận lịch pending còn phù hợp:
        // khách đã trả tiền trong thời gian giữ chỗ,
        // giờ hẹn chưa đến.
        if (
            $booking->status === 'pending'
            && $booking->expires_at !== null
            && $payment->expires_at !== null
            && $paidAt->lte($payment->expires_at)
            && $paidAt->lte($booking->expires_at)
            && $bookingTime->gt(now())
        ) {
            $booking->update([
                'status' => 'confirmed',
                'expires_at' => null,
            ]);

            return 'paid_confirmed';
        }

        // Không tự khôi phục Booking đã hủy.
        // Không tự hoàn tiền hoặc hoàn voucher.
        Log::warning(
            'VNPAY paid transaction requires manual reconciliation',
            [
                'booking_id' => $booking->id,
                'payment_id' => $payment->id,
                'booking_status' => $booking->status,
            ]
        );

        return 'paid_manual_review';
    }

    private function handleExpired(
        Booking $booking,
        Payment $payment
    ): string {
        // Nếu Booking đã confirmed hoặc completed,
        // cần kiểm tra thủ công, tránh hủy nhầm lịch.
        if (
            !in_array(
                $booking->status,
                ['pending', 'cancelled'],
                true
            )
        ) {
            Log::warning(
                'VNPAY expired payment has unexpected booking status',
                [
                    'booking_id' => $booking->id,
                    'payment_id' => $payment->id,
                    'booking_status' => $booking->status,
                ]
            );

            return 'unresolved';
        }

        // Không hủy nếu Booking còn giao dịch khác
        // có khả năng đã nhận tiền.
        $otherActivePayment = Payment::where(
                'booking_id',
                $booking->id
            )
            ->where('id', '!=', $payment->id)
            ->whereIn('status', ['pending', 'paid'])
            ->exists();

        if ($otherActivePayment) {
            Log::warning(
                'VNPAY reconciliation found another active payment',
                [
                    'booking_id' => $booking->id,
                    'payment_id' => $payment->id,
                ]
            );

            return 'unresolved';
        }

        $payment->update([
            'status' => 'expired',
        ]);

        // Chỉ hoàn voucher khi Booking chuyển
        // từ pending sang cancelled.
        if ($booking->status === 'pending') {
            $this->releaseVoucher($booking);

            $booking->update([
                'status' => 'cancelled',
                'expires_at' => null,
            ]);
        }

        Log::info('VNPAY expired payment reconciled', [
            'booking_id' => $booking->id,
            'payment_id' => $payment->id,
        ]);

        return 'expired';
    }

    private function releaseVoucher(
        Booking $booking
    ): void {
        if ($booking->voucher_id === null) {
            return;
        }

        $voucher = Voucher::lockForUpdate()
            ->find($booking->voucher_id);

        if ($voucher && $voucher->used_count > 0) {
            $voucher->decrement('used_count');
        }
    }
}

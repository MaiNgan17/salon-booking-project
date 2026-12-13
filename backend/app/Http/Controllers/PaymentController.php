<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\Voucher;
use App\Services\VnpayService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class PaymentController extends Controller
{
    // 1. Lấy thông tin thanh toán
    public function checkout(Request $request, $id)
    {
        $booking = Booking::with([
            'salon',
            'stylist',
            'services',
            'voucher',
            'payments',
        ])
            ->where('user_id', $request->user()->id)
            ->findOrFail($id);

        return response()->json([
            'booking' => $booking,
            'payment_methods' => ['cash', 'vnpay'],
            'vnpay_available' => app(
                VnpayService::class
            )->isConfigured(),
            'hold_minutes' => config(
                'vnpay.hold_minutes',
                30
            ),
            'csrf_token' => csrf_token(),
        ]);
    }

    // 2. Chọn thanh toán tiền mặt
    public function createCashPayment(
        Request $request,
        $id
    ) {
        return DB::transaction(function () use (
            $request,
            $id
        ) {
            $booking = Booking::where(
                    'user_id',
                    $request->user()->id
                )
                ->lockForUpdate()
                ->findOrFail($id);

            $this->validateBooking($booking);

            $existing = Payment::where(
                    'booking_id',
                    $booking->id
                )
                ->lockForUpdate()
                ->first();

            if ($existing) {
                if (
                    $existing->method === 'cash' &&
                    $existing->status === 'pending'
                ) {
                    return response()->json([
                        'message' => 'Đã chọn thanh toán tiền mặt.',
                        'booking' => $booking,
                        'payment' => $existing,
                    ]);
                }

                throw ValidationException::withMessages([
                    'payment_method' =>
                        'Lịch hẹn đã có giao dịch thanh toán.',
                ]);
            }

            $payment = Payment::create([
                'booking_id' => $booking->id,
                'method' => 'cash',
                'payment_method' => 'cash',
                'amount' => $booking->total_price,
                'status' => 'pending',
                'expires_at' => null,
            ]);

            $booking->update([
                'expires_at' => null,
            ]);

            return response()->json([
                'message' => 'Đã chọn thanh toán tại salon.',
                'booking' => $booking->fresh(),
                'payment' => $payment,
            ], 201);

        }, 3);
    }

    // 3. Tạo giao dịch VNPAY
    public function createVnpayPayment(
        Request $request,
        $id,
        VnpayService $vnpay
    ) {
        return DB::transaction(function () use (
            $request,
            $id,
            $vnpay
        ) {
            $booking = Booking::where(
                    'user_id',
                    $request->user()->id
                )
                ->lockForUpdate()
                ->findOrFail($id);

            $this->validateBooking($booking);

            $existing = Payment::where(
                    'booking_id',
                    $booking->id
                )
                ->lockForUpdate()
                ->first();

            // Không tạo giao dịch trùng
            if ($existing) {
                if (
                    $existing->method === 'vnpay' &&
                    $existing->status === 'pending' &&
                    $existing->expires_at !== null &&
                    $existing->expires_at->gt(now()) &&
                    filled($existing->checkout_url)
                ) {
                    return response()->json([
                        'message' => 'Giao dịch đang chờ thanh toán.',
                        'booking_id' => $booking->id,
                        'payment_id' => $existing->id,
                        'order_code' => $existing->order_code,
                        'amount' => $existing->amount,
                        'status' => $existing->status,
                        'checkout_url' => $existing->checkout_url,
                        'expires_at' => $existing->expires_at,
                    ]);
                }

                throw ValidationException::withMessages([
                    'payment_method' =>
                        'Lịch hẹn đã có giao dịch thanh toán.',
                ]);
            }

            // Lấy số tiền thật từ database
            $amount = (float) $booking->total_price;

            if (
                $amount <= 0 ||
                $amount !== floor($amount)
            ) {
                throw ValidationException::withMessages([
                    'amount' => 'Số tiền thanh toán không hợp lệ.',
                ]);
            }

            // Giữ slot tối đa 30 phút
            $expiresAt = $booking->expires_at
                ?? now()->addMinutes(
                    config('vnpay.hold_minutes', 30)
                );

            $bookingTime = Carbon::parse(
                $booking->booking_date->format('Y-m-d')
                    . ' ' . $booking->start_time,
                'Asia/Ho_Chi_Minh'
            );

            if ($expiresAt->gte($bookingTime)) {
                throw ValidationException::withMessages([
                    'booking_date' =>
                        'Không đủ thời gian thực hiện thanh toán online.',
                ]);
            }

            // Tạo payment trong database
            $payment = Payment::create([
                'booking_id' => $booking->id,
                'method' => 'vnpay',
                'payment_method' => 'vnpay',
                'amount' => $booking->total_price,
                'status' => 'pending',
                'expires_at' => $expiresAt,
            ]);

            // ID payment dùng làm mã giao dịch
            $orderCode = (string) $payment->id;

            // Tạo URL thanh toán VNPAY
            $checkoutUrl = $vnpay->createPaymentUrl(
                $orderCode,
                (int) $amount,
                'Thanh toan SalonBook ' . $booking->id,
                $request->ip() ?: '127.0.0.1',
                $expiresAt
            );

            $payment->update([
                'order_code' => $orderCode,
                'checkout_url' => $checkoutUrl,
            ]);

            // Cập nhật thời gian giữ slot
            $booking->update([
                'expires_at' => $expiresAt,
            ]);

            return response()->json([
                'message' => 'Tạo giao dịch VNPAY thành công.',
                'booking_id' => $booking->id,
                'payment_id' => $payment->id,
                'order_code' => $orderCode,
                'amount' => $payment->amount,
                'status' => $payment->status,
                'checkout_url' => $checkoutUrl,
                'expires_at' => $expiresAt,
            ], 201);

        }, 3);
    }

    // 4. Kiểm tra booking trước khi thanh toán
    private function validateBooking(
        Booking $booking
    ): void {
        if ($booking->status !== 'pending') {
            throw ValidationException::withMessages([
                'booking' =>
                    'Lịch hẹn không ở trạng thái chờ xử lý.',
            ]);
        }

        if (
            $booking->expires_at !== null &&
            $booking->expires_at->lte(now())
        ) {
            throw ValidationException::withMessages([
                'booking' =>
                    'Lịch hẹn đã hết thời gian giữ chỗ.',
            ]);
        }

        $bookingTime = Carbon::parse(
            $booking->booking_date->format('Y-m-d')
                . ' ' . $booking->start_time,
            'Asia/Ho_Chi_Minh'
        );

        if ($bookingTime->lte(
            now('Asia/Ho_Chi_Minh')
        )) {
            throw ValidationException::withMessages([
                'booking' =>
                    'Lịch hẹn đã quá thời gian thực hiện.',
            ]);
        }
    }

    // 5. Kiểm tra dữ liệu callback
    private function validCallback(
        array $data,
        VnpayService $vnpay
    ): bool {
        if (!$vnpay->verifySignature($data)) {
            return false;
        }

        if (
            ($data['vnp_TmnCode'] ?? null)
                !== config('vnpay.tmn_code')
        ) {
            return false;
        }

        $orderCode = $data['vnp_TxnRef'] ?? '';
        $amount = $data['vnp_Amount'] ?? '';

        return is_string($orderCode)
            && preg_match('/^[1-9]\d{0,17}$/', $orderCode)
            && is_string($amount)
            && ctype_digit($amount);
    }

    // 6. Kiểm tra số tiền callback
    private function amountMatches(
        Payment $payment,
        array $data
    ): bool {
        $expected = (int) round(
            (float) $payment->amount * 100
        );

        return (int) $data['vnp_Amount'] === $expected;
    }

    // 7. Return URL: chỉ hiển thị kết quả
    public function vnpayReturn(
        Request $request,
        VnpayService $vnpay
    ) {
        $data = $request->query();

        if (!$this->validCallback($data, $vnpay)) {
            return response()->json([
                'message' => 'Chữ ký giao dịch không hợp lệ.',
            ], 400);
        }

        $payment = Payment::where(
                'order_code',
                $data['vnp_TxnRef']
            )
            ->where('method', 'vnpay')
            ->first();

        if (!$payment) {
            return response()->json([
                'message' => 'Không tìm thấy giao dịch.',
            ], 404);
        }

        if (!$this->amountMatches($payment, $data)) {
            return response()->json([
                'message' => 'Số tiền giao dịch không hợp lệ.',
            ], 400);
        }

               $gatewaySuccess =
            ($data['vnp_ResponseCode'] ?? '') === '00'
            && ($data['vnp_TransactionStatus'] ?? '') === '00';

        // Redirect browser to the booking result page.
        // Return URL must not update payment status.
        if (!$request->expectsJson()) {
            return redirect()->to(
                '/booking-result.html?' . http_build_query([
                    'booking_id' => $payment->booking_id,
                    'method' => 'vnpay',
                ])
            );
        }

        return response()->json([
            'message' => $payment->status === 'paid'
                ? 'Thanh toán thành công.'
                : (
                    $gatewaySuccess
                        ? 'Đang chờ hệ thống xác nhận thanh toán.'
                        : 'Giao dịch không thành công hoặc đã hủy.'
                ),
            'booking_id' => $payment->booking_id,
            'payment_id' => $payment->id,
            'payment_status' => $payment->status,
            'response_code' =>
                $data['vnp_ResponseCode'] ?? null,
            'transaction_status' =>
                $data['vnp_TransactionStatus'] ?? null,
            'gateway_success' => $gatewaySuccess,
        ]);
    }

    // 8. IPN: xác thực và cập nhật giao dịch
    public function vnpayIpn(
        Request $request,
        VnpayService $vnpay
    ) {
        $data = $request->query();

        if (!$this->validCallback($data, $vnpay)) {
            return $this->ipnResponse(
                '97',
                'Invalid signature or data'
            );
        }

        try {
            return DB::transaction(function () use ($data) {

                $reference = Payment::where(
                        'order_code',
                        $data['vnp_TxnRef']
                    )
                    ->where('method', 'vnpay')
                    ->first();

                if (!$reference) {
                    return $this->ipnResponse(
                        '01',
                        'Order not found'
                    );
                }

                // Luôn khóa booking trước payment
                $booking = Booking::lockForUpdate()
                    ->findOrFail($reference->booking_id);

                $payment = Payment::lockForUpdate()
                    ->findOrFail($reference->id);

                if (!$this->amountMatches($payment, $data)) {
                    return $this->ipnResponse(
                        '04',
                        'Invalid amount'
                    );
                }

                // Chống callback xử lý nhiều lần
                if ($payment->status === 'paid') {
                    return $this->ipnResponse(
                        '02',
                        'Order already confirmed'
                    );
                }

                $responseCode =
                    $data['vnp_ResponseCode'] ?? '';

                $transactionStatus =
                    $data['vnp_TransactionStatus'] ?? '';

                $success = $responseCode === '00'
                    && $transactionStatus === '00';

                // NG13 - Share successful payment processing
                // with QueryDR while holding the same DB locks.
                if ($success) {
                    $result = app(
                        \App\Services\PaymentReconciliationService::class
                    )->handleSuccess(
                        $booking,
                        $payment,
                        $data
                    );

                    if (!in_array(
                        $result,
                        ['paid_confirmed', 'paid_manual_review'],
                        true
                    )) {
                        return $this->ipnResponse(
                            '99',
                            'Transaction requires verification'
                        );
                    }

                    return $this->ipnResponse(
                        '00',
                        'Confirm success'
                    );
                }


                // Không kết luận thất bại khi giao dịch
                // vẫn đang xử lý hoặc chưa rõ kết quả
                if (
                    $transactionStatus !== '02'
                    || $responseCode === ''
                    || $responseCode === '00'
                ) {
                    Log::warning(
                        'VNPAY transaction requires status verification',
                        [
                            'payment_id' => $payment->id,
                            'transaction_status' => $transactionStatus,
                        ]
                    );

                    return $this->ipnResponse(
                        '99',
                        'Transaction requires verification'
                    );
                }

                if ($payment->status !== 'pending') {
                    return $this->ipnResponse(
                        '02',
                        'Order already processed'
                    );
                }

                // NG13 - Do not cancel an inconsistent booking.
                if (!in_array(
                    $booking->status,
                    ['pending', 'cancelled'],
                    true
                )) {
                    Log::warning(
                        'VNPAY IPN unexpected booking status',
                        [
                            'booking_id' => $booking->id,
                            'payment_id' => $payment->id,
                            'booking_status' => $booking->status,
                        ]
                    );

                    return $this->ipnResponse(
                        '99',
                        'Booking requires verification'
                    );
                }

                $otherActivePayment = Payment::where(
                        'booking_id',
                        $booking->id
                    )
                    ->where('id', '!=', $payment->id)
                    ->whereIn('status', ['pending', 'paid'])
                    ->exists();

                if ($otherActivePayment) {
                    Log::warning(
                        'VNPAY IPN found another active payment',
                        [
                            'booking_id' => $booking->id,
                            'payment_id' => $payment->id,
                        ]
                    );

                    return $this->ipnResponse(
                        '99',
                        'Booking requires verification'
                    );
                }


                // Giao dịch thất bại hoặc khách hủy
                $payment->update([
                    'status' => $responseCode === '24'
                        ? 'cancelled'
                        : 'failed',
                    'transaction_ref' =>
                        $data['vnp_TransactionNo'] ?? null,
                ]);

                // Hủy booking và hoàn voucher
                if ($booking->status === 'pending') {

                    $this->releaseVoucher($booking);

                    $booking->update([
                        'status' => 'cancelled',
                        'expires_at' => null,
                    ]);
                }

                return $this->ipnResponse(
                    '00',
                    'Confirm success'
                );

            }, 3);

        } catch (\Throwable $e) {

            report($e);

            return $this->ipnResponse(
                '99',
                'Unknown error'
            );
        }
    }

    // 9. Hoàn lại lượt sử dụng voucher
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

    // 10. Phản hồi IPN theo định dạng VNPAY
    private function ipnResponse(
        string $code,
        string $message
    ) {
        return response()->json([
            'RspCode' => $code,
            'Message' => $message,
        ]);
    }
}

<?php

namespace App\Services;

use App\Models\Payment;
use Carbon\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class VnpayService
{
    public function isConfigured(): bool
    {
        return filled(config('vnpay.tmn_code'))
            && filled(config('vnpay.hash_secret'))
            && filled(config('vnpay.url'))
            && filled(config('vnpay.return_url'));
    }

    private function sign(array $data): string
    {
        ksort($data, SORT_STRING);

        $query = http_build_query(
            $data,
            '',
            '&',
            PHP_QUERY_RFC1738
        );

        return hash_hmac(
            'sha512',
            $query,
            config('vnpay.hash_secret')
        );
    }

    public function createPaymentUrl(
        string $orderCode,
        int $amount,
        string $description,
        string $ipAddress,
        \DateTimeInterface $expiresAt
    ): string {

        if (!$this->isConfigured()) {
            throw ValidationException::withMessages([
                'payment_method' =>
                    'VNPAY chưa được cấu hình.',
            ]);
        }

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' =>
                    'Số tiền thanh toán không hợp lệ.',
            ]);
        }

        $now = now(config('vnpay.timezone'));

        $data = [
            'vnp_Version' => config('vnpay.version'),
            'vnp_Command' => 'pay',
            'vnp_TmnCode' => config('vnpay.tmn_code'),
            'vnp_Amount' => $amount * 100,
            'vnp_CurrCode' => config('vnpay.currency'),
            'vnp_TxnRef' => $orderCode,
            'vnp_OrderInfo' => $description,
            'vnp_OrderType' => 'other',
            'vnp_Locale' => config('vnpay.locale'),
            'vnp_ReturnUrl' => config('vnpay.return_url'),
            'vnp_IpAddr' => $ipAddress,
            'vnp_CreateDate' => $now->format('YmdHis'),
            'vnp_ExpireDate' => Carbon::instance($expiresAt)
                ->setTimezone(config('vnpay.timezone'))
                ->format('YmdHis'),
        ];

        ksort($data, SORT_STRING);

        $signature = $this->sign($data);

        return config('vnpay.url')
            . '?'
            . http_build_query(
                $data,
                '',
                '&',
                PHP_QUERY_RFC1738
            )
            . '&vnp_SecureHash='
            . $signature;
    }

    public function verifySignature(array $data): bool
    {
        if (!$this->isConfigured()) {
            return false;
        }

        $signature = $data['vnp_SecureHash'] ?? '';

        if (!is_string($signature) || $signature === '') {
            return false;
        }

        unset(
            $data['vnp_SecureHash'],
            $data['vnp_SecureHashType']
        );

        $data = array_filter(
            $data,
            fn ($key) => str_starts_with(
                (string) $key,
                'vnp_'
            ),
            ARRAY_FILTER_USE_KEY
        );

        foreach ($data as $value) {
            if (!is_scalar($value)) {
                return false;
            }
        }

        return hash_equals(
            $this->sign($data),
            $signature
        );
    }

    // ==================================================
    // NG13 - VNPAY QUERYDR
    // ==================================================

    public function isQueryConfigured(): bool
    {
        return $this->isConfigured()
            && filled(config('vnpay.query_url'))
            && filled(config('vnpay.query_ip'))
            && (int) config('vnpay.query_timeout', 15) > 0;
    }

    // Tạo chữ ký QueryDR theo đúng thứ tự trường.
    private function signQuery(
        array $data,
        array $fields
    ): string {
        $values = [];

        foreach ($fields as $field) {
            $value = $data[$field] ?? '';

            if (!is_scalar($value)) {
                throw new RuntimeException(
                    'Invalid VNPAY query field: '.$field
                );
            }

            $values[] = (string) $value;
        }

        return hash_hmac(
            'sha512',
            implode('|', $values),
            config('vnpay.hash_secret')
        );
    }

    // Lấy thời điểm khởi tạo từ URL thanh toán gốc.
    // Không suy đoán từ payment.created_at.
    public function getTransactionDate(
        Payment $payment
    ): string {

        if (
            $payment->method !== 'vnpay'
            || empty($payment->checkout_url)
            || empty($payment->order_code)
        ) {
            throw new RuntimeException(
                'Payment không có thông tin VNPAY hợp lệ.'
            );
        }

        $query = parse_url(
            $payment->checkout_url,
            PHP_URL_QUERY
        );

        if (!is_string($query) || $query === '') {
            throw new RuntimeException(
                'Không tìm thấy tham số giao dịch VNPAY.'
            );
        }

        parse_str($query, $data);

        if (!$this->verifySignature($data)) {
            throw new RuntimeException(
                'URL thanh toán gốc không có chữ ký hợp lệ.'
            );
        }

        if (
            ($data['vnp_TmnCode'] ?? null)
                !== config('vnpay.tmn_code')
            || (string) ($data['vnp_TxnRef'] ?? '')
                !== (string) $payment->order_code
            || ($data['vnp_Command'] ?? null) !== 'pay'
        ) {
            throw new RuntimeException(
                'Thông tin giao dịch VNPAY không khớp.'
            );
        }

        $amount = $data['vnp_Amount'] ?? '';

        if (
            !is_string($amount)
            || !ctype_digit($amount)
            || (int) $amount !==
                (int) round((float) $payment->amount * 100)
        ) {
            throw new RuntimeException(
                'Số tiền giao dịch gốc không khớp.'
            );
        }

        $date = $data['vnp_CreateDate'] ?? null;

        if (
            !is_string($date)
            || !preg_match('/^\d{14}$/', $date)
        ) {
            throw new RuntimeException(
                'Thiếu vnp_CreateDate hợp lệ.'
            );
        }

        return $date;
    }

    // Tạo request QueryDR.
    public function buildQueryRequest(
        Payment $payment
    ): array {

        if (!$this->isQueryConfigured()) {
            throw new RuntimeException(
                'VNPAY QueryDR chưa được cấu hình.'
            );
        }

        $data = [
            'vnp_RequestId' => Str::random(32),
            'vnp_Version' => config('vnpay.version'),
            'vnp_Command' => 'querydr',
            'vnp_TmnCode' => config('vnpay.tmn_code'),
            'vnp_TxnRef' => (string) $payment->order_code,
            'vnp_OrderInfo' =>
                'Truy van giao dich '.$payment->order_code,
            'vnp_TransactionDate' =>
                $this->getTransactionDate($payment),
            'vnp_CreateDate' =>
                now(config('vnpay.timezone'))->format('YmdHis'),
            'vnp_IpAddr' => config('vnpay.query_ip'),
        ];

        $data['vnp_SecureHash'] = $this->signQuery(
            $data,
            [
                'vnp_RequestId',
                'vnp_Version',
                'vnp_Command',
                'vnp_TmnCode',
                'vnp_TxnRef',
                'vnp_TransactionDate',
                'vnp_CreateDate',
                'vnp_IpAddr',
                'vnp_OrderInfo',
            ]
        );

        return $data;
    }

    // Xác thực chữ ký phản hồi QueryDR.
    public function verifyQueryResponse(
        array $data
    ): bool {

        if (!$this->isQueryConfigured()) {
            return false;
        }

        $signature = $data['vnp_SecureHash'] ?? '';

        if (
            !is_string($signature)
            || !preg_match('/^[a-fA-F0-9]{128}$/', $signature)
        ) {
            return false;
        }

        try {
            $expected = $this->signQuery(
                $data,
                [
                    'vnp_ResponseId',
                    'vnp_Command',
                    'vnp_ResponseCode',
                    'vnp_Message',
                    'vnp_TmnCode',
                    'vnp_TxnRef',
                    'vnp_Amount',
                    'vnp_BankCode',
                    'vnp_PayDate',
                    'vnp_TransactionNo',
                    'vnp_TransactionType',
                    'vnp_TransactionStatus',
                    'vnp_OrderInfo',
                    'vnp_PromotionCode',
                    'vnp_PromotionAmount',
                ]
            );

            return hash_equals(
                $expected,
                strtolower($signature)
            );

        } catch (\Throwable $e) {
            return false;
        }
    }

    // Gửi yêu cầu truy vấn tới VNPAY.
    // Hàm này chỉ đọc trạng thái, không cập nhật database.
    public function queryTransaction(
        Payment $payment
    ): array {

        $request = $this->buildQueryRequest($payment);

        $response = Http::acceptJson()
            ->asJson()
            ->connectTimeout(5)
            ->timeout(
                (int) config('vnpay.query_timeout', 15)
            )
            ->withOptions([
                'allow_redirects' => false,
            ])
            ->post(
                config('vnpay.query_url'),
                $request
            )
            ->throw()
            ->json();

        if (!is_array($response)) {
            throw new RuntimeException(
                'Phản hồi QueryDR không hợp lệ.'
            );
        }

        if (!$this->verifyQueryResponse($response)) {
            throw new RuntimeException(
                'Chữ ký phản hồi QueryDR không hợp lệ.'
            );
        }

        if (
            ($response['vnp_Command'] ?? null) !== 'querydr'
            || ($response['vnp_TmnCode'] ?? null)
                !== config('vnpay.tmn_code')
            || (string) ($response['vnp_TxnRef'] ?? '')
                !== (string) $payment->order_code
        ) {
            throw new RuntimeException(
                'Phản hồi QueryDR không khớp giao dịch.'
            );
        }

        // Chỉ kiểm tra số tiền khi truy vấn thành công.
        if (
            (string) ($response['vnp_ResponseCode'] ?? '')
                === '00'
        ) {
            $amount = (string) ($response['vnp_Amount'] ?? '');

            if (
                !ctype_digit($amount)
                || (int) $amount !==
                    (int) round((float) $payment->amount * 100)
            ) {
                throw new RuntimeException(
                    'Số tiền phản hồi QueryDR không khớp.'
                );
            }
        }

        return $response;
    }
}

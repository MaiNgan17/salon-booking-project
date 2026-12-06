<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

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
            'vnp_ExpireDate' => \Carbon\Carbon::instance($expiresAt)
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
}

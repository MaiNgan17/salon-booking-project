<?php

namespace Tests\Unit;

use App\Models\Payment;
use App\Services\VnpayService;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class VnpayQueryServiceTest extends TestCase
{
    private VnpayService $service;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'vnpay.tmn_code' => 'TESTCODE',
            'vnpay.hash_secret' => 'ng13-test-secret',
            'vnpay.url' => 'https://example.test/pay',
            'vnpay.return_url' => 'http://localhost/return',
            'vnpay.query_url' => 'https://example.test/query',
            'vnpay.query_ip' => '127.0.0.1',
            'vnpay.query_timeout' => 15,
            'vnpay.version' => '2.1.0',
            'vnpay.currency' => 'VND',
            'vnpay.locale' => 'vn',
            'vnpay.timezone' => 'Asia/Ho_Chi_Minh',
            'vnpay.reconcile_enabled' => false,
        ]);

        Http::preventStrayRequests();

        $this->service = app(VnpayService::class);
    }

    private function makePayment(): Payment
    {
        $url = $this->service->createPaymentUrl(
            '999001',
            550000,
            'NG13 test',
            '127.0.0.1',
            now()->addMinutes(30)
        );

        return new Payment([
            'method' => 'vnpay',
            'payment_method' => 'vnpay',
            'order_code' => 999001,
            'amount' => 550000,
            'status' => 'pending',
            'checkout_url' => $url,
            'expires_at' => now()->addMinutes(30),
        ]);
    }

    private function signedResponse(
        array $overrides = []
    ): array {
        $data = array_replace([
            'vnp_ResponseId' => 'NG13TEST001',
            'vnp_Command' => 'querydr',
            'vnp_ResponseCode' => '00',
            'vnp_Message' => 'Success',
            'vnp_TmnCode' => 'TESTCODE',
            'vnp_TxnRef' => '999001',
            'vnp_Amount' => '55000000',
            'vnp_BankCode' => 'NCB',
            'vnp_PayDate' => '20261207110000',
            'vnp_TransactionNo' => '123456789',
            'vnp_TransactionType' => '01',
            'vnp_TransactionStatus' => '00',
            'vnp_OrderInfo' => 'NG13 test',
            'vnp_PromotionCode' => '',
            'vnp_PromotionAmount' => '',
        ], $overrides);

        $data['vnp_SecureHash'] = hash_hmac(
            'sha512',
            implode('|', array_values($data)),
            'ng13-test-secret'
        );

        return $data;
    }

    public function test_query_is_configured(): void
    {
        $this->assertTrue(
            $this->service->isQueryConfigured()
        );
    }

    public function test_query_request_is_valid(): void
    {
        $payment = $this->makePayment();

        $request = $this->service
            ->buildQueryRequest($payment);

        $this->assertSame(
            'querydr',
            $request['vnp_Command']
        );

        $this->assertSame(
            '999001',
            $request['vnp_TxnRef']
        );

        $this->assertSame(
            'TESTCODE',
            $request['vnp_TmnCode']
        );

        parse_str(
            parse_url(
                $payment->checkout_url,
                PHP_URL_QUERY
            ),
            $original
        );

        $this->assertSame(
            $original['vnp_CreateDate'],
            $request['vnp_TransactionDate']
        );

        $expected = hash_hmac(
            'sha512',
            implode('|', [
                $request['vnp_RequestId'],
                $request['vnp_Version'],
                $request['vnp_Command'],
                $request['vnp_TmnCode'],
                $request['vnp_TxnRef'],
                $request['vnp_TransactionDate'],
                $request['vnp_CreateDate'],
                $request['vnp_IpAddr'],
                $request['vnp_OrderInfo'],
            ]),
            'ng13-test-secret'
        );

        $this->assertSame(
            $expected,
            $request['vnp_SecureHash']
        );
    }

    public function test_valid_response_signature(): void
    {
        $this->assertTrue(
            $this->service->verifyQueryResponse(
                $this->signedResponse()
            )
        );
    }

    public function test_tampered_response_is_rejected(): void
    {
        $response = $this->signedResponse();

        $response['vnp_Amount'] = '100';

        $this->assertFalse(
            $this->service->verifyQueryResponse(
                $response
            )
        );
    }

    public function test_query_success(): void
    {
        Http::fake([
            'https://example.test/query' =>
                Http::response(
                    $this->signedResponse(),
                    200
                ),
        ]);

        $result = $this->service->queryTransaction(
            $this->makePayment()
        );

        $this->assertSame(
            '00',
            $result['vnp_ResponseCode']
        );

        $this->assertSame(
            '00',
            $result['vnp_TransactionStatus']
        );

        Http::assertSentCount(1);
    }

    public function test_wrong_amount_is_rejected(): void
    {
        Http::fake([
            'https://example.test/query' =>
                Http::response(
                    $this->signedResponse([
                        'vnp_Amount' => '100',
                    ]),
                    200
                ),
        ]);

        $this->expectException(
            RuntimeException::class
        );

        $this->expectExceptionMessage(
            'Số tiền phản hồi QueryDR không khớp.'
        );

        $this->service->queryTransaction(
            $this->makePayment()
        );
    }

    public function test_wrong_reference_is_rejected(): void
    {
        Http::fake([
            'https://example.test/query' =>
                Http::response(
                    $this->signedResponse([
                        'vnp_TxnRef' => '999002',
                    ]),
                    200
                ),
        ]);

        $this->expectException(
            RuntimeException::class
        );

        $this->expectExceptionMessage(
            'Phản hồi QueryDR không khớp giao dịch.'
        );

        $this->service->queryTransaction(
            $this->makePayment()
        );
    }

    public function test_unsigned_seed_url_is_rejected(): void
    {
        $payment = $this->makePayment();

        $payment->checkout_url =
            'https://example.test/pay?vnp_TxnRef=999001';

        $this->expectException(
            RuntimeException::class
        );

        $this->service->buildQueryRequest($payment);
    }

    public function test_invalid_signature_is_rejected(): void
    {
        $response = $this->signedResponse();

        $response['vnp_SecureHash'] =
            str_repeat('0', 128);

        Http::fake([
            'https://example.test/query' =>
                Http::response($response, 200),
        ]);

        $this->expectException(
            RuntimeException::class
        );

        $this->expectExceptionMessage(
            'Chữ ký phản hồi QueryDR không hợp lệ.'
        );

        $this->service->queryTransaction(
            $this->makePayment()
        );
    }
}

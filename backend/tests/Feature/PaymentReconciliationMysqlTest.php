<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\Salon;
use App\Models\User;
use App\Models\Voucher;
use App\Services\PaymentReconciliationService;
use App\Services\VnpayService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class PaymentReconciliationMysqlTest extends TestCase
{
    private Booking $booking;
    private Payment $payment;
    private Voucher $voucher;

    protected function setUp(): void
    {
        parent::setUp();

        // SAFETY: MySQL NG13 isolated test database only.
        if (!app()->environment('testing')) {
            throw new RuntimeException('Testing environment required.');
        }
        if (getenv('NG13_MYSQL_TEST') !== '1') {
            $this->markTestSkipped('MySQL NG13 test is opt-in.');
        }
        if (
            config('database.default') !== 'mysql'
            || config('database.connections.mysql.database') !== 'salonbook_ng13_test'
            || filled(config('database.connections.mysql.url'))
            || !in_array(config('database.connections.mysql.host'), ['127.0.0.1', 'localhost'], true)
            || config('session.driver') !== 'array'
            || config('cache.default') !== 'array'
        ) {
            throw new RuntimeException('Unsafe MySQL test configuration.');
        }
        if (
            DB::connection()->getDriverName() !== 'mysql'
            || DB::selectOne('SELECT DATABASE() AS db')->db !== 'salonbook_ng13_test'
        ) {
            throw new RuntimeException('Wrong physical database.');
        }
        Http::preventStrayRequests();
        DB::beginTransaction();
        $this->beforeApplicationDestroyed(function () {
            while (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
        });
        config([
            'vnpay.reconcile_enabled' => true,
            'vnpay.timezone' => 'Asia/Ho_Chi_Minh',
        ]);

        $this->createTestData();
    }

    private function createTestData(): void
    {
        $owner = User::create([
            'full_name' => 'NG13 Test Owner',
            'email' => Str::uuid().'@example.test',
            'password_hash' => Hash::make('test-password'),
            'role' => 'salon_owner',
            'status' => 'active',
        ]);

        $customer = User::create([
            'full_name' => 'NG13 Test Customer',
            'email' => Str::uuid().'@example.test',
            'password_hash' => Hash::make('test-password'),
            'role' => 'customer',
            'status' => 'active',
        ]);

        $salon = Salon::create([
            'owner_id' => $owner->id,
            'name' => 'NG13 Test Salon',
            'address' => 'Test Address',
            'status' => 'active',
        ]);

        $voucherId = DB::table('vouchers')->insertGetId([
            'salon_id' => $salon->id,
            'code' => 'NG13TEST',
            'name' => 'NG13 Test Voucher',
            'discount_type' => 'fixed',
            'discount_value' => 50000,
            'min_order_value' => 0,
            'usage_limit' => 100,
            'used_count' => 3,
            'starts_at' => now()->subDays(7),
            'expires_at' => now()->addDays(7),
            'status' => 'active',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->voucher = Voucher::findOrFail($voucherId);

        $this->booking = Booking::create([
            'user_id' => $customer->id,
            'salon_id' => $salon->id,
            'voucher_id' => $this->voucher->id,
            'booking_date' => now('Asia/Ho_Chi_Minh')
                ->addDays(2)->toDateString(),
            'start_time' => '10:00:00',
            'end_time' => '11:00:00',
            'total_price' => 550000,
            'status' => 'pending',
            'expires_at' => now()->subMinutes(10),
        ]);

        $this->payment = Payment::create([
            'booking_id' => $this->booking->id,
            'method' => 'vnpay',
            'payment_method' => 'vnpay',
            'amount' => 550000,
            'status' => 'pending',
            'order_code' => 999001,
            'checkout_url' => 'https://example.test/payment',
            'expires_at' => now()->subMinutes(10),
        ]);
    }

    private function response(
        array $overrides = []
    ): array {
        return array_replace([
            'vnp_ResponseCode' => '00',
            'vnp_TransactionStatus' => '00',
            'vnp_TransactionType' => '01',
            'vnp_TransactionNo' => '123456789',
            'vnp_PayDate' => now('Asia/Ho_Chi_Minh')
                ->subMinutes(20)
                ->format('YmdHis'),
        ], $overrides);
    }

    private function mockGateway(
        array $response,
        int $times = 1
    ): void {
        $mock = Mockery::mock(VnpayService::class);

        $mock->shouldReceive('queryTransaction')
            ->times($times)
            ->andReturn($response);

        $this->app->instance(
            VnpayService::class,
            $mock
        );
    }

    private function mockNoGatewayCall(): void
    {
        $mock = Mockery::mock(VnpayService::class);

        $mock->shouldReceive('queryTransaction')
            ->never();

        $this->app->instance(
            VnpayService::class,
            $mock
        );
    }

    private function reconcile(): string
    {
        return app(PaymentReconciliationService::class)
            ->reconcile($this->payment->id);
    }

    private function assertUnchanged(): void
    {
        $this->assertSame(
            'pending',
            $this->booking->fresh()->status
        );

        $this->assertSame(
            'pending',
            $this->payment->fresh()->status
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    // T01 - Tắt đối soát
    public function test_disabled_reconciliation(): void
    {
        config(['vnpay.reconcile_enabled' => false]);

        $this->mockNoGatewayCall();

        $this->assertSame('disabled', $this->reconcile());

        $this->assertUnchanged();
    }

    // T02 - Không xử lý tiền mặt
    public function test_cash_payment_is_skipped(): void
    {
        $this->payment->update([
            'method' => 'cash',
            'payment_method' => 'cash',
        ]);

        $this->mockNoGatewayCall();

        $this->assertSame('skipped', $this->reconcile());

        $this->assertUnchanged();
    }

    // T03 - Chưa hết hạn
    public function test_unexpired_payment_is_skipped(): void
    {
        $this->payment->update([
            'expires_at' => now()->addMinutes(20),
        ]);

        $this->mockNoGatewayCall();

        $this->assertSame('skipped', $this->reconcile());

        $this->assertUnchanged();
    }

    // T04 - Payment đã paid
    public function test_paid_payment_is_skipped(): void
    {
        $this->payment->update([
            'status' => 'paid',
            'paid_at' => now()->subMinutes(15),
        ]);

        $this->mockNoGatewayCall();

        $this->assertSame('skipped', $this->reconcile());

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    // T05 - Gateway lỗi
    public function test_gateway_error_keeps_pending(): void
    {
        $mock = Mockery::mock(VnpayService::class);

        $mock->shouldReceive('queryTransaction')
            ->once()
            ->andThrow(
                new RuntimeException('Gateway timeout')
            );

        $this->app->instance(
            VnpayService::class,
            $mock
        );

        $this->assertSame(
            'query_error',
            $this->reconcile()
        );

        $this->assertUnchanged();
    }

    // T06 - Chưa tìm thấy giao dịch
    public function test_unknown_transaction_keeps_pending(): void
    {
        $this->mockGateway(
            $this->response([
                'vnp_ResponseCode' => '91',
            ])
        );

        $this->assertSame(
            'unresolved',
            $this->reconcile()
        );

        $this->assertUnchanged();
    }

    public function test_processing_transaction_keeps_pending(): void
    {
        $this->mockGateway(
            $this->response([
                'vnp_TransactionStatus' => '01',
            ])
        );

        $this->assertSame(
            'unresolved',
            $this->reconcile()
        );

        $this->assertUnchanged();
    }

    // T07 - Gateway xác nhận giao dịch lỗi
    public function test_failed_transaction_expires_booking(): void
    {
        $this->mockGateway(
            $this->response([
                'vnp_TransactionStatus' => '02',
            ])
        );

        $this->assertSame('expired', $this->reconcile());

        $this->assertSame(
            'expired',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'cancelled',
            $this->booking->fresh()->status
        );

        $this->assertNull(
            $this->booking->fresh()->expires_at
        );

        $this->assertEquals(
            2,
            $this->voucher->fresh()->used_count
        );
    }

    // T08 - Không hoàn voucher hai lần
    public function test_repeated_reconciliation_does_not_release_voucher_twice(): void
    {
        $this->mockGateway(
            $this->response([
                'vnp_TransactionStatus' => '02',
            ])
        );

        $this->assertSame('expired', $this->reconcile());

        $this->assertSame('skipped', $this->reconcile());

        $this->assertEquals(
            2,
            $this->voucher->fresh()->used_count
        );
    }

    // T09 - Thanh toán trong thời gian giữ chỗ
    public function test_payment_before_expiry_confirms_booking(): void
    {
        $this->mockGateway($this->response());

        $this->assertSame(
            'paid_confirmed',
            $this->reconcile()
        );

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'confirmed',
            $this->booking->fresh()->status
        );

        $this->assertNotNull(
            $this->payment->fresh()->paid_at
        );

        $this->assertNull(
            $this->booking->fresh()->expires_at
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    // T10 - Thanh toán thành công sau khi hết hạn
    public function test_late_payment_requires_manual_review(): void
    {
        $this->mockGateway(
            $this->response([
                'vnp_PayDate' => now('Asia/Ho_Chi_Minh')
                    ->subMinutes(5)
                    ->format('YmdHis'),
            ])
        );

        $this->assertSame(
            'paid_manual_review',
            $this->reconcile()
        );

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'pending',
            $this->booking->fresh()->status
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    // T11 - Booking đã hủy không được khôi phục
    public function test_cancelled_booking_is_not_restored(): void
    {
        $this->booking->update([
            'status' => 'cancelled',
            'expires_at' => null,
        ]);

        $this->voucher->decrement('used_count');

        $this->mockGateway($this->response());

        $this->assertSame(
            'paid_manual_review',
            $this->reconcile()
        );

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'cancelled',
            $this->booking->fresh()->status
        );

        $this->assertEquals(
            2,
            $this->voucher->fresh()->used_count
        );
    }

    // T12 - Mô phỏng IPN cập nhật trong lúc QueryDR
    public function test_ipn_update_is_not_overwritten(): void
    {
        $mock = Mockery::mock(VnpayService::class);

        $mock->shouldReceive('queryTransaction')
            ->once()
            ->andReturnUsing(function () {
                $this->payment->update([
                    'status' => 'paid',
                    'paid_at' => now(),
                    'transaction_ref' => 'IPN123456',
                ]);

                $this->booking->update([
                    'status' => 'confirmed',
                    'expires_at' => null,
                ]);

                return $this->response([
                    'vnp_TransactionStatus' => '02',
                ]);
            });

        $this->app->instance(
            VnpayService::class,
            $mock
        );

        $this->assertSame('skipped', $this->reconcile());

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'confirmed',
            $this->booking->fresh()->status
        );

        $this->assertSame(
            'IPN123456',
            $this->payment->fresh()->transaction_ref
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    // T13 - Booking có Payment khác
    public function test_other_active_payment_prevents_cancellation(): void
    {
        Payment::create([
            'booking_id' => $this->booking->id,
            'method' => 'cash',
            'payment_method' => 'cash',
            'amount' => 550000,
            'status' => 'pending',
        ]);

        $this->mockGateway(
            $this->response([
                'vnp_TransactionStatus' => '02',
            ])
        );

        $this->assertSame(
            'unresolved',
            $this->reconcile()
        );

        $this->assertUnchanged();
    }

    // T14 - Không tự hủy Booking đã confirmed
    public function test_confirmed_booking_is_not_cancelled(): void
    {
        $this->booking->update([
            'status' => 'confirmed',
        ]);

        $this->mockGateway(
            $this->response([
                'vnp_TransactionStatus' => '02',
            ])
        );

        $this->assertSame(
            'unresolved',
            $this->reconcile()
        );

        $this->assertSame(
            'confirmed',
            $this->booking->fresh()->status
        );

        $this->assertSame(
            'pending',
            $this->payment->fresh()->status
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    public function test_completed_booking_is_not_cancelled(): void
    {
        $this->booking->update([
            'status' => 'completed',
        ]);

        $this->mockGateway(
            $this->response([
                'vnp_TransactionStatus' => '02',
            ])
        );

        $this->assertSame(
            'unresolved',
            $this->reconcile()
        );

        $this->assertSame(
            'completed',
            $this->booking->fresh()->status
        );

        $this->assertSame(
            'pending',
            $this->payment->fresh()->status
        );
    }


    // NG13 - IPN and command integration tests.

    private function signedIpn(array $overrides = []): array
    {
        config([
            'vnpay.tmn_code' => 'TESTCODE',
            'vnpay.hash_secret' => 'ng13-ipn-test-secret',
            'vnpay.url' => 'https://example.test/pay',
            'vnpay.return_url' => 'http://localhost/return',
            'vnpay.timezone' => 'Asia/Ho_Chi_Minh',
        ]);

        $data = array_replace([
            'vnp_TmnCode' => 'TESTCODE',
            'vnp_TxnRef' => (string) $this->payment->order_code,
            'vnp_Amount' => '55000000',
            'vnp_ResponseCode' => '00',
            'vnp_TransactionStatus' => '00',
            'vnp_TransactionNo' => '123456789',
            'vnp_BankCode' => 'NCB',
            'vnp_OrderInfo' => 'NG13 IPN test',
            'vnp_PayDate' => now('Asia/Ho_Chi_Minh')
                ->subMinutes(20)->format('YmdHis'),
        ], $overrides);

        ksort($data, SORT_STRING);

        $data['vnp_SecureHash'] = hash_hmac(
            'sha512',
            http_build_query(
                $data,
                '',
                '&',
                PHP_QUERY_RFC1738
            ),
            'ng13-ipn-test-secret'
        );

        return $data;
    }

    private function sendIpn(array $data)
    {
        return $this->getJson(
            route('payments.vnpay.ipn')
            .'?'.http_build_query(
                $data,
                '',
                '&',
                PHP_QUERY_RFC1738
            )
        );
    }

    public function test_ipn_invalid_signature_returns_97(): void
    {
        $data = $this->signedIpn();
        $data['vnp_SecureHash'] = str_repeat('0', 128);

        $this->sendIpn($data)
            ->assertOk()
            ->assertJsonPath('RspCode', '97');

        $this->assertUnchanged();
    }

    public function test_ipn_wrong_amount_returns_04(): void
    {
        $this->sendIpn($this->signedIpn([
            'vnp_Amount' => '100',
        ]))
            ->assertOk()
            ->assertJsonPath('RspCode', '04');

        $this->assertUnchanged();
    }

    public function test_ipn_unknown_order_returns_01(): void
    {
        $this->sendIpn($this->signedIpn([
            'vnp_TxnRef' => '999999999',
        ]))
            ->assertOk()
            ->assertJsonPath('RspCode', '01');

        $this->assertUnchanged();
    }

    public function test_ipn_duplicate_returns_02(): void
    {
        $data = $this->signedIpn();

        $this->sendIpn($data)
            ->assertOk()
            ->assertJsonPath('RspCode', '00');

        $paidAt = $this->payment->fresh()->paid_at;

        $this->sendIpn($data)
            ->assertOk()
            ->assertJsonPath('RspCode', '02');

        $this->assertEquals(
            $paidAt,
            $this->payment->fresh()->paid_at
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    public function test_ipn_delayed_callback_confirms_on_time_payment(): void
    {
        // IPN must still work when scheduled reconciliation is disabled.
        config(['vnpay.reconcile_enabled' => false]);

        $data = $this->signedIpn();

        $this->sendIpn($data)
            ->assertOk()
            ->assertJsonPath('RspCode', '00');

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'confirmed',
            $this->booking->fresh()->status
        );

        $expectedPaidAt = \Carbon\Carbon::createFromFormat(
            'YmdHis',
            $data['vnp_PayDate'],
            'Asia/Ho_Chi_Minh'
        )->setTimezone(config('app.timezone'));

        $this->assertEquals(
            $expectedPaidAt->timestamp,
            $this->payment->fresh()->paid_at->timestamp
        );

        $this->assertNull(
            $this->booking->fresh()->expires_at
        );
    }

    public function test_ipn_late_payment_requires_review(): void
    {
        $this->sendIpn($this->signedIpn([
            'vnp_PayDate' => now('Asia/Ho_Chi_Minh')
                ->subMinutes(5)->format('YmdHis'),
        ]))
            ->assertOk()
            ->assertJsonPath('RspCode', '00');

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'pending',
            $this->booking->fresh()->status
        );

        $this->assertEquals(
            3,
            $this->voucher->fresh()->used_count
        );
    }

    public function test_ipn_does_not_restore_cancelled_booking(): void
    {
        $this->booking->update([
            'status' => 'cancelled',
            'expires_at' => null,
        ]);

        $this->payment->update([
            'status' => 'expired',
        ]);

        $this->voucher->decrement('used_count');

        $this->sendIpn($this->signedIpn())
            ->assertOk()
            ->assertJsonPath('RspCode', '00');

        $this->assertSame(
            'paid',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'cancelled',
            $this->booking->fresh()->status
        );

        $this->assertEquals(
            2,
            $this->voucher->fresh()->used_count
        );
    }

    public function test_ipn_invalid_pay_date_is_rejected(): void
    {
        $this->sendIpn($this->signedIpn([
            'vnp_PayDate' => 'invalid',
        ]))
            ->assertOk()
            ->assertJsonPath('RspCode', '99');

        $this->assertUnchanged();
    }

    public function test_ipn_processing_status_keeps_pending(): void
    {
        $this->sendIpn($this->signedIpn([
            'vnp_ResponseCode' => '09',
            'vnp_TransactionStatus' => '01',
        ]))
            ->assertOk()
            ->assertJsonPath('RspCode', '99');

        $this->assertUnchanged();
    }

    public function test_ipn_failure_releases_voucher_only_once(): void
    {
        $data = $this->signedIpn([
            'vnp_ResponseCode' => '24',
            'vnp_TransactionStatus' => '02',
        ]);

        $this->sendIpn($data)
            ->assertOk()
            ->assertJsonPath('RspCode', '00');

        $this->assertSame(
            'cancelled',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'cancelled',
            $this->booking->fresh()->status
        );

        $this->sendIpn($data)
            ->assertOk()
            ->assertJsonPath('RspCode', '02');

        $this->assertEquals(
            2,
            $this->voucher->fresh()->used_count
        );
    }

    public function test_ipn_other_payment_prevents_cancellation(): void
    {
        Payment::create([
            'booking_id' => $this->booking->id,
            'method' => 'cash',
            'payment_method' => 'cash',
            'amount' => 550000,
            'status' => 'pending',
        ]);

        $this->sendIpn($this->signedIpn([
            'vnp_ResponseCode' => '24',
            'vnp_TransactionStatus' => '02',
        ]))
            ->assertOk()
            ->assertJsonPath('RspCode', '99');

        $this->assertUnchanged();
    }

    public function test_return_url_does_not_update_payment(): void
    {
        $data = $this->signedIpn();

        $this->getJson(
            route('payments.vnpay.return')
            .'?'.http_build_query($data)
        )
            ->assertOk()
            ->assertJsonPath('payment_status', 'pending');

        $this->assertUnchanged();
    }

    public function test_reconcile_command_disabled(): void
    {
        config(['vnpay.reconcile_enabled' => false]);

        $this->mockNoGatewayCall();

        $this->artisan('payments:reconcile-vnpay')
            ->expectsOutput('VNPAY reconciliation is disabled.')
            ->assertExitCode(0);

        $this->assertUnchanged();
    }

    public function test_reconcile_command_dry_run(): void
    {
        config(['vnpay.reconcile_enabled' => true]);

        $this->mockNoGatewayCall();

        $this->artisan('payments:reconcile-vnpay', [
            '--dry-run' => true,
        ])
            ->expectsOutput('Eligible VNPAY payments: 1')
            ->expectsOutput(
                'DRY RUN: No gateway requests or database updates.'
            )
            ->assertExitCode(0);

        $this->assertUnchanged();
    }

    public function test_reconcile_command_processes_expired_payment(): void
    {
        $this->mockGateway($this->response([
            'vnp_TransactionStatus' => '02',
        ]));

        $this->artisan('payments:reconcile-vnpay')
            ->expectsOutput('Eligible VNPAY payments: 1')
            ->assertExitCode(0);

        $this->assertSame(
            'expired',
            $this->payment->fresh()->status
        );

        $this->assertSame(
            'cancelled',
            $this->booking->fresh()->status
        );

        $this->assertEquals(
            2,
            $this->voucher->fresh()->used_count
        );
    }

    public function test_reconcile_command_excludes_cash(): void
    {
        $this->payment->update([
            'method' => 'cash',
            'payment_method' => 'cash',
        ]);

        $this->mockNoGatewayCall();

        $this->artisan('payments:reconcile-vnpay', [
            '--dry-run' => true,
        ])
            ->expectsOutput('Eligible VNPAY payments: 0')
            ->assertExitCode(0);

        $this->assertUnchanged();
    }

}

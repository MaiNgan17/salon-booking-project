<?php

namespace Database\Seeders;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class PaymentSeeder extends Seeder
{
    public function run(): void
    {
        $carts = SeedData::json('cart_samples');
        $cartBookings = DB::table('bookings')->orderBy('id')->limit(count($carts))->get();

        foreach ($cartBookings as $i => $booking) {
            $p = $carts[$i]['payment'];
            $created = Carbon::parse($booking->created_at);
            // Dữ liệu mẫu cũ ghi "payos" -> quy về VNPAY (CSDL chỉ cho phép cash | vnpay)
            $method = $p['method'] === 'payos' ? 'vnpay' : $p['method'];
            $isVnpay = $method === 'vnpay';

            $paymentId = DB::table('payments')->insertGetId([
                'booking_id' => $booking->id,
                'method' => $method,
                'payment_method' => $method,
                'amount' => $booking->total_price,
                'status' => $p['status'],
                'order_code' => null,
                // Mã giao dịch phía VNPAY (vnp_TransactionNo) chỉ có khi đã thanh toán
                'transaction_ref' => $isVnpay && $p['status'] === 'paid' ? '14'.$created->format('ymdHi').$booking->id : null,
                'checkout_url' => null,
                'expires_at' => $isVnpay ? $created->copy()->addMinutes(30) : null,
                'paid_at' => $p['status'] === 'paid' ? $created->copy()->addMinutes(5) : null,
                'created_at' => $created,
                'updated_at' => $created,
            ]);

            // Giống PaymentController: id của payment dùng làm vnp_TxnRef (order_code)
            if ($isVnpay) {
                DB::table('payments')->where('id', $paymentId)->update([
                    'order_code' => $paymentId,
                    'checkout_url' => 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef='.$paymentId,
                ]);
            }
        }

        $completed = DB::table('bookings')->where('status', 'completed')->get();
        DB::table('payments')->insert($completed->map(function ($b) {
            $paidAt = Carbon::parse($b->booking_date.' '.$b->end_time);
            return [
                'booking_id' => $b->id,
                'method' => 'cash',
                'payment_method' => 'cash',
                'amount' => $b->total_price,
                'status' => 'paid',
                'order_code' => null,
                'transaction_ref' => null,
                'checkout_url' => null,
                'expires_at' => null,
                'paid_at' => $paidAt,
                'created_at' => $paidAt,
                'updated_at' => $paidAt,
            ];
        })->all());
    }
}

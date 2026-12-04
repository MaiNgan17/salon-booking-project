<?php

namespace Database\Seeders;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Tạo giao dịch thanh toán cho lịch hẹn mẫu:
 *  - Lịch từ giỏ dịch vụ: theo khai báo payment trong cart_samples.json (cash / payos, nhiều trạng thái).
 *  - Lịch đã hoàn thành (gắn với đánh giá): thanh toán tiền mặt tại salon, trạng thái paid.
 * Số tiền luôn lấy từ bookings.total_price (đã trừ voucher), không nhập tay.
 */
class PaymentSeeder extends Seeder
{
    public function run(): void
    {
        $carts = SeedData::json('cart_samples');
        // BookingSeeder tạo lịch theo đúng thứ tự cart_samples -> ghép theo thứ tự id
        $cartBookings = DB::table('bookings')->orderBy('id')->limit(count($carts))->get();

        foreach ($cartBookings as $i => $booking) {
            $p = $carts[$i]['payment'];
            $created = Carbon::parse($booking->created_at);
            $isPayos = $p['method'] === 'payos';

            DB::table('payments')->insert([
                'booking_id' => $booking->id,
                'method' => $p['method'],
                'amount' => $booking->total_price,
                'status' => $p['status'],
                // Mã đơn PayOS dạng số, duy nhất: yyMMdd + id lịch hẹn
                'order_code' => $isPayos ? (int) ($created->format('ymd').str_pad($booking->id, 4, '0', STR_PAD_LEFT)) : null,
                'transaction_ref' => $p['status'] === 'paid' ? 'FT'.$created->format('ymdHis').$booking->id : null,
                'checkout_url' => $isPayos ? 'https://pay.payos.vn/web/demo-'.$booking->id : null,
                'expires_at' => $isPayos ? $created->copy()->addMinutes(30) : null,   // giữ slot 30 phút
                'paid_at' => $p['status'] === 'paid' ? $created->copy()->addMinutes(5) : null,
                'created_at' => $created,
                'updated_at' => $created,
            ]);
        }

        // Lịch đã hoàn thành: khách trả tiền mặt tại quầy khi xong dịch vụ
        $completed = DB::table('bookings')->where('status', 'completed')->get();
        DB::table('payments')->insert($completed->map(function ($b) {
            $paidAt = Carbon::parse($b->booking_date.' '.$b->end_time);

            return [
                'booking_id' => $b->id,
                'method' => 'cash',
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

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Validation\ValidationException;

class Voucher extends Model
{
    protected $table = 'vouchers';

    protected $fillable = [
        'salon_id',
        'code',
        'name',
        'discount_type',
        'discount_value',
        'max_discount',
        'min_order_value',
        'usage_limit',
        'used_count',
        'starts_at',
        'expires_at',
        'start_date',
        'end_date',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'discount_value' => 'decimal:2',
            'max_discount' => 'decimal:2',
            'min_order_value' => 'decimal:2',
            'usage_limit' => 'integer',
            'used_count' => 'integer',
            'starts_at' => 'datetime',
            'expires_at' => 'datetime',
            'start_date' => 'datetime',
            'end_date' => 'datetime',
        ];
    }

    // 1. Salon áp dụng voucher
    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    // 2. Các lịch hẹn sử dụng voucher
    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'voucher_id');
    }

    // 3. Kiểm tra điều kiện sử dụng voucher
    public function validateForBooking(
        int $salonId,
        float $orderTotal
    ): void {
        $now = now();

        // Kiểm tra trạng thái
        if ($this->status !== 'active') {
            throw ValidationException::withMessages([
                'voucher_code' => 'Voucher đang bị tạm ngưng.'
            ]);
        }

        // Kiểm tra thời gian bắt đầu
        if (!$this->starts_at || $now->lt($this->starts_at)) {
            throw ValidationException::withMessages([
                'voucher_code' => 'Voucher chưa đến thời gian sử dụng.'
            ]);
        }

        // Kiểm tra thời gian hết hạn
        if (!$this->expires_at || $now->gte($this->expires_at)) {
            throw ValidationException::withMessages([
                'voucher_code' => 'Voucher đã hết hạn.'
            ]);
        }

        // Kiểm tra salon áp dụng
        if (
            $this->salon_id !== null &&
            (int) $this->salon_id !== $salonId
        ) {
            throw ValidationException::withMessages([
                'voucher_code' => 'Voucher không áp dụng cho salon này.'
            ]);
        }

        // Kiểm tra giá trị đơn hàng
        if (
            $orderTotal < 0 ||
            $orderTotal < (float) $this->min_order_value
        ) {
            throw ValidationException::withMessages([
                'voucher_code' => 'Đơn hàng chưa đạt giá trị tối thiểu.'
            ]);
        }

        // Kiểm tra số lượt sử dụng
        if (
            $this->usage_limit !== null &&
            $this->used_count >= $this->usage_limit
        ) {
            throw ValidationException::withMessages([
                'voucher_code' => 'Voucher đã hết lượt sử dụng.'
            ]);
        }
    }

    // 4. Tính số tiền được giảm
    public function calculateDiscount(float $orderTotal): float
    {
        $orderTotal = max(0, $orderTotal);

        if ($this->discount_type === 'percent') {
            $discount = $orderTotal
                * (float) $this->discount_value / 100;
        } elseif ($this->discount_type === 'fixed') {
            $discount = (float) $this->discount_value;
        } else {
            throw ValidationException::withMessages([
                'voucher_code' => 'Loại voucher không hợp lệ.'
            ]);
        }

        // Áp dụng mức giảm tối đa nếu có
        if ($this->max_discount !== null) {
            $discount = min(
                $discount,
                (float) $this->max_discount
            );
        }

        // Không được giảm quá tổng giá trị đơn hàng
        return round(
            max(0, min($discount, $orderTotal)),
            2
        );
    }

    // 5. Tính số tiền khách phải thanh toán
    public function calculateFinalPrice(float $orderTotal): float
    {
        return round(
            max(
                0,
                $orderTotal - $this->calculateDiscount($orderTotal)
            ),
            2
        );
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Voucher extends Model
{
    /**
     * Khớp với migration create_vouchers_table.
     */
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
        ];
    }

    /**
     * Voucher riêng của một salon; NULL = voucher toàn sàn.
     * FK: vouchers.salon_id -> salons.id
     */
    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    /**
     * Các lịch hẹn đã áp dụng voucher.
     * FK: bookings.voucher_id
     */
    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'voucher_id');
    }
}

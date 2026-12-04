<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    /**
     * Khớp với migration create_payments_table.
     */
    protected $fillable = [
        'booking_id',
        'method',
        'amount',
        'status',
        'order_code',
        'transaction_ref',
        'checkout_url',
        'expires_at',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'order_code' => 'integer',
            'expires_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    /**
     * Mỗi giao dịch thuộc về một lịch hẹn.
     * FK: payments.booking_id -> bookings.id (RESTRICT)
     */
    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }
}

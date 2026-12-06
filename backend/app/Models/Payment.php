
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $table = 'payments';

    protected $fillable = [
        'booking_id',
        'order_code',
        'amount',
        'method',
        'status',
        'transaction_ref',
        'checkout_url',
        'expires_at',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'order_code' => 'integer',
            'amount' => 'decimal:2',
            'paid_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }
}

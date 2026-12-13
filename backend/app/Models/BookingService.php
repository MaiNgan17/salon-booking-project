<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\Pivot;

class BookingService extends Pivot
{
    protected $table = 'booking_services';

    protected $primaryKey = 'id';

    public $incrementing = true;

    protected $fillable = [
        'booking_id',
        'service_id',
        'price_at_booking',
        'duration_at_booking',
    ];

    public $timestamps = true;

    protected function casts(): array
    {
        return [
            'booking_id' => 'integer',
            'service_id' => 'integer',
            'price_at_booking' => 'decimal:2',
            'duration_at_booking' => 'integer',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class, 'service_id')
            ->withoutGlobalScope('active');
    }
}

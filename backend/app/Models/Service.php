<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Service extends Model
{
    protected $table = 'services';

    protected $fillable = [
        'salon_id',
        'category',
        'name',
        'price',
        'duration',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'duration' => 'integer',
        ];
    }

    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    public function bookingServices(): HasMany
    {
        return $this->hasMany(BookingService::class, 'service_id');
    }

    public function bookings(): BelongsToMany
    {
        return $this->belongsToMany(
            Booking::class,
            'booking_services',
            'service_id',
            'booking_id'
        )
        ->using(BookingService::class)
        ->withPivot('id', 'price_at_booking', 'duration_at_booking')
        ->withTimestamps();
    }
}

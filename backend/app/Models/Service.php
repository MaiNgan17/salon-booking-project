<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Service extends Model
{
    protected $table = 'services';

    // MY06 - Dịch vụ ngừng cung cấp (is_active = false) tự động bị ẩn khỏi
    // trang công khai và không cho đặt mới. Lịch sử Booking vẫn đọc được vì
    // Booking::services() và BookingService::service() bỏ scope này.
    // Chủ salon xem đủ dịch vụ bằng withoutGlobalScope('active').
    protected static function booted(): void
    {
        static::addGlobalScope('active', function (Builder $builder) {
            $builder->where('services.is_active', true);
        });
    }

    protected $fillable = [
        'salon_id',
        'category',
        'name',
        'price',
        'duration',
        'description',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'duration' => 'integer',
            'is_active' => 'boolean',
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

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Salon extends Model
{
    protected $table = 'salons';

    protected $fillable = [
        'owner_id',
        'name',
        'slug',
        'district',
        'address',
        'phone',
        'description',
        'opening_hours',
        'salon_type',
        'image',
        'latitude',
        'longitude',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function services(): HasMany
    {
        return $this->hasMany(Service::class, 'salon_id');
    }

    public function stylists(): HasMany
    {
        return $this->hasMany(Stylist::class, 'salon_id');
    }

    public function vouchers(): HasMany
    {
        return $this->hasMany(Voucher::class, 'salon_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'salon_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class, 'salon_id');
    }

    public function hairModels(): HasMany
    {
        return $this->hasMany(HairModel::class, 'salon_id');
    }
}

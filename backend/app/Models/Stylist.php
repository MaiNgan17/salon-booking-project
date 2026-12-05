<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Stylist extends Model
{
    protected $table = 'stylists';

    protected $fillable = [
        'salon_id',
        'name',
        'phone',
        'avatar',
        'experience_years',
        'available_hours',
    ];

    protected function casts(): array
    {
        return [
            'experience_years' => 'integer',
            'available_hours' => 'array',
        ];
    }

    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'stylist_id');
    }
}

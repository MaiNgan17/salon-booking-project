<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Booking extends Model
{
    protected $table = 'bookings';

    protected $fillable = [
        'user_id',
        'salon_id',
        'stylist_id',
        'voucher_id',
        'booking_date',
        'start_time',
        'end_time',
        'total_price',
        'customer_note',
        'status',
        'expires_at',
    ];

    protected function casts(): array
    {
        return [
            'booking_date' => 'date:Y-m-d',
            'total_price' => 'decimal:2',
            'expires_at' => 'datetime',
        ];
    }

    // 1. Khách hàng đặt lịch
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    // 2. Salon được đặt lịch
    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    // 3. Stylist được chọn
    public function stylist(): BelongsTo
    {
        return $this->belongsTo(Stylist::class, 'stylist_id');
    }

    // 4. Voucher sử dụng
    public function voucher(): BelongsTo
    {
        return $this->belongsTo(Voucher::class, 'voucher_id');
    }

    // 5. Chi tiết dịch vụ
    public function bookingServices(): HasMany
    {
        return $this->hasMany(
            BookingService::class,
            'booking_id'
        );
    }

    // 6. Danh sách dịch vụ của lịch hẹn
    public function services(): BelongsToMany
    {
        return $this->belongsToMany(
            Service::class,
            'booking_services',
            'booking_id',
            'service_id'
        )
        // Giữ cả dịch vụ đã ngừng cung cấp để lịch sử không bị mất
        ->withoutGlobalScope('active')
        ->using(BookingService::class)
        ->withPivot(
            'id',
            'price_at_booking',
            'duration_at_booking'
        )
        ->withTimestamps();
    }

    // 7. Các giao dịch thanh toán
    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'booking_id');
    }

    // 8. Đánh giá của khách hàng
    public function review(): HasOne
    {
        return $this->hasOne(Review::class, 'booking_id');
    }

    // 9. Kiểm tra đã quá hạn giữ chỗ hay chưa
    public function isHoldExpired(): bool
    {
        return $this->status === 'pending'
            && $this->expires_at !== null
            && $this->expires_at->lte(now());
    }

    // 10. Kiểm tra còn trong thời gian giữ chỗ
    public function isHoldingSlot(): bool
    {
        return $this->status === 'pending'
            && $this->expires_at !== null
            && $this->expires_at->gt(now());
    }
}

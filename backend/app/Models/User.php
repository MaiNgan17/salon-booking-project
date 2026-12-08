<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Auth\Notifications\ResetPassword;

#[Fillable([
    'full_name',
    'email',
    'phone',
    'birth_date',
    'gender',
    'avatar_path',
    'password_hash',
    'role',
    'status'
])]
#[Hidden([
    'password_hash',
    'remember_token'
])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected $table = 'users';

    protected $authPasswordName = 'password_hash';

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'birth_date' => 'date:Y-m-d',
            'password_hash' => 'hashed',
        ];
    }

    // TH07 - Tạo liên kết đặt lại mật khẩu
    public function sendPasswordResetNotification($token): void
    {
        ResetPassword::createUrlUsing(
            function ($user, string $token) {
                return rtrim(config('app.url'), '/')
                    . '/reset-password.html?'
                    . http_build_query([
                        'token' => $token,
                        'email' => $user->getEmailForPasswordReset(),
                    ]);
            }
        );

        $this->notify(new ResetPassword($token));
    }

    public function salons(): HasMany
    {
        return $this->hasMany(
            Salon::class,
            'owner_id'
        );
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(
            Booking::class,
            'user_id'
        );
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(
            Review::class,
            'user_id'
        );
    }

    public function blogs(): HasMany
    {
        return $this->hasMany(
            Blog::class,
            'author_id'
        );
    }

    public function hairModelApplications(): HasMany
    {
        return $this->hasMany(
            HairModelApplication::class,
            'user_id'
        );
    }

    public function aiConsultations(): HasMany
    {
        return $this->hasMany(
            AiConsultation::class,
            'user_id'
        );
    }
}
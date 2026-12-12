<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Blog extends Model
{
    /** Chủ đề bảng tin - phải khớp THREAD_TOPICS trong js/blog-store.js */
    public const TOPICS = ['Xu hướng tóc', 'Chăm sóc tóc', 'Review salon', 'Mẹo đặt lịch', 'Hỏi đáp'];

    protected $table = 'blogs';

    protected $fillable = [
        'author_id',
        'title',
        'content',
        'image',
        'topic',
        'salon_id',
    ];

    protected $appends = ['image_url'];

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    /**
     * Ảnh bài viết:
     *  - "images/..." : ảnh tĩnh có sẵn của giao diện (dữ liệu mẫu)
     *  - "blogs/..."  : ảnh người dùng tải lên ổ public (storage/app/public/blogs)
     *  - http(s)://   : giữ nguyên
     */
    public function getImageUrlAttribute(): ?string
    {
        $image = $this->image;
        if (blank($image)) {
            return null;
        }
        if (Str::startsWith($image, ['http://', 'https://', 'images/', '/'])) {
            return $image;
        }

        return '/storage/'.ltrim($image, '/');
    }
}

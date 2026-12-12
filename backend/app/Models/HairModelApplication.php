<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Hồ sơ ứng tuyển làm mẫu tóc (F04): họ tên, SĐT, email, ảnh tóc hiện tại.
 * Ảnh lưu ở ổ "local" (storage/app/private) - chỉ chủ hồ sơ và chủ salon của tin xem được.
 * Trạng thái hồ sơ: pending | approved | rejected (CHECK chk_hma_status).
 */
class HairModelApplication extends Model
{
    public const STATUS_LABELS = [
        'pending' => 'Chờ salon xét duyệt',
        'approved' => 'Được chọn',
        'rejected' => 'Không được chọn',
    ];

    protected $table = 'hair_model_applications';

    protected $fillable = [
        'hair_model_id',
        'user_id',
        'full_name',
        'phone',
        'email',
        'hair_photo',
        'note',
        'status',
    ];

    /** Không bao giờ trả đường dẫn file thật ra JSON */
    protected $hidden = ['hair_photo'];

    protected $appends = ['status_label', 'has_photo'];

    public function hairModel(): BelongsTo
    {
        return $this->belongsTo(HairModel::class, 'hair_model_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function getStatusLabelAttribute(): string
    {
        return self::STATUS_LABELS[$this->status] ?? (string) $this->status;
    }

    public function getHasPhotoAttribute(): bool
    {
        return filled($this->hair_photo);
    }
}

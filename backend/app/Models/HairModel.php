<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tin tuyển mẫu tóc (F04). Luồng trạng thái thống nhất toàn nhóm (DY15 / BUG11):
 *   Owner đăng/sửa tin -> pending -> Admin duyệt -> open | rejected
 *   open -> closed (Owner hoặc Admin đóng tin)
 * Chỉ tin "open", còn hạn và thuộc salon active mới hiển thị công khai và nhận hồ sơ.
 */
class HairModel extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_OPEN = 'open';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_CLOSED = 'closed';

    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_OPEN,
        self::STATUS_REJECTED,
        self::STATUS_CLOSED,
    ];

    /** Nhãn hiển thị tiếng Việt - dùng chung cho cả 3 vai trò */
    public const STATUS_LABELS = [
        self::STATUS_PENDING => 'Chờ duyệt',
        self::STATUS_OPEN => 'Đang mở',
        self::STATUS_REJECTED => 'Bị từ chối',
        self::STATUS_CLOSED => 'Đã đóng',
    ];

    protected $table = 'hair_models';

    protected $fillable = [
        'salon_id',
        'title',
        'description',
        'service_name',
        'requirement',
        'benefit',
        'image',
        'slots',
        'deadline',
        'status',
        'reject_reason',
        'reviewed_at',
        'reviewed_by',
    ];

    protected $appends = ['status_label', 'is_expired'];

    protected function casts(): array
    {
        return [
            'slots' => 'integer',
            'deadline' => 'date:Y-m-d',
            'reviewed_at' => 'datetime',
        ];
    }

    public function salon(): BelongsTo
    {
        return $this->belongsTo(Salon::class, 'salon_id');
    }

    public function applications(): HasMany
    {
        return $this->hasMany(HairModelApplication::class, 'hair_model_id');
    }

    public function getStatusLabelAttribute(): string
    {
        return self::STATUS_LABELS[$this->status] ?? (string) $this->status;
    }

    /** Hết hạn khi ngày hôm nay (giờ VN) đã qua deadline */
    public function getIsExpiredAttribute(): bool
    {
        return $this->deadline !== null
            && $this->deadline->format('Y-m-d') < now('Asia/Ho_Chi_Minh')->toDateString();
    }

    /** Tin công khai: đang mở, còn hạn, salon đang hoạt động (DY12) */
    public function scopePubliclyVisible(Builder $query): Builder
    {
        $today = now('Asia/Ho_Chi_Minh')->toDateString();

        return $query
            ->where('status', self::STATUS_OPEN)
            ->where(fn ($q) => $q->whereNull('deadline')->orWhereDate('deadline', '>=', $today))
            ->whereHas('salon', fn ($q) => $q->where('status', 'active'));
    }

    /**
     * Lý do không thể ứng tuyển (null = được ứng tuyển). Dùng chung cho backend & thông báo frontend (DY14).
     */
    public function applyBlockReason(): ?string
    {
        if ($this->salon && $this->salon->status !== 'active') {
            return 'Salon đăng tin hiện không hoạt động.';
        }

        return match ($this->status) {
            self::STATUS_PENDING => 'Tin tuyển mẫu đang chờ Admin duyệt, chưa nhận hồ sơ.',
            self::STATUS_REJECTED => 'Tin tuyển mẫu đã bị từ chối, không nhận hồ sơ.',
            self::STATUS_CLOSED => 'Tin tuyển mẫu đã đóng.',
            default => $this->is_expired ? 'Tin tuyển mẫu đã hết hạn ứng tuyển.' : null,
        };
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Lịch sử tư vấn AI (DY08). Ảnh gốc và ảnh AI tạo nằm ở ổ "local" (storage/app/private),
 * không bao giờ trả đường dẫn file ra JSON; xem ảnh qua route có kiểm tra quyền sở hữu.
 */
class AiConsultation extends Model
{
    protected $table = 'ai_consultations';

    protected $fillable = [
        'user_id',
        'uploaded_image',
        'recommended_style',
        'face_shape',
        'analysis_result',
        'result_image',
        'processing_time_ms',
    ];

    protected $hidden = ['uploaded_image', 'result_image'];

    protected function casts(): array
    {
        return [
            'analysis_result' => 'array',
            'processing_time_ms' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}

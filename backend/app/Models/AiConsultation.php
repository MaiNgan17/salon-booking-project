<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiConsultation extends Model
{
    protected $table = 'ai_consultations';

    protected $fillable = [
        'user_id',
        'uploaded_image',
        'recommended_style',
        'analysis_result',
        'result_image',
    ];

    protected function casts(): array
    {
        return [
            'analysis_result' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}

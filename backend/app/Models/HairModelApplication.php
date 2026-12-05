<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HairModelApplication extends Model
{
    protected $table = 'hair_model_applications';

    protected $fillable = [
        'hair_model_id',
        'user_id',
        'status',
    ];

    public function hairModel(): BelongsTo
    {
        return $this->belongsTo(HairModel::class, 'hair_model_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}

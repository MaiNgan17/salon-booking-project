<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class HairModel extends Model
{
    protected $table = 'hair_models';

    protected $fillable = [
        'salon_id',
        'title',
        'description',
        'image',
        'slots',
        'deadline',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'slots' => 'integer',
            'deadline' => 'date:Y-m-d',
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
}

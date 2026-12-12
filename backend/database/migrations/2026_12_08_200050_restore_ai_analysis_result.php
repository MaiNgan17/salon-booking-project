<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('ai_consultations', 'analysis_result')) {
            Schema::table('ai_consultations', function (Blueprint $table) {
                $table->json('analysis_result')->nullable();
            });
        }
    }

    public function down(): void
    {
        throw new \RuntimeException(
            'Rollback disabled to preserve AI consultation data.'
        );
    }
};
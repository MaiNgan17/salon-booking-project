<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->text('checkout_url')->nullable()->change();
        });
    }

    public function down(): void
    {
        throw new \RuntimeException(
            'Can kiem tra do dai checkout_url truoc khi rollback.'
        );
    }
};

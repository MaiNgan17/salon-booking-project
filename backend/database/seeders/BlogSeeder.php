<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/** Đổ bài viết mẫu của bảng tin blog.html (tác giả: admin, chủ salon, khách hàng mẫu). */
class BlogSeeder extends Seeder
{
    public function run(): void
    {
        $authors = [
            'admin' => DB::table('users')->where('email', 'admin@salonbook.test')->value('id'),
            'customer' => DB::table('users')->where('email', 'customer@salonbook.test')->value('id'),
            'customer2' => DB::table('users')->where('email', 'customer2@salonbook.test')->value('id'),
            'owner2' => DB::table('users')->where('email', 'owner2@salonbook.test')->value('id'),
        ];

        DB::table('blogs')->insert(array_map(fn ($b) => [
            'author_id' => $authors[$b['author'] ?? 'admin'] ?? $authors['admin'],
            'title' => $b['title'],
            'content' => $b['content'],
            'image' => $b['image'],
            'topic' => $b['topic'] ?? null,
            'salon_id' => $b['salon_id'] ?? null,
            'created_at' => $b['published_at'],   // giữ đúng ngày đăng trên giao diện
            'updated_at' => $b['published_at'],
        ], SeedData::json('blogs')));
    }
}

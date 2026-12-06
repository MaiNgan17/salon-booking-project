<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Trả file giao diện tĩnh (index.html, css/, js/, images/...) từ thư mục gốc repo.
 * Được gọi bởi Route::fallback khi URL không khớp route API nào, nên không ảnh hưởng
 * các route nghiệp vụ (/salons, /booking, /owner/..., /admin/...).
 */
class FrontendController extends Controller
{
    public function show(Request $request, ?string $path = null): BinaryFileResponse
    {
        $file = self::resolve($path ?? $request->path());
        abort_if($file === null, 404);

        return self::respond($file);
    }

    /** Trả về đường dẫn tuyệt đối nếu file được phép phục vụ, ngược lại null */
    public static function resolve(string $path): ?string
    {
        $path = trim(rawurldecode($path), '/');
        if ($path === '' || $path === '/') {
            $path = 'index.html';
        }

        // Chặn ../, file ẩn (.env, .git) và ký tự lạ
        if (str_contains($path, '..') || preg_match('#(^|/)\.#', $path) || str_contains($path, "\0")) {
            return null;
        }

        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        if (! array_key_exists($ext, config('frontend.extensions'))) {
            return null;
        }

        // File HTML ở thư mục gốc, hoặc file nằm trong các thư mục giao diện được khai báo
        $segments = explode('/', $path);
        $allowed = count($segments) === 1
            ? $ext === 'html'
            : in_array($segments[0], config('frontend.directories'), true);
        if (! $allowed) {
            return null;
        }

        $root = realpath(config('frontend.path'));
        $full = $root ? realpath($root.DIRECTORY_SEPARATOR.$path) : false;

        // realpath phải vẫn nằm trong thư mục giao diện (chống symlink trỏ ra ngoài)
        if (! $full || ! is_file($full) || ! str_starts_with($full, $root.DIRECTORY_SEPARATOR)) {
            return null;
        }

        return $full;
    }

    public static function respond(string $file): BinaryFileResponse
    {
        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));

        return response()->file($file, [
            'Content-Type' => config('frontend.extensions')[$ext],
            // Luôn kiểm tra bản mới: cả nhóm sửa file xong chỉ cần F5, không bị dính cache cũ
            'Cache-Control' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}

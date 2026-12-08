<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class FrontendController extends Controller
{
    // TH05, TH13 - Phân quyền truy cập giao diện
    private const PROTECTED_PAGES = [
        'profile.html' => 'customer',
        'salon-owner.html' => 'salon_owner',
        'admin-dashboard.html' => 'admin',
    ];

    public function show(
        Request $request,
        ?string $path = null
    ): Response {
        $file = self::resolve(
            $path ?? $request->path()
        );

        abort_if($file === null, 404);

        $page = strtolower(basename($file));

        // Kiểm tra quyền đối với các trang được bảo vệ
        $requiredRole = self::PROTECTED_PAGES[$page]
            ?? null;

        if ($requiredRole !== null) {
            $user = $request->user();

            // Chưa đăng nhập
            if (!$user) {
                return redirect(
                    '/auth.html?next=' .
                    rawurlencode('/' . $page)
                );
            }

            // Kiểm tra vai trò hợp lệ
            $validRole = in_array(
                $user->role,
                ['customer', 'salon_owner', 'admin'],
                true
            );

            // Tài khoản bị khóa hoặc không hợp lệ
            if (
                $user->status !== 'active' ||
                !$validRole
            ) {
                Auth::guard('web')->logout();

                $request->session()->invalidate();

                $request->session()->regenerateToken();

                return redirect(
                    '/auth.html?error=account_unavailable'
                );
            }

            // Chặn truy cập sai quyền
            abort_if(
                $user->role !== $requiredRole,
                403,
                'Bạn không có quyền truy cập trang này.'
            );

            // Không lưu cache đối với trang tài khoản
            $response = self::respond($file);

            $response->headers->set(
                'Cache-Control',
                'private, no-store'
            );

            return $response;
        }

        // Các trang công khai, CSS, JS và hình ảnh
        return self::respond($file);
    }

    // Kiểm tra đường dẫn file giao diện
    public static function resolve(
        string $path
    ): ?string {
        $path = trim(
            rawurldecode($path),
            '/'
        );

        if ($path === '' || $path === '/') {
            $path = 'index.html';
        }

        // Chặn truy cập file ẩn và đường dẫn nguy hiểm
        if (
            str_contains($path, '..') ||
            preg_match('#(^|/)\.#', $path) ||
            str_contains($path, "\0") ||
            str_contains($path, "\\")
        ) {
            return null;
        }

        $ext = strtolower(
            pathinfo($path, PATHINFO_EXTENSION)
        );

        if (
            !array_key_exists(
                $ext,
                config('frontend.extensions')
            )
        ) {
            return null;
        }

        // Chỉ phục vụ file giao diện được cho phép
        $segments = explode('/', $path);

        $allowed = count($segments) === 1
            ? $ext === 'html'
            : in_array(
                $segments[0],
                config('frontend.directories'),
                true
            );

        if (!$allowed) {
            return null;
        }

        $root = realpath(
            config('frontend.path')
        );

        $full = $root
            ? realpath(
                $root . DIRECTORY_SEPARATOR . $path
            )
            : false;

        // Chặn truy cập file nằm ngoài thư mục dự án
        if (
            !$full ||
            !is_file($full) ||
            !str_starts_with(
                $full,
                $root . DIRECTORY_SEPARATOR
            )
        ) {
            return null;
        }

        return $full;
    }

    // Trả file giao diện về trình duyệt
    public static function respond(
        string $file
    ): BinaryFileResponse {
        $ext = strtolower(
            pathinfo($file, PATHINFO_EXTENSION)
        );

        return response()->file($file, [
            'Content-Type' =>
                config('frontend.extensions')[$ext],

            'Cache-Control' => 'no-cache',

            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
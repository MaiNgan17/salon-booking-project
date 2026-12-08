<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    // TH05, TH13 - Kiểm tra xác thực và phân quyền
    public function handle(
        Request $request,
        Closure $next,
        string ...$roles
    ): Response {
        $user = $request->user();

        $expectsJson = $request->expectsJson()
            || $request->is('api/*');

        // 1. Kiểm tra người dùng đã đăng nhập chưa
        if (!$user) {
            if ($expectsJson) {
                return response()->json([
                    'message' => 'Vui lòng đăng nhập.',
                    'authenticated' => false
                ], 401);
            }

            return redirect('/auth.html');
        }

        // 2. Kiểm tra vai trò hợp lệ
        $validRole = in_array(
            $user->role,
            ['customer', 'salon_owner', 'admin'],
            true
        );

        // 3. Kiểm tra tài khoản bị khóa
        // hoặc không còn vai trò hợp lệ
        if ($user->status !== 'active' || !$validRole) {
            if ($request->hasSession()) {
                Auth::guard('web')->logout();

                $request->session()->invalidate();

                $request->session()->regenerateToken();
            }

            $message = $user->status !== 'active'
                ? 'Tài khoản đã bị khóa hoặc không còn hoạt động.'
                : 'Tài khoản không có vai trò hợp lệ.';

            if ($expectsJson) {
                return response()->json([
                    'message' => $message,
                    'authenticated' => false
                ], 403);
            }

            return redirect('/auth.html?error=account_unavailable');
        }

        // 4. Kiểm tra quyền truy cập
        if (!in_array($user->role, $roles, true)) {
            if ($expectsJson) {
                return response()->json([
                    'message' => 'Bạn không có quyền truy cập chức năng này.'
                ], 403);
            }

            abort(
                403,
                'Bạn không có quyền truy cập trang này.'
            );
        }

        // 5. Cho phép truy cập nếu đúng quyền
        return $next($request);
    }
}
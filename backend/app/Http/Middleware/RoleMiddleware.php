
<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'message' => 'Vui lòng đăng nhập.'
                ], 401);
            }

            return redirect()->route('login');
        }

        $validRole = in_array($user->role, ['customer', 'salon_owner', 'admin'], true);

        // Kiểm tra lại tài khoản ở mỗi request vào khu vực được bảo vệ.
        if ($user->status !== 'active' || !$validRole) {
            if ($request->hasSession()) {
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            return response()->json([
                'message' => $user->status !== 'active'
                    ? 'Tài khoản đã bị khóa hoặc không còn hoạt động.'
                    : 'Tài khoản không có vai trò hợp lệ.'
            ], 403);
        }

        if (! in_array($user->role, $roles, true)) {
            abort(403, 'Bạn không có quyền truy cập trang này.');
        }

        return $next($request);
    }
}
